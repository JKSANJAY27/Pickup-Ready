// The AI's only hands: every tool runs deterministic Desk code. The model proposes, this code decides.
// Gates are enforced here, not in the prompt.
import { norm } from './interpreter.js';
import { shopTerm } from './catalogue.js';

const row = (p) => ({ product_id: p.id, name: p.name, price: p.price, stock: p.stock, pack: p.pack, category: p.category });

export const TOOL_DECLARATIONS = [
  {name:'get_open_order',description:'Read this caller’s latest reserved, not-yet-packed order. Use when they call back to add a forgotten item. Do not create a duplicate order.',parameters:{type:'OBJECT',properties:{}}},
  {name:'propose_addition',description:'Prepare extra resolved items for THIS caller’s existing open order. Read back the entire updated order and total, then wait for fresh confirmation through confirm_order. Never changes stock by itself.',parameters:{type:'OBJECT',properties:{order_id:{type:'INTEGER'},lines:{type:'ARRAY',items:{type:'OBJECT',properties:{product_id:{type:'INTEGER'},qty:{type:'INTEGER'}},required:['product_id','qty']}}},required:['order_id','lines']}},

  { name: 'lookup_item', description: 'Match the caller word to the catalogue. Unknown brands remain unknown. Optional category is a hint such as tea or oil and only filters real catalogue suggestions. Never silently substitute a suggested item.',
    parameters: { type: 'OBJECT', properties: { term: { type: 'STRING' }, qty: { type: 'INTEGER' }, category: { type: 'STRING' } }, required: ['term', 'qty'] } },
  { name: 'suggest_items', description: 'Offer available catalogue alternatives for an unknown item or brand. Supply the requested term and its category when known. Returns real in-stock items only. Ask the retailer before choosing or ordering any suggestion.',
    parameters: { type: 'OBJECT', properties: { term: { type: 'STRING' }, category: { type: 'STRING' } }, required: ['term'] } },
  { name: 'get_last_order', description: 'Return this retailer\'s most recent order lines (product ids, quantities, current price and stock). Use it when they say "same as last time" or "usual", then read the lines back with propose_order.',
    parameters: { type: 'OBJECT', properties: {} } },
  { name: 'find_alternative', description: 'Find ONE in-stock alternative of the same kind and pack size for a product that is out of stock.',
    parameters: { type: 'OBJECT', properties: { product_id: { type: 'INTEGER' }, qty: { type: 'INTEGER' } }, required: ['product_id', 'qty'] } },
  { name: 'propose_order', description: 'Build the pending order from resolved product ids and quantities. Checks stock and returns the exact read-back lines and total to say to the retailer. Does NOT reserve.',
    parameters: { type: 'OBJECT', properties: { lines: { type: 'ARRAY', items: { type: 'OBJECT', properties: { product_id: { type: 'INTEGER' }, qty: { type: 'INTEGER' } }, required: ['product_id', 'qty'] } } }, required: ['lines'] } },
  { name: 'confirm_order', description: 'Reserve the pending order. Call it ONLY after you read the order and total back and the retailer then clearly agreed, in any words (aama, sari, ok, correct, yes). If their reply is unclear, a question, or silence, do not call it: ask again. Pass the entire latest retailer message verbatim in retailer_said.',
    parameters: { type: 'OBJECT', properties: { retailer_said: { type: 'STRING', description: 'the retailer\'s own words that you judged to be a clear confirmation' } }, required: ['retailer_said'] } },
  { name: 'end_call', description: 'Hang up. Call it when the order is finished and you have said goodbye, or when the retailer says bye or wants to stop. Say your goodbye in the same turn.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'cancel_order', description: 'Drop the pending order when the retailer says no (illa).', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'propose_word', description: 'Prepare a vocabulary meaning for explicit consent. After resolving an unknown word, call this with its term and product_id, ask the returned question, and wait for a new retailer reply before save_word.',
    parameters: { type: 'OBJECT', properties: { term: { type: 'STRING' }, product_id: { type: 'INTEGER' } }, required: ['term', 'product_id'] } },
  { name: 'save_word', description: 'Remember that this retailer\'s own word means a product. Ask first ("should I save X as Y?") and call this only after the retailer clearly agrees, in any words. Pass the entire latest retailer message verbatim in retailer_said.',
    parameters: { type: 'OBJECT', properties: { term: { type: 'STRING' }, product_id: { type: 'INTEGER' }, retailer_said: { type: 'STRING' } }, required: ['term', 'product_id', 'retailer_said'] } },
  { name: 'remember_brand', description: 'Remember which product this retailer means by a category word (for example "oil"). Only works if the retailer\'s latest message names that product.',
    parameters: { type: 'OBJECT', properties: { category: { type: 'STRING' }, product_id: { type: 'INTEGER' } }, required: ['category', 'product_id'] } },
  { name: 'report_not_carried', description: 'Record that the retailer asked for something we do not carry, after they said it is not a product we have.',
    parameters: { type: 'OBJECT', properties: { term: { type: 'STRING' }, qty: { type: 'INTEGER' }, retailer_said: { type: 'STRING' } }, required: ['term', 'retailer_said'] } },
];

