// Keep deterministic checks independent of any developer API key.
delete process.env.GEMINI_API_KEY;
// Deterministic scenarios through the same tools, HTTP routes and browser lifecycle used by the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { openDb } from '../server/db.js';
import { Desk } from '../server/desk.js';
import { Agent } from '../server/agent.js';
import { createApp } from '../server/index.js';
import { newSession, startTurn, runTool } from '../server/tools.js';

const fresh = (t) => { const db = openDb(':memory:'); t.after(() => db.close()); return new Desk(db); };
const tool = (d, s, name, args) => runTool(d, s, name, args);
function draft(d, retailer = 1, lines = [{ product_id: 9, qty: 5 }]) {
  const s = newSession(retailer); startTurn(s, 'order');
  const proposal = tool(d, s, 'propose_order', { lines });
  return { s, proposal };
}
function confirm(d, s) { startTurn(s, 'seri pannunga'); return tool(d, s, 'confirm_order', { retailer_said: 'seri pannunga' }); }

test('two callers competing for the last stock: exactly one reservation succeeds', (t) => {
  const d = fresh(t); d.db.prepare('UPDATE products SET stock=1 WHERE id=9').run();
  const a = draft(d, 1, [{ product_id: 9, qty: 1 }]);
  const b = draft(d, 2, [{ product_id: 9, qty: 1 }]);
  assert.equal(confirm(d, a.s).status, 'reserved');
  assert.match(confirm(d, b.s).error, /Stock changed/);
  assert.equal(b.s.pending, null);
  assert.equal(d.orders().length, 1); assert.equal(d.product(9).stock, 0);
});

test('duplicate lines are combined before applying the available-stock cap', (t) => {
  const d = fresh(t);
  const { s, proposal } = draft(d, 1, [{ product_id: 11, qty: 10 }, { product_id: 11, qty: 10 }]);
  assert.equal(proposal.readback.length, 1); assert.equal(proposal.readback[0].qty, 14);
  assert.equal(proposal.total, 14 * 540);
  assert.equal(confirm(d, s).status, 'reserved'); assert.equal(d.product(11).stock, 0);
  assert.equal(d.owner().unmet[0].qty, 6);
});

test('invalid quantities never create a pending order or change stock', (t) => {
  const d = fresh(t);
  for (const qty of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '2', null]) {
    const { s, proposal } = draft(d, 1, [{ product_id: 9, qty }]);
    assert.ok(proposal.error, String(qty)); assert.equal(s.pending, null);
  }
  assert.equal(d.product(9).stock, 200); assert.equal(d.orders().length, 0);
});

test('a failed database write rolls back every line, stock change and order header', (t) => {
  const d = fresh(t);
  d.db.exec("CREATE TRIGGER fail_salt BEFORE INSERT ON order_lines WHEN NEW.product_id=18 BEGIN SELECT RAISE(ABORT, 'injected failure'); END");
  const { s } = draft(d, 1, [{ product_id: 9, qty: 2 }, { product_id: 18, qty: 1 }]);
  assert.match(confirm(d, s).error, /injected failure/);
  assert.equal(d.product(9).stock, 200); assert.equal(d.product(18).stock, 150);
  assert.equal(d.orders().length, 0);
  assert.equal(d.db.prepare('SELECT COUNT(*) n FROM order_lines').get().n, 0);
});

test('confirmation uses the latest actual words and closed calls cannot mutate orders', (t) => {
  const d = fresh(t); const { s } = draft(d);
  startTurn(s, 'hmm');
  assert.ok(tool(d, s, 'confirm_order', { retailer_said: 'yes' }).error);
  tool(d, s, 'end_call');
  assert.ok(confirm(d, s).error); assert.equal(d.orders().length, 0);
});

