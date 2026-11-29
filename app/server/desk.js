// Deterministic order-desk core. The interpreter proposes lines; this code checks stock, reserves, bills and remembers.
import { interpret, norm, isYes, isNo } from './interpreter.js';
import { seedAll, transaction } from './db.js';
import { observeStock } from './analysis.js';
import { shopTerm, hydrateProduct } from './catalogue.js';

export const SHOP_CONTACT = { name: 'Pickup Ready Wholesale', number: '+91 00000 04242', note: 'Demo shop number' };

const now = () => new Date().toISOString();
const money = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export class Desk {
  constructor(db) { this.db = db; this.sessions = new Map(); }

  updateProductNames(productId, input) {
    const product = this.product(productId);
    if (!product) throw new Error('Select an existing product');
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    if (!norm(name) || name.length > 120 || !Array.isArray(input.aliases) || input.aliases.length > 40 || input.aliases.some((alias) => typeof alias !== 'string' || !norm(alias) || alias.length > 120)) throw new Error('Provide a product name and up to 40 non-empty shop names');
    const aliases = [...new Set(input.aliases.map(norm))];
    const previousAliases = JSON.parse(this.db.prepare('SELECT aliases FROM products WHERE id=?').get(productId).aliases);
    transaction(this.db, () => {
      this.db.prepare('UPDATE products SET name=?, aliases=? WHERE id=?').run(name, JSON.stringify(aliases), productId);
      this.db.prepare('INSERT INTO name_edits (product_id, retailer_id, term, details, created_at) VALUES (?,NULL,?,?,?)').run(productId, name, JSON.stringify({ before: { name: product.name, aliases: previousAliases }, after: { name, aliases } }), now());
    });
    return this.product(productId);
  }

  correctRetailerWord(retailerId, term, productId) {
    if (!this.retailers().some((retailer) => retailer.id === retailerId) || !this.product(productId) || typeof term !== 'string' || !norm(term) || term.length > 120) throw new Error('Select a retailer, a product and the word they use');
    term = norm(term);
    transaction(this.db, () => {
      const previous = this.db.prepare('SELECT product_id FROM vocab_memory WHERE retailer_id=? AND term=?').get(retailerId, term);
      this.db.prepare('INSERT OR REPLACE INTO vocab_memory VALUES (?,?,?)').run(retailerId, term, productId);
      this.db.prepare('INSERT INTO name_edits (product_id, retailer_id, term, details, created_at) VALUES (?,?,?,?,?)').run(productId, retailerId, term, JSON.stringify({ source: 'wholesaler correction', previous_product_id: previous?.product_id ?? null }), now());
    });
    return { saved: true, retailer_id: retailerId, term, product: this.product(productId).name };
  }

  inventoryReady() { const p=this.db.prepare('SELECT inventory_ready FROM owner_profile WHERE id=1').get(); return !p || p.inventory_ready===1; }

  products() { return this.db.prepare('SELECT * FROM products ORDER BY id').all().map(hydrateProduct); }
  product(id) { const p = this.db.prepare('SELECT * FROM products WHERE id=?').get(id); return hydrateProduct(p); }
  retailers() { return this.db.prepare('SELECT * FROM retailers').all(); }
  vocabulary() { return this.products().flatMap((p) => p.aliases); }

  // Map a spoken term to a product for this retailer: own vocabulary, brand memory, catalogue alias, else ask or not carried.
  resolve(retailerId, term) {
    const original = norm(term);
    const t = shopTerm(term);
    const own = this.db.prepare('SELECT product_id FROM vocab_memory WHERE retailer_id=? AND term=?').get(retailerId, original);
    if (own) return { kind: 'match', product: this.product(own.product_id), via: 'this retailer\'s own saved word', confidence: 0.95 };
    const all = this.products();
    const categories = [...new Set(all.map((p) => p.category))];
    if (categories.includes(t)) {
      const mem = this.db.prepare('SELECT product_id FROM brand_memory WHERE retailer_id=? AND category=?').get(retailerId, t);
      if (mem) return { kind: 'match', product: this.product(mem.product_id), remembered: true, via: 'this retailer\'s remembered brand', confidence: 0.9 };
      const options = all.filter((p) => p.category === t);
      return options.length === 1 ? { kind: 'match', product: options[0], via: 'only product in category', confidence: 0.9 } : { kind: 'ask', category: t, options, confidence: 0.4 };
    }
    let best = 0, hits = [], exact = false;
    for (const p of all) for (const a of p.aliases) {
      const na = norm(a);
      const partial = na.length >= 3 && !categories.includes(na) && ` ${t} `.includes(` ${na} `);
      if (t === na || partial) {
        if (na.length > best) { best = na.length; hits = [p]; exact = t === na; } else if (na.length === best && !hits.includes(p)) hits.push(p);
      }
    }
    if (hits.length === 1) return { kind: 'match', product: hits[0], via: exact ? 'exact catalogue word' : 'partial catalogue word', confidence: exact ? 0.95 : 0.7 };
    if (hits.length > 1) return { kind: 'ask', category: hits[0].category, options: hits, confidence: 0.4 };
    return { kind: 'none' };
  }

  // Closest in-stock catalogue rows to an unknown word. Pure string similarity over real rows: it can never invent a product.
  suggest(term, limit = 2, category = null) {
    const tri = (x) => { const s = `  ${norm(x)} `; const set = new Set(); for (let i = 0; i < s.length - 2; i++) set.add(s.slice(i, i + 3)); return set; };
    const jac = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n / (a.size + b.size - n || 1); };
    const text = norm(term);
    const categories = [...new Set(this.products().map((product) => product.category))];
    const inferred = categories.find((name) => ` ${text} `.includes(` ${name} `));
    const selected = category ? shopTerm(category) : inferred;
    if (selected && !categories.includes(selected)) return [];
    const t = tri(term);
    return this.products().filter((p) => p.stock > 0 && (!selected || p.category === selected)).map((p) => {
      const sim = Math.max(...[p.name, ...p.aliases].map((a) => jac(t, tri(a))));
      return { product: p, sim };
    }).filter((x) => selected || x.sim >= 0.35).sort((a, b) => b.sim - a.sim).slice(0, limit)
      .map((x) => ({ product_id: x.product.id, name: x.product.name, price: x.product.price, stock: x.product.stock, similarity: Math.round(x.sim * 100) / 100 }));
  }

  // Recent orders for one retailer, newest first, with lines.
  recentOrders(retailerId, n = 3) {
    return this.db.prepare("SELECT * FROM orders WHERE retailer_id=? AND status IN ('reserved','billed') ORDER BY id DESC LIMIT ?").all(retailerId, n).map((o) => ({
      id: o.id, created_at: o.created_at, status: o.status,
      lines: this.db.prepare('SELECT l.product_id, l.qty, COALESCE(l.product_name,p.name) AS name FROM order_lines l JOIN products p ON p.id=l.product_id WHERE order_id=?').all(o.id) }));
  }

  unmet(retailerId, term, productId, kind, qty) {
    const result = this.db.prepare('INSERT INTO unmet_demand (retailer_id, term, product_id, kind, qty, created_at) VALUES (?,?,?,?,?,?)')
      .run(retailerId, term, productId ?? null, kind, qty, now());
    return Number(result.lastInsertRowid);
  }

  alternative(p, qty) {
    if (p.category === 'other') return undefined;
    return this.products().filter((x) => x.category === p.category && x.id !== p.id && x.pack === p.pack && (x.unit || 'pack') === (p.unit || 'pack') && x.stock >= qty)
      .sort((a, b) => Math.abs(a.price - p.price) - Math.abs(b.price - p.price))[0];
  }

  // Advance through pending items until one needs the retailer's answer, then read back.
  advance(s) {
    while (s.queue.length) {
      const item = s.queue[0];
      if (!item.product) {
        const r = this.resolve(s.retailerId, item.term);
        this.tr(s, 'code', r.kind === 'match' ? `"${item.term}" matched to ${r.product.name} via ${r.via}` : r.kind === 'ask' ? `"${item.term}" could be ${r.options.length} products. Not guessing, asking the retailer` : `"${item.term}" is not a word I know. Not guessing, asking what it means`, { confidence: r.kind === 'none' ? 0 : r.confidence, unsure: r.kind !== 'match' });
        if (r.kind === 'none') {
          if (!item.asked) { item.asked = true; s.awaiting = { type: 'learn' }; return this.say(s, `"${item.term}" என்றால் எந்த பொருள்?`, `Which product do you mean by "${item.term}"? (say its name, or illa if we don't carry it)`); }
          this.unmet(s.retailerId, item.term, null, 'not_carried', item.qty); s.notes.push({ ta: `${item.term} எங்ககிட்ட இல்லை.`, en: `We don't carry "${item.term}".` }); s.queue.shift(); continue;
        }
        if (r.kind === 'ask') { s.awaiting = { type: 'choose', options: r.options, category: r.category }; return this.say(s, `எந்த ${r.category}? ${r.options.map((o) => o.name).join(' / ')}`, `Which ${r.category}? ${r.options.map((o) => o.name).join(' / ')}`); }
        item.product = r.product;
      }
      const p = this.product(item.product.id);
      this.tr(s, 'code', `Stock check: ${p.name} has ${p.stock} in stock, ${item.qty} requested`);
      if (p.stock <= 0) {
        const alt = this.alternative(p, item.qty);
        this.unmet(s.retailerId, item.term, p.id, 'out_of_stock', item.qty);
        if (!alt) { s.notes.push({ ta: `${p.name} தீர்ந்துவிட்டது, மாற்று இல்லை.`, en: `${p.name} is out of stock, no alternative.` }); s.queue.shift(); continue; }
        s.awaiting = { type: 'alt', alt };
        return this.say(s, `${p.name} தீர்ந்துவிட்டது. ${alt.name} (${money(alt.price)}) தரட்டுமா?`, `${p.name} is out of stock. Take ${alt.name} (${money(alt.price)}) instead?`);
      }
      if (p.stock < item.qty) { this.unmet(s.retailerId, item.term, p.id, 'out_of_stock', item.qty - p.stock); s.notes.push({ ta: `${p.name}: ${p.stock} மட்டுமே இருக்கு.`, en: `Only ${p.stock} of ${p.name} in stock; reserving ${p.stock}.` }); item.qty = p.stock; }
      s.items.push({ product: p, qty: item.qty });
      s.queue.shift();
    }
    s.awaiting = null;
    if (!s.items.length) { this.sessions.delete(s.retailerId); return this.say(s, 'ஆர்டரில் எதுவும் சேரவில்லை.', 'Nothing could be added to the order.', true); }
    s.awaiting = { type: 'confirm' };
    this.tr(s, 'human', 'Waiting for the retailer to say aama. Nothing is reserved until then.');
    const total = s.items.reduce((a, i) => a + i.qty * i.product.price, 0);
    const list = s.items.map((i) => `${i.qty} x ${i.product.name}`).join(', ');
    return this.say(s, `உங்கள் ஆர்டர்: ${list}. மொத்தம் ${money(total)}. உறுதி செய்யவா? (ஆமா/இல்ல)`, `Your order: ${list}. Total ${money(total)}. Confirm? (aama / illa)`);
  }

  tr(s, who, text, extra = {}) { (s.trace ||= []).push({ who, text, ...extra }); }

  say(s, ta, en, done = false) {
    const notes = s.notes.splice(0);
    return { reply_ta: [...notes.map((n) => n.ta), ta].join(' '), reply_en: [...notes.map((n) => n.en), en].join(' '), awaiting: s.awaiting?.type ?? null, done, mode: s.mode, trace: (s.trace || []).splice(0) };
  }

  async turn(retailerId, text) {
    let s = this.sessions.get(retailerId);
    if (s?.awaiting) return this.answer(s, text);
    const { lines, mode } = await interpret(text, this.vocabulary());
    const pre = [{ who: mode === 'live_ai' ? 'ai' : 'scripted', text: lines.length ? `Proposed ${lines.length} line(s): ${lines.map((l) => `${l.qty} x "${l.term}"`).join(', ')}. Proposal only, code decides next` : 'No order found in this speech' }];
    if (!lines.length) return { reply_ta: 'ஆர்டர் சொல்லுங்க, எந்த பொருள் எவ்வளவு வேண்டும்?', reply_en: 'Please tell me your order: which item and how many?', awaiting: null, done: false, mode, trace: pre };
    s = { retailerId, queue: lines.map((l) => ({ ...l })), items: [], notes: [], awaiting: null, mode };
    this.sessions.set(retailerId, s);
    s.trace = pre;
    return this.advance(s);
  }

  answer(s, text) {
    const a = s.awaiting;
    if (a.type === 'choose') {
      const t = norm(text);
      const pick = a.options.find((o) => o.aliases.some((x) => t.includes(norm(x))) || t.includes(norm(o.name)));
      if (!pick) return this.say(s, `தெளிவாக இல்லை. ${a.options.map((o) => o.name).join(' / ')}`, `Not clear. Which one: ${a.options.map((o) => o.name).join(' / ')}`);
      this.db.prepare('INSERT OR REPLACE INTO brand_memory VALUES (?,?,?)').run(s.retailerId, a.category, pick.id);
      this.tr(s, 'learn', `Learned: this retailer's ${a.category} = ${pick.name}. Won't ask again`);
      s.queue[0].product = pick; s.awaiting = null;
      return this.advance(s);
    }
    if (a.type === 'learn') {
      // Look up the unfamiliar term first; only save its meaning after the retailer confirms it.
      const item = s.queue[0];
      const r = isNo(text) ? { kind: 'none' } : this.resolve(s.retailerId, text);
      if (r.kind === 'match') { s.awaiting = { type: 'learn_confirm', product: r.product }; return this.say(s, `"${item.term}" = ${r.product.name}. சரியா? (ஆமா/இல்ல)`, `Save "${item.term}" as ${r.product.name} for you? (aama / illa)`); }
      s.awaiting = null; return this.advance(s);
    }
    if (a.type === 'learn_confirm') {
      const item = s.queue[0];
      if (isYes(text)) { this.tr(s, 'learn', `Learned: "${item.term}" = ${a.product.name} for this retailer`); this.db.prepare('INSERT OR REPLACE INTO vocab_memory VALUES (?,?,?)').run(s.retailerId, norm(item.term), a.product.id); item.product = a.product; s.awaiting = null; return this.advance(s); }
      if (isNo(text)) { s.awaiting = null; return this.advance(s); }
      return this.say(s, 'ஆமா அல்லது இல்ல சொல்லுங்க.', 'Please say aama (yes) or illa (no).');
    }
    if (a.type === 'alt') {
      const item = s.queue[0];
      if (isYes(text)) { item.product = a.alt; s.awaiting = null; return this.advance(s); }
      if (isNo(text)) { this.unmet(s.retailerId, item.term, item.product.id, 'declined_substitute', item.qty); s.queue.shift(); s.awaiting = null; return this.advance(s); }
      return this.say(s, 'ஆமா அல்லது இல்ல சொல்லுங்க.', 'Please say aama (yes) or illa (no).');
    }
    if (isYes(text)) return this.reserve(s);
    if (isNo(text)) { this.sessions.delete(s.retailerId); return { reply_ta: 'சரி, ஆர்டர் ரத்து.', reply_en: 'Okay, order cancelled. Nothing reserved.', awaiting: null, done: true, mode: s.mode }; }
    return this.say(s, 'ஆமா அல்லது இல்ல சொல்லுங்க.', 'Please say aama (yes) or illa (no).');
  }

  reserve(s) {
    let id;
    try {
      id = transaction(this.db, () => {
        if (!this.retailers().some((r) => r.id === s.retailerId) || !s.items.length) throw new Error('Invalid retailer or empty order');
        const quantities = new Map();
        for (const item of s.items) {
          if (!Number.isSafeInteger(item.qty) || item.qty <= 0) throw new Error('Quantity must be a positive integer');
          quantities.set(item.product.id, (quantities.get(item.product.id) || 0) + item.qty);
        }
        for (const [productId, qty] of quantities) {
          const current = this.product(productId);
          if (!current || current.stock < qty) throw new Error('Stock changed. Propose the order again and ask for confirmation.');
        }
        const total = s.items.reduce((sum, item) => sum + item.qty * item.product.price, 0);
        const code = String(Math.floor(1000 + Math.random() * 9000));
        const result = this.db.prepare('INSERT INTO orders (retailer_id, status, pickup_code, total, created_at) VALUES (?,?,?,?,?)')
          .run(s.retailerId, 'reserved', code, total, now());
        const orderId = Number(result.lastInsertRowid);
        for (const item of s.items) {
          this.db.prepare('INSERT INTO order_lines (order_id, product_id, qty, price, product_name) VALUES (?,?,?,?,?)').run(orderId, item.product.id, item.qty, item.product.price, item.product.name);
          this.db.prepare('UPDATE products SET stock = stock - ? WHERE id=?').run(item.qty, item.product.id);
        }
        observeStock(this.db,[...quantities.keys()]);
        return orderId;
      });
    } catch (error) {
      return { error: error.message, reply_en: error.message, done: false, awaiting: 'confirm' };
    }
    this.sessions.delete(s.retailerId);
    const trace = [{ who: 'human', text: 'Retailer said aama: the gate is passed' }, { who: 'code', text: `Code reserved ${s.items.length} line(s) and reduced stock. The AI never touched stock or money` }];
    return { trace, reply_ta: `பதிவு செய்தாச்சு. ஆர்டர் ${id}. வந்து எடுத்துக்கலாம்.`, reply_en: `Reserved. Order #${id}. You can travel now, it is guaranteed.`, awaiting: null, done: true, order_id: id, mode: s.mode };
  }

  orders() {
    return this.db.prepare('SELECT o.*, r.name retailer FROM orders o JOIN retailers r ON r.id=o.retailer_id ORDER BY o.id DESC').all().map((o) => ({
      ...o, lines: this.db.prepare('SELECT l.*, COALESCE(l.product_name,p.name) AS name FROM order_lines l JOIN products p ON p.id=l.product_id WHERE order_id=?').all(o.id) }));
  }

  // Mid-packing addition: "order 42-la oru oil tin add pannunga". Only unambiguous, in-stock items are added automatically.
  async addToOrder(orderId, text) {
    const o = this.db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || o.status !== 'reserved') return { ok: false, message: 'Order is not open for changes.' };
    const { lines, mode } = await interpret(text.replace(/\border\s*\d+\S*/i, ''), this.vocabulary());
    return transaction(this.db, () => {
      // Interpretation can await a model. Packing may have completed in the meantime.
      if (this.db.prepare('SELECT status FROM orders WHERE id=?').get(orderId)?.status !== 'reserved') {
        return { ok: false, message: 'Order is not open for changes.' };
      }
      const added = [], flagged = [];
      for (const line of lines) {
        const match = this.resolve(o.retailer_id, line.term);
        const product = match.kind === 'match' ? this.product(match.product.id) : null;
        if (!product || match.confidence < 0.9 || !Number.isSafeInteger(line.qty) || line.qty <= 0 || product.stock < line.qty) {
          flagged.push(`${line.term}: needs packer check`);
          continue;
        }
        this.db.prepare('INSERT INTO order_lines (order_id, product_id, qty, price, product_name) VALUES (?,?,?,?,?)').run(orderId, product.id, line.qty, product.price, product.name);
        this.db.prepare('UPDATE products SET stock = stock - ? WHERE id=?').run(line.qty, product.id);
        added.push(`${line.qty} x ${product.name}`);
      }
      observeStock(this.db);
      this.db.prepare('UPDATE orders SET total=(SELECT SUM(qty * price) FROM order_lines WHERE order_id=?) WHERE id=?').run(orderId, orderId);
      return { ok: added.length > 0, added, flagged, mode };
    });
  }

  appendToOrder(retailerId,pending) {
    try{return transaction(this.db,()=>{
      const order=this.orders().find(o=>o.id===pending.orderId&&o.retailer_id===retailerId&&o.status==='reserved');
      if(!order||order.total!==pending.baseTotal||JSON.stringify(order.lines)!==pending.baseLines)throw new Error('The order changed or was packed. Read it again and ask for fresh confirmation.');
      if(!pending.items?.length)throw new Error('No extra items');
      for(const item of pending.items){const p=this.product(item.product.id);if(!p||!Number.isSafeInteger(item.qty)||item.qty<=0||p.stock<item.qty||p.price!==item.product.price)throw new Error('Stock or price changed. Propose again and ask for confirmation.');}
      for(const item of pending.items){this.db.prepare('INSERT INTO order_lines(order_id,product_id,qty,price,product_name) VALUES (?,?,?,?,?)').run(order.id,item.product.id,item.qty,item.product.price,item.product.name);this.db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(item.qty,item.product.id);}
      this.db.prepare('UPDATE orders SET total=? WHERE id=?').run(pending.total,order.id);
      observeStock(this.db,pending.items.map(i=>i.product.id));
      return {order_id:order.id};
    });}catch(error){return {error:error.message};}
  }

  // Packing done: auto-bill and produce the WhatsApp-style bill with the pickup code.
  pack(orderId) {
    const o = this.db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || o.status !== 'reserved') return null;
    const lines = this.db.prepare('SELECT l.*, COALESCE(l.product_name,p.name) AS name FROM order_lines l JOIN products p ON p.id=l.product_id WHERE order_id=?').all(orderId);
    const total = lines.reduce((a, l) => a + l.qty * l.price, 0);
    this.db.prepare("UPDATE orders SET status='billed', total=?, billed_at=? WHERE id=?").run(total, now(), orderId);
    return { order_id: orderId, total, pickup_code: o.pickup_code, bill: `Pickup Ready bill #${orderId}\n${lines.map((l) => `${l.qty} x ${l.name} = ${money(l.qty * l.price)}`).join('\n')}\nTotal ${money(total)}\nPickup code: ${o.pickup_code}` };
  }

  // Bills are derived from persisted packed orders, so reopening the inbox never loses them.
  messages(retailerId) {
    const bills = this.orders().filter((order) => order.retailer_id === retailerId && order.status === 'billed').map((order) => ({
      id: `bill:${order.id}`, type: 'bill', order_id: order.id,
      created_at: order.billed_at || order.created_at, total: order.total, pickup_code: order.pickup_code,
      lines: order.lines.map((line) => ({ name: line.name, qty: line.qty, price: line.price })),
    }));
    const stock = this.notifications().filter((notice) => notice.retailer_id === retailerId).map((notice) => ({
      id: `stock:${notice.id}`, type: 'restock', created_at: notice.created_at, message: notice.message,
    }));
    return [...bills, ...stock].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  }

  calls(retailerId) {
    return this.db.prepare('SELECT * FROM calls WHERE retailer_id=? ORDER BY id DESC').all(retailerId);
  }

  startCall(retailerId, mode) {
    if (!this.retailers().some((retailer) => retailer.id === retailerId) || !['live', 'browser', 'text'].includes(mode)) return null;
    const result = this.db.prepare("INSERT INTO calls (retailer_id, mode, status, started_at) VALUES (?,?,'active',?)").run(retailerId, mode, now());
    return this.db.prepare('SELECT * FROM calls WHERE id=?').get(Number(result.lastInsertRowid));
  }

  endCall(callId, status = 'completed') {
    const call = this.db.prepare('SELECT * FROM calls WHERE id=?').get(callId);
    if (!call || !['completed', 'failed', 'interrupted'].includes(status)) return null;
    if (call.status !== 'active') return call;
    const endedAt = now();
    const duration = Math.max(0, Math.floor((Date.parse(endedAt) - Date.parse(call.started_at)) / 1000));
    this.db.prepare("UPDATE calls SET status=?, ended_at=?, duration_seconds=? WHERE id=? AND status='active'").run(status, endedAt, duration, callId);
    return this.db.prepare('SELECT * FROM calls WHERE id=?').get(callId);
  }

  memory() {
    return {
      vocab: this.db.prepare('SELECT r.name retailer, v.term, p.name product FROM vocab_memory v JOIN retailers r ON r.id=v.retailer_id JOIN products p ON p.id=v.product_id ORDER BY r.id').all(),
      brands: this.db.prepare('SELECT r.name retailer, b.category, p.name product FROM brand_memory b JOIN retailers r ON r.id=b.retailer_id JOIN products p ON p.id=b.product_id ORDER BY r.id').all(),
    };
  }

  reset() {
    for (const t of ['inventory_daily', 'stock_log_imports', 'owner_profile', 'owner_calls', 'owner_transcripts', 'daily_summaries', 'summary_schedule', 'name_edits', 'calls', 'call_transcripts', 'notifications', 'orders', 'order_lines', 'unmet_demand', 'brand_memory', 'vocab_memory']) this.db.exec(`DELETE FROM ${t}`);
    this.db.exec('DELETE FROM products'); this.db.exec('DELETE FROM retailers');
    this.sessions.clear();
    seedAll(this.db);
  }

  // Owner restocks a product: code notifies each retailer who asked for it while it was out. Each request is notified once.
  restock(productId, qty) {
    const p = this.product(productId);
    if (!p || !Number.isSafeInteger(qty) || qty <= 0 || !Number.isSafeInteger(p.stock + qty)) return null;
    const before = p.stock;
    this.db.prepare('UPDATE products SET stock = stock + ? WHERE id=?').run(qty, productId);
    observeStock(this.db,[productId]);
    const waiting = before <= 0 ? this.db.prepare(`SELECT u.*, MAX(u.id) id FROM unmet_demand u WHERE u.product_id=? AND u.kind IN ('out_of_stock','declined_substitute')
      AND u.id > COALESCE((SELECT MAX(n.unmet_id) FROM notifications n WHERE n.retailer_id=u.retailer_id AND n.product_id=u.product_id), 0) GROUP BY u.retailer_id`).all(productId) : [];
    const sent = [];
    for (const u of waiting) {
      const message = `${p.name} is back in stock (${before + qty} available). You asked for it earlier. Call to reserve.`;
      this.db.prepare('INSERT INTO notifications (unmet_id, retailer_id, product_id, message, created_at) VALUES (?,?,?,?,?)').run(u.id, u.retailer_id, productId, message, now());
      sent.push({ retailer_id: u.retailer_id, message });
    }
    return { product: p.name, stock: before + qty, notified: sent.length };
  }

  notifications() {
    return this.db.prepare('SELECT n.*, r.name retailer FROM notifications n JOIN retailers r ON r.id=n.retailer_id ORDER BY n.id DESC').all();
  }

  // Owner answers are computed from records; the model never invents a total.
  owner() {
    const unmet = this.db.prepare(`SELECT COALESCE(p.name, u.term) item, u.kind, SUM(u.qty) qty, COUNT(*) times FROM unmet_demand u LEFT JOIN products p ON p.id=u.product_id GROUP BY item, u.kind ORDER BY qty DESC`).all();
    const sales = this.db.prepare("SELECT COALESCE(SUM(total),0) t, COUNT(*) n FROM orders").get();
    return { orders: sales.n, order_value: sales.t, unmet };
  }
  // Restock insight: pure counting. Distinct retailers who asked for an item we could not sell in the last 7 days.
  insights(days = 7) {
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const rows = this.db.prepare(`SELECT COALESCE(p.name, u.term) item, u.kind, COUNT(DISTINCT u.retailer_id) retailers, SUM(u.qty) qty
      FROM unmet_demand u LEFT JOIN products p ON p.id=u.product_id
      WHERE u.kind IN ('not_carried','out_of_stock') AND u.created_at >= ? AND (p.id IS NULL OR p.stock <= 0)
      GROUP BY item, u.kind ORDER BY retailers DESC, qty DESC LIMIT 5`).all(since);
    return rows.map((r) => ({ ...r, text: `${r.retailers} ${r.retailers === 1 ? 'retailer' : 'retailers'} asked for ${r.item} in the last ${days} days (${r.kind === 'not_carried' ? 'not carried' : 'out of stock'}, ${r.qty} requested) - consider ${r.kind === 'not_carried' ? 'stocking' : 'restocking'} it` }));
  }

  ownerAnswer() {
    const o = this.owner();
    const lost = o.unmet.filter((u) => u.kind !== 'declined_substitute');
    if (!lost.length) return 'No unmet demand recorded yet.';
    return 'Requested but we could not sell: ' + lost.slice(0, 5).map((u) => `${u.item} (${u.qty}, ${u.kind.replaceAll('_', ' ')})`).join('; ') + '.';
  }
}