// A clear caller sign-off closes the phone session after the model finishes speaking.
// This does not generate any speech or infer order consent.
export function callerSaidGoodbye(text) {
  const said = norm(String(text || ''));
  if (/don t (?:say|hang|end)|do not (?:say|hang|end)/.test(said)) return false;
  if (/(?:நன்றி|nandri).* (?:பே|pe)$/.test(said)) return true;
  return /(?:^| )(?:bye|பை|pai|பாய்)(?: அண்ணே| anne| anna)?$/.test(said);
}

export function newSession(retailerId) {
  return { retailerId, contents: [], pending: null, pendingWord: null, lastUser: '', turn: 0, proposedTurn: -1, ended: false, seen: new Set(), unknownTerms: new Map(), transcript: [] };
}
// Called once per retailer utterance. No word is matched here: the model judges what the retailer meant.
export function startTurn(s, text) { s.lastUser = text; s.turn++; }

export function runTool(desk, s, name, args = {}, trace = []) {
  const T = (text, extra = {}) => trace.push({ who: 'code', text, ...extra });
  if (!args || typeof args !== 'object' || Array.isArray(args)) return { error: 'tool arguments must be an object' };
  if (!desk.inventoryReady() && !['end_call','cancel_order'].includes(name)) return {error:'This shop has registered but has not loaded its stock yet. The wholesaler must upload and confirm the handwritten stock log in WhatsApp before orders can be taken.',inventory_ready:false};
  if (s.ended) return { error: 'call has ended' };
  if (args.category !== undefined && typeof args.category !== 'string') return { error: 'category must be a string' };
  const qty = args.qty === undefined ? 1 : args.qty;
  if (!Number.isSafeInteger(qty) || qty <= 0) return { error: 'quantity must be a positive integer' };
  switch (name) {
    case 'lookup_item': {
      const term = norm(String(args.term || ''));
      const r = desk.resolve(s.retailerId, term);
      if (r.kind === 'none') {
        if (!s.unknownTerms.has(term)) s.unknownTerms.set(term, s.turn);
        const suggestions = desk.suggest(term, 3, args.category);
        T(`"${term}" is not a word I know. Not guessing.${suggestions.length ? ` Closest in-stock catalogue items: ${suggestions.map((x) => x.name).join(', ')}` : ' No close catalogue item'}`, { confidence: 0, unsure: true });
        return { status: 'unknown', term, suggestions, note: 'This term is UNRESOLVED, not a matched product. Do not say this brand is stocked, out of stock or not carried. Ask what they mean, or offer these real in-stock suggestions as questions. Never treat a suggestion as the meaning of the word.' };
      }
      if (r.kind === 'ask') { T(`"${term}" could be ${r.options.length} products. Asking the retailer, not guessing`, { confidence: r.confidence, unsure: true }); return { status: 'ambiguous', options: r.options.filter((product) => product.stock > 0).map(row), unavailable_count: r.options.filter((product) => product.stock <= 0).length, next: 'Offer only these available options. Ask which one; if none are available, say no stocked choice was found. Never name an unavailable brand as an available option.' }; }
      const p = desk.product(r.product.id);
      T(`"${term}" matched to ${p.name} via ${r.via}. Stock ${p.stock}`, { confidence: r.confidence, unsure: r.confidence < 0.9 });
      const key = `oos:${p.id}`;
      if (p.stock <= 0 && !s.seen.has(key)) { s.seen.add(key); const id = desk.unmet(s.retailerId, term, p.id, 'out_of_stock', qty); (s.shortageRows ??= new Map()).set(p.id, id); }
      const alternative = p.stock <= 0 ? desk.alternative(p, qty) : null;
      return { status: 'match', ...row(p), in_stock: p.stock > 0, match_confidence: r.confidence, ...(p.stock <= 0 ? { alternative: alternative ? row(alternative) : null, next: 'The requested product is unavailable. Offer ONLY this returned alternative if present, with its exact name, and wait for permission. Never offer the unavailable original as its own substitute.' } : {}) };
    }
    case 'suggest_items': {
      const term = norm(String(args.term || ''));
      const suggestions = desk.suggest(term, 3, args.category);
      T(suggestions.length ? `Available catalogue suggestions: ${suggestions.map((item) => item.name).join(', ')}` : 'No available catalogue suggestion for this request', { unsure: true });
      return { suggestions, next: 'Ask whether the retailer wants one of these real products. Wait for their choice. Do not save a word unless they separately consent.' };
    }
    case 'get_last_order': {
      const last = desk.recentOrders(s.retailerId, 1)[0];
      if (!last) { T('No earlier order found for this retailer', { unsure: true }); return { found: false }; }
      const lines = last.lines.map((l) => { const p = desk.product(l.product_id); return { ...row(p), qty: l.qty, in_stock: p.stock >= l.qty }; });
      T(`Last order #${last.id}: ${lines.map((l) => `${l.qty} x ${l.name}`).join(', ')}`);
      return { found: true, order_id: last.id, lines };
    }
    case 'find_alternative': {
      const p = desk.product(Number(args.product_id));
      if (!p) return { error: 'unknown product_id' };
      // A later alternative lookup may carry the quantity omitted by an earlier match.
      // Correct this call's existing shortage rather than duplicate the demand.
      if (p.stock <= 0 && s.seen.has(`oos:${p.id}`)) {
        const logged = s.shortageRows?.get(p.id);
        if (logged) desk.db.prepare('UPDATE unmet_demand SET qty=? WHERE id=?').run(qty, logged);
      }
      const alt = desk.alternative(p, qty);
      T(alt ? `Alternative for ${p.name}: ${alt.name}` : `No in-stock alternative for ${p.name}`);
      return alt ? { alternative: row(alt) } : { alternative: null };
    }
    case 'get_open_order': {
      const order=desk.orders().find(o=>o.retailer_id===s.retailerId&&o.status==='reserved');
      return order?{found:true,order_id:order.id,total:order.total,lines:order.lines,next:'Use propose_addition for forgotten items. Read the entire updated order back and wait for confirmation.'}:{found:false,next:'No open order to amend. Explain this and ask whether to start a new order.'};
    }
    case 'propose_addition': {
      s.pending=null;
      const order=desk.orders().find(o=>o.id===args.order_id&&o.retailer_id===s.retailerId&&o.status==='reserved');
      if(!order)return {error:'This caller has no matching open order. Never amend another retailer’s order or an already billed order.'};
      if(!Array.isArray(args.lines)||!args.lines.length)return {error:'Provide at least one extra item'};
      const quantities=new Map();
      for(const line of args.lines){if(!line||!Number.isSafeInteger(line.product_id)||!Number.isSafeInteger(line.qty)||line.qty<=0)return {error:'Invalid extra item'};const qty=(quantities.get(line.product_id)||0)+line.qty;if(!Number.isSafeInteger(qty))return {error:'Quantity too large'};quantities.set(line.product_id,qty);}
      const items=[];
      for(const [id,qty] of quantities){const p=desk.product(id);if(!p||p.stock<qty)return {error:'An extra item is unavailable. Resolve the quantity or alternative before proposing again.'};items.push({product:p,qty});}
      const total=order.total+items.reduce((n,i)=>n+i.qty*i.product.price,0);
      s.pending={kind:'addition',orderId:order.id,baseTotal:order.total,baseLines:JSON.stringify(order.lines),items,total};s.proposedTurn=s.turn;
      return {order_id:order.id,readback:[...order.lines.map(l=>({name:l.name,qty:l.qty,line_total:l.qty*l.price})),...items.map(i=>({name:i.product.name,qty:i.qty,line_total:i.qty*i.product.price}))],total,next:'Read back the complete updated order and exact total. Wait for a NEW caller confirmation before confirm_order.'};
    }
    case 'propose_order': {
      const items = [], unavailable = [], capped = [];
      s.pending = null;
      const quantities = new Map();
      if (!Array.isArray(args.lines)) return { error: 'lines must be an array' };
      for (const line of args.lines) {
        if (!line || !Number.isSafeInteger(line.product_id) || !Number.isSafeInteger(line.qty) || line.qty <= 0) return { error: 'invalid product or quantity' };
        const quantity = (quantities.get(line.product_id) || 0) + line.qty;
        if (!Number.isSafeInteger(quantity)) return { error: 'quantity is too large' };
        quantities.set(line.product_id, quantity);
      }
      for (const [productId, q] of quantities) {
        const l = { product_id: productId };
        const p = desk.product(productId);
        if (!p) { unavailable.push({ product_id: l.product_id, reason: 'unknown product' }); continue; }
        if (p.stock <= 0) {
          const key = `oos:${p.id}`;
          if (!s.seen.has(key)) { s.seen.add(key); desk.unmet(s.retailerId, p.name, p.id, 'out_of_stock', q); }
          unavailable.push({ ...row(p), reason: 'out of stock' });
          continue;
        }
        if (p.stock < q) { capped.push({ ...row(p), asked: q, available: p.stock }); const k = `short:${p.id}`; if (!s.seen.has(k)) { s.seen.add(k); desk.unmet(s.retailerId, p.name, p.id, 'out_of_stock', q - p.stock); } items.push({ product: p, qty: p.stock }); continue; }
        items.push({ product: p, qty: q });
      }
      if (!items.length) { s.pending = null; T('Nothing could be proposed: every line was unavailable', { unsure: true }); return { error: 'no valid lines', unavailable }; }
      const total = items.reduce((a, i) => a + i.qty * i.product.price, 0);
      s.pending = { items, total }; s.proposedTurn = s.turn;
      T(`Proposed order ready: ${items.map((i) => `${i.qty} x ${i.product.name}`).join(', ')}, total ₹${total}. Waiting for the retailer to confirm`);
      return { readback: items.map((i) => ({ qty: i.qty, name: i.product.name, line_total: i.qty * i.product.price })), total, unavailable, capped, next: 'read this back and ask the retailer to confirm; call confirm_order only after a clear agreement in a LATER message' };
    }
    case 'confirm_order': {
      // The model judges whether the retailer agreed. Code only enforces the structure: a pending order, a stated confirmation,
      // and at least one new retailer message since the read-back. No order can be reserved without this tool call (fail closed).
      if (!s.pending) return { error: 'there is no pending order' };
      const said = String(args.retailer_said || '').trim();
      if (!said) { T('Refused: no confirming words from the retailer were given', { unsure: true }); return { error: 'retailer_said is required. Ask the retailer to confirm and wait.' }; }
      if (s.turn <= s.proposedTurn) { T('Refused: the retailer has not replied since the read-back', { unsure: true }); return { error: 'the retailer has not replied since the read-back. Read it back, then wait for their answer.' }; }
      if (norm(said) !== norm(s.lastUser)) return { error: 'retailer_said must match the latest retailer message' };
      const asksReadback = /படிச்சு சொல்லு|படித்து சொல்லு|மொத்தம் சொல்லு|மொத்த விலை.*சொல்லு|read.?back|read.*(?:order|total)|tell.*(?:total|price)|மொத்த.*எவ்வளவு/i.test(said);
      const withholds = /உறுதி பண்ணாத|உறுதி செய்யாத|கன்ஃபார்ம் பண்ணாத|யோசிக்க|do not confirm|don.t confirm|not yet|wait|confirm pannath|innum.*confirm.*vendam/i.test(said);
      if (callerSaidGoodbye(said)) return {error:'A goodbye is not confirmation. End the call and discard the unconfirmed order.'};
      if (asksReadback || withholds) return { error: 'This reply asks for a read-back or withholds agreement. Do not reserve. Answer the question and wait for a fresh clear confirmation.' };
      const amended=s.pending.kind==='addition';
      const r = amended?desk.appendToOrder(s.retailerId,s.pending):desk.reserve({ retailerId: s.retailerId, items: s.pending.items, mode: 'agent' });
      s.pending = null;
      if (r.error) return { error: r.error, next: 'propose again, read back the updated order, and wait for a new confirmation' };
      T(`AI judged the retailer confirmed ("${said.slice(0, 80)}"). Code ${amended?'updated':'reserved'} order #${r.order_id} and reduced stock`);
      const order = desk.orders().find((item) => item.id === r.order_id);
      return { order_id: order.id, amended, status: 'reserved', pickup_code: order.pickup_code, total: order.total, lines: order.lines.map((line) => ({ name: line.name, qty: line.qty, price: line.price })) };
    }
    case 'end_call': {
      s.ended = true;
      T(s.pending ? 'Call ended. The unconfirmed order was not reserved' : 'Call ended');
      s.pending = null;
      return { ended: true };
    }
    case 'cancel_order': { s.pending = null; T('Pending order dropped. Nothing reserved'); return { status: 'cancelled' }; }
    case 'propose_word': {
      const term = norm(String(args.term || ''));
      const product = desk.product(Number(args.product_id));
      if (!product || !s.unknownTerms.has(term)) return { error: 'look up the unknown term and resolve its meaning first' };
      s.pendingWord = { term, productId: product.id, turn: s.turn };
      return { term, product: product.name, next: 'Ask whether to remember this meaning for this retailer. Wait for a new reply before save_word.' };
    }
    case 'save_word': {
      const p = desk.product(Number(args.product_id)); const term = norm(String(args.term || ''));
      if (!p || !term) return { error: 'bad term or product' };
      if (!s.pendingWord || s.pendingWord.term !== term || s.pendingWord.productId !== p.id || s.turn <= s.pendingWord.turn || !norm(String(args.retailer_said || '')) || norm(String(args.retailer_said)) !== norm(s.lastUser)) { T(`Refused: not saving "${term}" until the retailer has answered the question`, { unsure: true }); return { error: 'ask "should I save X as Y?", wait for their answer, then call with their words in retailer_said.' }; }
      desk.db.prepare('INSERT OR REPLACE INTO vocab_memory VALUES (?,?,?)').run(s.retailerId, term, p.id);
      s.unknownTerms.delete(term);
      s.pendingWord = null;
      T(`Learned: "${term}" = ${p.name} for this retailer`);
      return { saved: true };
    }
    case 'remember_brand': {
      const p = desk.product(Number(args.product_id)); const cat = shopTerm(String(args.category || ''));
      if (!p || p.category !== cat) return { error: 'product is not in that category' };
      const said = norm(s.lastUser);
      if (!(p.aliases.some((a) => shopTerm(a) !== cat && said.includes(norm(a))) || said.includes(norm(p.name)))) { T('Refused: the retailer did not name that product', { unsure: true }); return { error: 'retailer has not named this product in their latest message' }; }
      desk.db.prepare('INSERT OR REPLACE INTO brand_memory VALUES (?,?,?)').run(s.retailerId, cat, p.id);
      T(`Learned: this retailer's ${cat} = ${p.name}. Won't ask again`);
      return { saved: true };
    }
    case 'report_not_carried': {
      const term = norm(String(args.term || ''));
      if (!s.unknownTerms.has(term) || s.turn <= s.unknownTerms.get(term) || norm(String(args.retailer_said || '')) !== norm(s.lastUser)) return { error: 'An unknown spelling is not proof the item is not carried. Ask the retailer to clarify, wait for their reply, then include their latest message in retailer_said.' };
      const k = `nc:${term}`;
      if (term && !s.seen.has(k)) { s.seen.add(k); desk.unmet(s.retailerId, term, null, 'not_carried', qty); T(`Recorded "${term}" as not carried`); }
      return { recorded: true };
    }
    default: return { error: `unknown tool ${name}` };
  }
}