test('vocabulary requires a prior question for that word, a later reply, and is isolated by retailer', (t) => {
  const d = fresh(t); const s = newSession(1); startTurn(s, 'hello');
  const save = (term, said) => tool(d, s, 'save_word', { term, product_id: 9, retailer_said: said });
  assert.ok(save('vellai', 'hello').error);
  tool(d, s, 'lookup_item', { term: 'vellai' });
  assert.ok(save('vellai', 'hello').error);
  tool(d, s, 'propose_word', { term: 'vellai', product_id: 9 });
  startTurn(s, 'aama'); assert.ok(save('another word', 'aama').error);
  assert.ok(save('vellai', 'yes').error); assert.equal(save('vellai', 'aama').saved, true);
  assert.equal(d.resolve(1, 'vellai').product.id, 9); assert.equal(d.resolve(2, 'vellai').kind, 'none');
});

test('packer additions update the owner total immediately and reject changes after packing', async (t) => {
  const d = fresh(t); const { s } = draft(d); const id = confirm(d, s).order_id;
  assert.equal((await d.addToOrder(id, '2 uppu')).ok, true);
  assert.equal(d.owner().order_value, 5 * 46 + 2 * 22);
  const pendingAdd = d.addToOrder(id, '1 uppu');
  const bill = d.pack(id);
  assert.equal((await pendingAdd).ok, false);
  assert.equal(bill.total, 274); assert.equal(d.product(18).stock, 148);
  assert.equal(d.pack(id), null);
});

test('new shortage episodes notify the same retailer again, without duplicate restock messages', (t) => {
  const d = fresh(t);
  d.unmet(1, 'ulundhu', 7, 'out_of_stock', 2); d.unmet(1, 'ulundhu', 7, 'out_of_stock', 1);
  assert.equal(d.restock(7, 2).notified, 1); assert.equal(d.restock(7, 1).notified, 0);
  d.db.prepare('UPDATE products SET stock=0 WHERE id=7').run();
  assert.equal(d.restock(7, 1).notified, 0);
  d.db.prepare('UPDATE products SET stock=0 WHERE id=7').run();
  d.unmet(1, 'ulundhu', 7, 'out_of_stock', 1);
  assert.equal(d.restock(7, 1).notified, 1); assert.equal(d.notifications().length, 2);
  for (const qty of [0, -1, 0.5, Infinity]) assert.equal(d.restock(7, qty), null);
});

test('an AI response arriving after reset cannot reserve an old draft', async (t) => {
  const d = fresh(t); let release, started;
  const ready = new Promise((resolve) => { started = resolve; });
  const a = new Agent(d, { generate: () => { started(); return new Promise((resolve) => { release = resolve; }); } });
  const pending = a.turn(1, '5 sakkarai'); await ready;
  a.reset(); d.reset();
  release({ role: 'model', parts: [{ functionCall: { name: 'propose_order', args: { lines: [{ product_id: 9, qty: 5 }] } } }] });
  await assert.rejects(pending, /reset/); assert.equal(d.orders().length, 0); assert.equal(a.sessions.size, 0);
});

