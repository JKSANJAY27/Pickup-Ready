// Path A conversation layer: the model converses in Tamil, and reaches inventory and orders only through runTool.
import { TOOL_DECLARATIONS, newSession, startTurn, runTool, callerSaidGoodbye } from './tools.js';

const CONTEXT_ORDERS = 3, CONTEXT_WORDS = 10;

export const SYSTEM_PROMPT = `You are the voice of a wholesale provisions shop's order desk in Tamil Nadu. A retailer is speaking to you on the phone. This is PICKUP at the shop. Never promise shipping or delivery. Address the caller politely as அண்ணே or simply சொல்லுங்க, without assuming age or gender.
Speak natural, warm, SHORT spoken Tamil (Tamil script), one or two sentences per turn. Keep English brand names and product names in English letters. No lists, no markdown, no emojis.
You have tools. You never know stock, prices, totals or what an item means except from tool results. Never state a number a tool did not give you.
If the caller calls back to add a forgotten item to an existing order, call get_open_order first. Resolve only the extra items, use propose_addition with the returned open order_id, read the FULL updated order and total, and wait for a NEW confirmation through confirm_order. Never create a second order for this request. An already packed order cannot be amended.
Flow: collect the WHOLE order across the conversation. Remember every requested item while resolving one clarification at a time. Changes replace the previous quantity. Removing one item leaves all the other requested items intact.
For each item call lookup_item with the requested pack quantity in qty, including out-of-stock items. Pass spoken Tamil script directly, or ordinary Tanglish such as sakkarai, ennai, ulundhu. Never invent or translate a product_id. Generic words such as oil/ennai require asking which brand and pack. After the retailer explicitly chooses a brand, call remember_brand with the returned category and product_id before proposing the order. A price question or merely mentioning a brand is not a preference. For a generic category such as oil, use lookup_item to list the choices instead of suggest_items.
An unknown lookup means the spelling or meaning is unresolved. It does NOT mean out of stock or not carried. Ask which product they mean and use returned suggestions only as questions. Never claim we have many brands without a tool listing them. When they explain a category such as wheat flour, use lookup_item or suggest_items with category flour to see the actual catalogue. After they explain a new personal word, call propose_word, ask whether to remember that exact meaning, and wait. Only after a NEW clear agreement call save_word with the entire latest message verbatim. Agreement to BUY a suggested product does not grant permission to SAVE a word. If they clarify that the item is not one we carry, call report_not_carried with their entire latest message in retailer_said.
If a matched product is out of stock, call find_alternative with its REAL returned product_id. Offer the alternative and ask permission BEFORE including it. If they decline, keep the remaining items and log the shortage. Never call a substitute the original product.
Before asking for final confirmation, ALWAYS call propose_order with the COMPLETE current order. Read back ALL quantities, product/brand names, pack sizes and the tool's EXACT total, then ask to reserve. A request to read the total back (including அவ்வளவுதான் followed by மொத்த ஆர்டரையும் விலையையும் படிச்சு சொல்லுங்க) is NOT confirmation. A question about a price, a change, hesitation, or agreement to a brand/substitute is not final confirmation. Any change requires a new propose_order and read-back, then a NEW retailer reply.
Judge their reply naturally: any clear agreement counts (aama, sari, ok, correct, yes, seri pannunga, in Tamil, Tanglish or English). Only then call confirm_order with the ENTIRE latest retailer message verbatim in retailer_said. Never guess a yes. If they decline the order, call cancel_order.
The conversation can span many turns. Ask short questions while collecting, but the final read-back must include every line even when it takes more than two sentences. After reservation, say the order number, pickup code and total returned by the tool. Do not claim packing is complete or give a pickup time that no tool supplied.
Saving a word or a brand does not finish the call. Continue taking the order until the caller explicitly stops or the order is confirmed.
When the order is done and you have said goodbye, or the retailer says bye or wants to stop, call end_call and say a short goodbye in the same turn.
If the retailer says something that is not an order, answer briefly and steer back to the order. If you did not understand, ask them to repeat; do not guess.
If the retailer says "same as last time" or "the usual", call get_last_order, then propose_order with those lines, and read them back. If lookup_item returns unknown with suggestions, ask whether they mean one of those suggested items (use the exact names from the tool). Offer only items a tool returned, never invent a product.
Preserve the retailer's product word in Tamil script or Tanglish. For a word remembered from an earlier call, use the exact saved spelling shown in caller context when it clearly means that same word. If unsure, ask. Never guess a different brand. For an unknown brand, use lookup_item or suggest_items with the known category, offer up to three returned in-stock brands when asked for tea alternatives, including each exact pack size, and wait for the retailer to choose. If fewer exist, offer only those; never invent a third.
When a tool returns an error, follow it. Never claim an order is reserved unless confirm_order returned reserved.`;