test('orders and stock survive closing and reopening the database', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pickup-eval-')); const path = join(dir, 'db.sqlite');
  try {
    let db = openDb(path); const d = new Desk(db); const { s } = draft(d); confirm(d, s); db.close();
    db = openDb(path); const reopened = new Desk(db);
    assert.equal(reopened.orders().length, 1); assert.equal(reopened.product(9).stock, 195); db.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('HTTP no-key startup and keyed mock flow through reservation, packing, insights and reset', async (t) => {
  const d = fresh(t); let hasKey = false, round = 0;
  const responses = [
    { functionCall: { name: 'propose_order', args: { lines: [{ product_id: 9, qty: 5 }] } } },
    { text: '5 Sugar, 230. சரியா?' },
    { functionCall: { name: 'confirm_order', args: { retailer_said: 'sari' } } },
    { text: 'பதிவு செய்தாச்சு.' },
  ];
  const app = createApp(d.db, { generate: async () => ({ role: 'model', parts: [responses[round++]] }) }, () => hasKey);
  await new Promise((resolve, reject) => { app.once('error', reject); app.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise((resolve) => app.close(resolve)));
  const base = `http://127.0.0.1:${app.address().port}`;
  const request = async (path, body) => fetch(base + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await request('/')).status, 200);
  assert.equal((await (await request('/api/health')).json()).status, 'ok');
  assert.equal((await (await request('/api/config')).json()).live_ai, false);
  for (const path of ['/api/agent/turn', '/api/live/start']) assert.equal((await request(path, { retailer_id: 1, text: 'hi' })).status, 503);
  hasKey = true;
  await request('/api/agent/turn', { retailer_id: 1, text: '5 sakkarai' });
  assert.equal((await (await request('/api/orders')).json()).length, 0);
  const confirmed = await (await request('/api/agent/turn', { retailer_id: 1, text: 'sari' })).json();
  assert.ok(confirmed.order_id);
  const id = confirmed.order_id;
  assert.equal((await (await request(`/api/orders/${id}/add`, { text: '1 uppu' })).json()).ok, true);
  assert.equal((await (await request(`/api/orders/${id}/pack`, {})).json()).total, 252);
  assert.equal((await request(`/api/orders/${id}/pack`, {})).status, 409);
  d.unmet(1, 'ulundhu', 7, 'out_of_stock', 2);
  assert.equal((await (await request('/api/owner')).json()).insights[0].qty, 2);
  assert.equal((await (await request('/api/restock', { product_id: 7, qty: 2 })).json()).notified, 1);
  await request('/api/reset', {});
  assert.equal(d.orders().length, 0); assert.equal(d.notifications().length, 0); assert.equal(d.product(9).stock, 200);
});

test('browser live startup releases the server session and audio context when mic permission is denied', async () => {
  const requests = []; let closed = 0;
  const sandbox = { window: {}, AudioContext: class { createGain() { return { gain: { value: 1 }, connect() {} }; } close() { closed++; } },
    navigator: { mediaDevices: { getUserMedia: async () => { throw new Error('Permission denied'); } } },
    fetch: async (path) => { requests.push(path); return { ok: true, json: async () => ({ session: 'live1' }) }; },
  };
  vm.runInNewContext(readFileSync(new URL('../public/live.js', import.meta.url), 'utf8'), sandbox);
  await assert.rejects(sandbox.window.startLive(1, () => {}), /Permission denied/);
  assert.equal(closed, 1); assert.ok(requests.includes('/api/live/stop?session=live1'));
  await sandbox.window.stopLive(); assert.equal(closed, 1);
});

test('browser live resampling preserves one second of 48k audio across worklet blocks', async () => {
  let worklet, sourceConnected = false, muted = false, samples = 0, stopTracks = 0;
  const sandbox = { window: {}, Blob, URL,
    AudioContext: class {
      constructor(options) { this.sampleRate = options?.sampleRate || 48000; this.audioWorklet = { addModule: async () => {} }; }
      createMediaStreamSource() { return { connect() { sourceConnected = true; } }; }
      createGain() { return { gain: { set value(value) { muted = value === 0; } }, connect() {} }; }
      close() {}
    },
    AudioWorkletNode: class { constructor() { this.port = {}; worklet = this; } connect() {} disconnect() {} },
    EventSource: class { close() {} },
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() { stopTracks++; } }] }) } },
    fetch: async (path, options) => {
      if (path.startsWith('/api/live/audio')) samples += options.body.byteLength / 2;
      return { ok: true, json: async () => ({ session: 'live1' }) };
    },
  };
  vm.runInNewContext(readFileSync(new URL('../public/live.js', import.meta.url), 'utf8'), sandbox);
  await sandbox.window.startLive(1, () => {});
  for (let block = 0; block < 375; block++) worklet.port.onmessage({ data: new Float32Array(128).fill(0.5) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sourceConnected, true); assert.equal(muted, true);
  assert.equal(samples, 16000);
  await sandbox.window.stopLive(); assert.equal(stopTracks, 1);
});

test('overlapping text turns for one retailer are processed in arrival order', async (t) => {
  const d = fresh(t); let release, started, calls = 0;
  const ready = new Promise((resolve) => { started = resolve; });
  const a = new Agent(d, { generate: async () => {
    calls++;
    if (calls === 1) { started(); await new Promise((resolve) => { release = resolve; }); }
    return { role: 'model', parts: [{ text: 'வணக்கம்.' }] };
  } });
  const first = a.turn(1, 'hello'); await ready;
  const second = a.turn(1, 'next'); await Promise.resolve();
  assert.equal(calls, 1);
  release(); await Promise.all([first, second]);
  assert.deepEqual(a.transcripts().map((row) => row.role), ['retailer', 'desk', 'retailer', 'desk']);
  assert.equal(a.pendingTurns.size, 0);
});

test('unavailable proposals record unmet demand even without an earlier lookup', (t) => {
  const d = fresh(t);
  const { s, proposal } = draft(d, 1, [{ product_id: 7, qty: 3 }]);
  assert.ok(proposal.error);
  assert.equal(d.owner().unmet[0].qty, 3);
  tool(d, s, 'lookup_item', { term: 'ulundhu', qty: 3 });
  assert.equal(d.owner().unmet[0].qty, 3);
});

test('Tamil script and common transliterations resolve against an existing catalogue', (t) => {
  const d = fresh(t);
  for (const term of ['sakkaraai', 'sarkkarai', 'சர்க்கரை', 'சீனி']) assert.equal(d.resolve(1, term).product.id, 9, term);
  for (const term of ['ulunthu', 'ulundu', 'உளுந்து']) assert.equal(d.resolve(1, term).product.id, 7, term);
  for (const term of ['ennai', 'எண்ணெய்']) assert.equal(d.resolve(1, term).kind, 'ask', term);
  assert.equal(d.resolve(1, 'கோல்ட் வின்னர்').product.id, 2);
});

test('agreeing to buy an unknown-word suggestion does not grant vocabulary consent', (t) => {
  const d = fresh(t), s = newSession(1); startTurn(s, '2 vellai');
  tool(d, s, 'lookup_item', { term: 'vellai' }); startTurn(s, 'ஆமா சர்க்கரைதான்');
  assert.ok(tool(d, s, 'save_word', { term: 'vellai', product_id: 9, retailer_said: s.lastUser }).error);
  tool(d, s, 'propose_word', { term: 'vellai', product_id: 9 });
  assert.ok(tool(d, s, 'save_word', { term: 'vellai', product_id: 9, retailer_said: s.lastUser }).error);
  startTurn(s, 'சரி நினைவில் வச்சுக்கோங்க');
  assert.ok(tool(d, s, 'save_word', { term: 'vellai', product_id: 18, retailer_said: s.lastUser }).error);
  assert.equal(tool(d, s, 'save_word', { term: 'vellai', product_id: 9, retailer_said: s.lastUser }).saved, true);
});

test('an unknown spelling cannot be logged as not carried in the same turn', (t) => {
  const d = fresh(t), s = newSession(1); startTurn(s, 'dragon fruit');
  tool(d, s, 'lookup_item', { term: 'dragon fruit' });
  assert.ok(tool(d, s, 'report_not_carried', { term: 'dragon fruit', retailer_said: s.lastUser }).error);
  assert.equal(d.owner().unmet.length, 0);
  startTurn(s, 'ஆமா உங்க கடையில இல்லாத பழம்தான்');
  assert.equal(tool(d, s, 'report_not_carried', { term: 'dragon fruit', retailer_said: s.lastUser }).recorded, true);
});