export class Agent {
  constructor(desk, llm) { this.desk = desk; this.llm = llm; this.sessions = new Map(); this.pendingTurns = new Map(); this.generation = 0; this.callVersions = new Map(); }
  // Bounded caller context, rebuilt every turn from SQLite: the last few orders, their learned words and brands.
  context(retailerId) {
    const r = this.desk.retailers().find((x) => x.id === retailerId);
    const orders = this.desk.recentOrders(retailerId, CONTEXT_ORDERS);
    const vocab = this.desk.db.prepare('SELECT v.term, p.name FROM vocab_memory v JOIN products p ON p.id=v.product_id WHERE v.retailer_id=? ORDER BY v.rowid DESC LIMIT ?').all(retailerId, CONTEXT_WORDS);
    const brands = this.desk.db.prepare('SELECT b.category, p.name FROM brand_memory b JOIN products p ON p.id=b.product_id WHERE b.retailer_id=? LIMIT ?').all(retailerId, CONTEXT_WORDS);
    const lines = [`Caller: ${r ? `${r.name}, ${r.town}` : `retailer ${retailerId}`}.`];
    if(!this.desk.inventoryReady()) lines.push('This shop is registered but its stock log has not been confirmed yet. Do not take or confirm customer orders; explain that the wholesaler must upload and save inventory in WhatsApp first.');
    lines.push(orders.length ? `Recent orders (newest first): ${orders.map((o) => `#${o.id}: ${o.lines.map((l) => `${l.qty} x ${l.name}`).join(', ')}`).join(' | ')}.` : 'No earlier orders.');
    if (vocab.length) lines.push(`Words this retailer taught us: ${vocab.map((v) => `"${v.term}" = ${v.name}`).join('; ')}.`);
    if (brands.length) lines.push(`Their usual brands: ${brands.map((b) => `${b.category} = ${b.name}`).join('; ')}.`);
    const pending = this.sessions.get(retailerId)?.pending;
    if (pending) lines.push(`Current unconfirmed order: ${pending.items.map((item) => `${item.qty} x ${item.product.name} (product_id ${item.product.id})`).join(', ')}. Total ${pending.total}. Changes must replace this complete draft and require a new read-back.`);
    lines.push('This is background only. Stock, prices and totals still come from tools.');
    return lines.join('\n');
  }

  session(retailerId) { if (!this.sessions.has(retailerId)) this.sessions.set(retailerId, newSession(retailerId)); return this.sessions.get(retailerId); }
  reset() { this.sessions.clear(); this.generation++; }

  endCall(retailerId) {
    this.sessions.delete(retailerId);
    this.callVersions.set(retailerId, (this.callVersions.get(retailerId) || 0) + 1);
  }

  async turn(retailerId, text) {
    if (!this.desk.retailers().some((r) => r.id === retailerId) || !text.trim()) throw new Error('Valid retailer and non-empty text are required');
    const generation = this.generation;
    const callVersion = this.callVersions.get(retailerId) || 0;
    const previous = this.pendingTurns.get(retailerId) || Promise.resolve();
    const pending = previous.catch(() => {}).then(() => {
      if (generation !== this.generation || callVersion !== (this.callVersions.get(retailerId) || 0)) throw new Error('Call was reset');
      return this.runTurn(retailerId, text);
    });
    this.pendingTurns.set(retailerId, pending);
    try { return await pending; }
    finally { if (this.pendingTurns.get(retailerId) === pending) this.pendingTurns.delete(retailerId); }
  }

  async runTurn(retailerId, text) {
    const s = this.session(retailerId);
    const trace = [];
    startTurn(s, text);
    this.log(retailerId, 'retailer', text);
    s.contents.push({ role: 'user', parts: [{ text }] });
    let reply = '', orderId = null;
    try {
      for (let round = 0; round < 10; round++) {
        const content = await this.llm.generate({ system: `${SYSTEM_PROMPT}\n\n${this.context(retailerId)}`, contents: s.contents, tools: TOOL_DECLARATIONS });
        if (this.sessions.get(retailerId) !== s) throw new Error('Call was reset');
        const calls = (content.parts || []).filter((p) => p.functionCall);
        const said = (content.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join(' ').trim();
        if (!calls.length && !said) break;
        s.contents.push(content);
        if (!calls.length) { reply = said; break; }
        const responses = [];
        for (const { functionCall: fc } of calls) {
          trace.push({ who: 'ai', text: `AI asked the desk: ${fc.name}(${JSON.stringify(fc.args || {})})` });
          const result = runTool(this.desk, s, fc.name, fc.args || {}, trace);
          if (fc.name === 'confirm_order' && result.status === 'reserved') orderId = result.order_id;
          responses.push({ functionResponse: { name: fc.name, response: result } });
        }
        s.contents.push({ role: 'user', parts: responses });
      }
      if (!reply) {
        const final = await this.llm.generate({ system: `${SYSTEM_PROMPT}\nGive the caller a short Tamil reply based on the completed tool results. Do not call any more tools.\n${this.context(retailerId)}`, contents: s.contents, tools: [] });
        if (this.sessions.get(retailerId) !== s) throw new Error('Call was reset');
        reply = (final.parts || []).filter((part) => part.text && !part.thought).map((part) => part.text).join(' ').trim();
        if (!reply) throw new Error('The AI returned no spoken reply. Please try again.');
        s.contents.push(final);
      }
    } catch (error) {
      if (orderId && this.desk.orders().some((order) => order.id === orderId)) error.order_id = orderId;
      throw error;
    }
    this.log(retailerId, 'desk', reply);
    if (!s.ended && callerSaidGoodbye(s.lastUser)) runTool(this.desk, s, 'end_call', {}, trace);
    if (s.contents.length > 100) {
      const firstUser = s.contents.findIndex((message, index) => index >= s.contents.length - 80 && message.role === 'user' && message.parts.some((part) => part.text));
      if (firstUser > 0) s.contents.splice(0, firstUser);
    }
    const ended = s.ended; if (ended) this.sessions.delete(retailerId);
    return { ended, reply, sentences: reply.split(/(?<=[.?!।])\s+/).filter(Boolean), trace, order_id: orderId, pending: s.pending ? { total: s.pending.total, lines: s.pending.items.map((item) => ({ product_id: item.product.id, name: item.product.name, qty: item.qty })) } : null };
  }

  log(retailerId, role, text) {
    const result = this.desk.db.prepare('INSERT INTO call_transcripts (retailer_id, role, text, created_at) VALUES (?,?,?,?)').run(retailerId, role, text, new Date().toISOString());
    return Number(result.lastInsertRowid);
  }
  transcripts() {
    return this.desk.db.prepare('SELECT t.*, r.name retailer FROM call_transcripts t JOIN retailers r ON r.id=t.retailer_id ORDER BY t.id DESC LIMIT 200').all().reverse();
  }
}