test('ending a call cancels in-flight and queued turns, and a new call starts fresh', async (t) => {
  const d = fresh(t); let release, started;
  const ready = new Promise((resolve) => { started = resolve; });
  const a = new Agent(d, { generate: async () => { started(); return new Promise((resolve) => { release = resolve; }); } });
  const first = a.turn(1, 'hello'); await ready;
  const queued = a.turn(1, 'sari');
  a.endCall(1); release({ role: 'model', parts: [{ text: 'வணக்கம்' }] });
  const results = await Promise.allSettled([first, queued]);
  assert.ok(results.every((result) => result.status === 'rejected'));
  assert.equal(a.sessions.has(1), false); assert.equal(d.orders().length, 0);
  a.llm = { generate: async () => ({ role: 'model', parts: [{ text: 'புதிய அழைப்பு' }] }) };
  assert.equal((await a.turn(1, 'hello again')).reply, 'புதிய அழைப்பு');
});

test('Tamil packer fallback preserves spoken quantities and flags uncertain amounts', async (t) => {
  const d = fresh(t); const { s } = draft(d); const id = confirm(d, s).order_id;
  assert.equal((await d.addToOrder(id, 'இன்னும் ரெண்டு கிலோ உப்பு சேர்த்துக்கோங்க')).ok, true);
  assert.equal(d.product(18).stock, 148);
  assert.equal(d.owner().order_value, 274);
  assert.equal((await d.addToOrder(id, '௨ உப்பு')).ok, true);
  assert.equal(d.product(18).stock, 146);
  assert.equal((await d.addToOrder(id, 'இரண்டரை கிலோ உப்பு')).ok, false);
  assert.equal((await d.addToOrder(id, '-2 salt')).ok, false);
  assert.equal(d.product(18).stock, 146);
});

test('provider rate limiting keeps the draft intact and a later retry reserves once', async (t) => {
  const d = fresh(t); let round = 0;
  const responses = [
    { functionCall: { name: 'propose_order', args: { lines: [{ product_id: 9, qty: 2 }] } } },
    { text: 'மொத்தம் 92 ரூபாய். உறுதி செய்யலாமா?' },
    null,
    { functionCall: { name: 'confirm_order', args: { retailer_said: 'சரி' } } },
    { text: 'பதிவு செய்தாச்சு.' },
  ];
  const app = createApp(d.db, { generate: async () => {
    const response = responses[round++];
    if (!response) { const error = new Error('Request limit reached'); error.status = 429; error.retryAfter = '60'; throw error; }
    return { role: 'model', parts: [response] };
  } }, () => true);
  await new Promise((resolve, reject) => { app.once('error', reject); app.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise((resolve) => app.close(resolve)));
  const turn = (text) => fetch(`http://127.0.0.1:${app.address().port}/api/agent/turn`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ retailer_id: 1, text }) });
  assert.equal((await turn('2 sakkarai')).status, 200);
  const limited = await turn('சரி'); assert.equal(limited.status, 429); assert.equal(limited.headers.get('retry-after'), '60');
  assert.equal(d.orders().length, 0); assert.equal(d.product(9).stock, 200);
  assert.equal((await turn('சரி')).status, 200); assert.equal(d.orders().length, 1); assert.equal(d.product(9).stock, 198);
});

test('hanging up while mic permission is pending releases the late stream', async () => {
  let grant, reachedMic, stopped = 0, closed = 0, worklets = 0;
  const ready = new Promise((resolve) => { reachedMic = resolve; });
  const sandbox = { window: {},
    AudioContext: class { createGain() { return { gain: { value: 1 }, connect() {} }; } close() { closed++; } },
    AudioWorkletNode: class { constructor() { worklets++; } },
    navigator: { mediaDevices: { getUserMedia: () => { reachedMic(); return new Promise((resolve) => { grant = resolve; }); } } },
    fetch: async () => ({ ok: true, json: async () => ({ session: 'late-mic' }) }),
  };
  vm.runInNewContext(readFileSync(new URL('../public/live.js', import.meta.url), 'utf8'), sandbox);
  const pending = sandbox.window.startLive(1, () => {});
  await ready;
  await sandbox.window.stopLive();
  grant({ getTracks: () => [{ stop() { stopped++; } }] });
  await pending;
  assert.equal(stopped, 1); assert.equal(closed, 1); assert.equal(worklets, 0);
});
