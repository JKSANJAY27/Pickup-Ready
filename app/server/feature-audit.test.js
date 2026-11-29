import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.js';
import { Desk } from './desk.js';
import { Agent } from './agent.js';
import { newSession, startTurn, runTool, callerSaidGoodbye } from './tools.js';

function setup(t) {
  const db = openDb(':memory:');
  t.after(() => db.close());
  return new Desk(db);
}

test('remembered brands work with Tamil and Tanglish category words on a later call', (t) => {
  const desk = setup(t);
  desk.db.prepare('INSERT INTO brand_memory VALUES (1,?,2)').run('oil');
  for (const term of ['oil', 'ennai', 'எண்ணெய்']) {
    assert.equal(desk.resolve(1, term).product.id, 2, term);
    assert.equal(desk.resolve(1, term).remembered, true, term);
    assert.equal(desk.resolve(2, term).kind, 'ask', term);
  }
});

test('unknown tea brands get real in-stock suggestions without a silent brand substitution', (t) => {
  const desk = setup(t), session = newSession(1);
  startTurn(session, '2 Taj Mahal tea');
  for (const term of ['Taj Mahal tea', 'green label tea', 'tea powder']) {
    assert.equal(desk.resolve(1, term).kind, 'none', term);
    const result = runTool(desk, session, 'lookup_item', { term, qty: 2, category: 'tea' });
    assert.equal(result.status, 'unknown');
    assert.equal(result.suggestions[0].product_id, 11);
    assert.ok(result.suggestions.every((item) => desk.product(item.product_id).stock > 0));
  }
  assert.equal(desk.orders().length, 0);
  assert.equal(desk.memory().vocab.length, 0);
  assert.equal(desk.resolve(1, 'tinted paint').kind, 'none');
});

test('category suggestions accept existing categories and filter unavailable inventory', (t) => {
  const desk = setup(t), session = newSession(1);
  const suggested = runTool(desk, session, 'suggest_items', { term: 'unfamiliar brand', category: 'tea' });
  assert.deepEqual(suggested.suggestions.map((item) => item.product_id), [11]);
  assert.deepEqual(desk.suggest('unknown', 2, 'invented category'), []);
  assert.deepEqual(desk.suggest('dragon fruit'), []);
  desk.db.prepare('UPDATE products SET stock=0 WHERE id=11').run();
  assert.deepEqual(desk.suggest('unknown tea', 2, 'tea'), []);
});

test('an empty model reply is recovered with another model response, with tools disabled', async (t) => {
  const desk = setup(t); const requests = [];
  const agent = new Agent(desk, { generate: async (request) => {
    requests.push(request);
    return { role: 'model', parts: requests.length === 1 ? [] : [{ text: 'மறுபடியும் சொல்லுங்க அண்ணே.' }] };
  } });
  const result = await agent.turn(1, 'hello');
  assert.equal(result.reply, 'மறுபடியும் சொல்லுங்க அண்ணே.');
  assert.deepEqual(requests[1].tools, []);
  assert.ok(requests[1].contents.every((message) => message.parts.length > 0));
  assert.equal(agent.transcripts().filter((turn) => turn.role === 'desk').length, 1);
});

test('empty recovery replies fail without writing or speaking a canned conversation', async (t) => {
  const desk = setup(t);
  const agent = new Agent(desk, { generate: async () => ({ role: 'model', parts: [] }) });
  await assert.rejects(agent.turn(1, 'hello'), /no spoken reply/);
  assert.equal(agent.transcripts().filter((turn) => turn.role === 'desk').length, 0);
});

test('a provider failure after confirmation preserves and exposes the committed order', async (t) => {
  const desk = setup(t); let index = 0;
  const steps = [
    { functionCall: { name: 'propose_order', args: { lines: [{ product_id: 9, qty: 2 }] } } },
    { text: 'மொத்தம் 92 ரூபாய், உறுதி செய்யலாமா?' },
    { functionCall: { name: 'confirm_order', args: { retailer_said: 'சரி' } } },
  ];
  const agent = new Agent(desk, { generate: async () => {
    if (index === steps.length) throw new Error('Provider unavailable');
    return { role: 'model', parts: [steps[index++]] };
  } });
  await agent.turn(1, '2 sakkarai');
  await assert.rejects(agent.turn(1, 'சரி'), (error) => error.order_id === 1);
  assert.equal(desk.orders().length, 1);
  assert.equal(desk.product(9).stock, 198);
});

test('generic category words cannot count as a named brand preference', (t) => {
  const desk = setup(t), session = newSession(1);
  startTurn(session, '2 tea');
  assert.ok(runTool(desk, session, 'remember_brand', { category: 'tea', product_id: 11 }).error);
  assert.equal(desk.memory().brands.length, 0);
  assert.equal(desk.resolve(1, 'arisi').kind, 'ask');
  startTurn(session, 'Tata Tea Gold please');
  assert.equal(runTool(desk, session, 'remember_brand', { category: 'tea', product_id: 11 }).saved, true);
});

test('reading the last order never reports a newly committed reservation', async (t) => {
  const desk = setup(t); let index = 0;
  desk.reserve({ retailerId: 1, items: [{ product: desk.product(9), qty: 1 }], mode: 'fixture' });
  const agent = new Agent(desk, { generate: async () => ({ role: 'model', parts: index++ === 0 ? [{ functionCall: { name: 'get_last_order', args: {} } }] : [{ text: 'கடந்த ஆர்டரைப் பார்த்தேன்.' }] }) });
  const result = await agent.turn(1, 'last order');
  assert.equal(result.order_id, null);
  assert.equal(desk.orders().length, 1);
});

test('Tamil flour descriptions resolve to the real catalogue product', (t) => {
  const desk = setup(t);
  assert.equal(desk.resolve(1, 'கோதுமை மாவு அஞ்சு கிலோ').product.id, 19);
  assert.equal(desk.resolve(1, 'தேனி மாவு').kind, 'none');
});

test('read-back requests and explicit hesitation cannot reserve even if the model calls confirm', (t) => {
  const desk = setup(t), session = newSession(1);
  startTurn(session, '2 sakkarai');
  runTool(desk, session, 'propose_order', { lines: [{ product_id: 9, qty: 2 }] });
  for (const text of ['அவ்வளவுதான் அண்ணே. வேற எதுவும் வேண்டாம். மொத்த ஆர்டரையும் விலையையும் படிச்சு சொல்லுங்க.', 'சரி, இன்னும் உறுதி பண்ணாதீங்க.', 'Tell me the total please', 'do not confirm yet']) {
    startTurn(session, text);
    assert.ok(runTool(desk, session, 'confirm_order', { retailer_said: text }).error);
    assert.equal(desk.orders().length, 0);
  }
  startTurn(session, 'சரி பதிவு பண்ணுங்க');
  assert.equal(runTool(desk, session, 'confirm_order', { retailer_said: session.lastUser }).status, 'reserved');
});

test('alternative lookup corrects the same call shortage quantity without duplicate logging', (t) => {
  const desk = setup(t), session = newSession(1);
  startTurn(session, 'ulundhu rendu kilo');
  runTool(desk, session, 'lookup_item', { term: 'ulundhu' });
  runTool(desk, session, 'find_alternative', { product_id: 7, qty: 2 });
  const rows = desk.db.prepare('SELECT * FROM unmet_demand').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].qty, 2);
});

test('typed caller goodbye closes an unconfirmed call without canned speech or model hangup', async (t) => {
  const desk = setup(t);
  const agent = new Agent(desk, { generate: async () => ({ role: 'model', parts: [{ text: 'நன்றி அண்ணே!' }] }) });
  const session = agent.session(1);
  startTurn(session, '2 sakkarai');
  runTool(desk, session, 'propose_order', { lines: [{ product_id: 9, qty: 2 }] });
  const result = await agent.turn(1, 'இப்போ ஆர்டர் வேண்டாம். நன்றி பை.');
  assert.equal(result.reply, 'நன்றி அண்ணே!');
  assert.equal(result.ended, true);
  assert.equal(result.pending, null);
  assert.equal(desk.orders().length, 0);
});

test('goodbye cleanup only uses an explicit caller sign-off, not a mention or a request to stay', () => {
  for (const text of ['நன்றி பை.', 'nandri pai', 'bye', 'பை அண்ணே']) assert.equal(callerSaidGoodbye(text), true, text);
  for (const text of ['நன்றி அண்ணே', 'what does bye mean?', 'do not say bye', "don't hang up, bye"]) assert.equal(callerSaidGoodbye(text), false, text);
});

test('generic brand choices expose stocked catalogue items only', (t) => {
  const desk = setup(t), session = newSession(1);
  startTurn(session, 'what tea is available?');
  const result = runTool(desk, session, 'lookup_item', { term: 'tea', qty: 1 });
  assert.equal(result.status, 'ambiguous');
  assert.deepEqual(result.options.map((product) => product.product_id), [11]);
  assert.equal(result.unavailable_count, 1);
  desk.db.prepare('UPDATE products SET stock=0 WHERE id=11').run();
  assert.deepEqual(runTool(desk, session, 'lookup_item', { term: 'tea', qty: 1 }).options, []);
});

test('out-of-stock matches include an actual stocked alternative, never the original item', (t) => {
  const desk = setup(t), session = newSession(1);
  const result = runTool(desk, session, 'lookup_item', { term: 'ulundhu', qty: 2 });
  assert.equal(result.in_stock, false);
  assert.equal(result.alternative.product_id, 6);
  assert.ok(result.alternative.stock >= 2);
  desk.db.prepare('UPDATE products SET stock=0 WHERE category=?').run('dal');
  assert.equal(runTool(desk, session, 'lookup_item', { term: 'ulundhu', qty: 2 }).alternative, null);
});

test('caller goodbye never approves a pending customer order',t=>{
 const desk=setup(t),session=newSession(1);startTurn(session,'2 sugar');
 runTool(desk,session,'propose_order',{lines:[{product_id:9,qty:2}]});
 startTurn(session,'நன்றி பே');assert.ok(runTool(desk,session,'confirm_order',{retailer_said:session.lastUser}).error);
 assert.equal(desk.orders().length,0);
});

test('callback adds forgotten items to the same open order only after fresh confirmation',t=>{
 const d=setup(t);const first=d.reserve({retailerId:1,items:[{product:d.product(9),qty:2}],mode:'agent'});const s=newSession(1);startTurn(s,'I forgot two salt packs');
 assert.equal(runTool(d,s,'get_open_order').order_id,first.order_id);
 const draft=runTool(d,s,'propose_addition',{order_id:first.order_id,lines:[{product_id:18,qty:2}]});assert.equal(draft.total,136);assert.equal(d.orders().length,1);assert.equal(d.product(18).stock,150);
 assert.ok(runTool(d,s,'confirm_order',{retailer_said:s.lastUser}).error);startTurn(s,'yes add those');const confirmed=runTool(d,s,'confirm_order',{retailer_said:s.lastUser});assert.equal(confirmed.amended,true);assert.equal(confirmed.order_id,first.order_id);assert.equal(confirmed.total,136);assert.equal(d.orders().length,1);assert.equal(d.product(18).stock,148);
});
test('callback cannot change another retailer order or a packed order',t=>{
 const d=setup(t),r=d.reserve({retailerId:1,items:[{product:d.product(9),qty:1}],mode:'agent'}),s=newSession(2);startTurn(s,'add salt');assert.equal(runTool(d,s,'get_open_order').found,false);assert.ok(runTool(d,s,'propose_addition',{order_id:r.order_id,lines:[{product_id:18,qty:1}]}).error);
 d.pack(r.order_id);const owner=newSession(1);startTurn(owner,'add salt');assert.equal(runTool(d,owner,'get_open_order').found,false);assert.ok(runTool(d,owner,'propose_addition',{order_id:r.order_id,lines:[{product_id:18,qty:1}]}).error);
});
test('callback rechecks order, stock and price at final confirmation and writes atomically',t=>{
 const d=setup(t),r=d.reserve({retailerId:1,items:[{product:d.product(9),qty:1}],mode:'agent'}),s=newSession(1);startTurn(s,'add salt');runTool(d,s,'propose_addition',{order_id:r.order_id,lines:[{product_id:18,qty:2}]});d.db.prepare('UPDATE products SET price=30 WHERE id=18').run();startTurn(s,'yes');assert.ok(runTool(d,s,'confirm_order',{retailer_said:s.lastUser}).error);assert.equal(d.product(18).stock,150);assert.equal(d.orders()[0].total,46);
 startTurn(s,'add salt');runTool(d,s,'propose_addition',{order_id:r.order_id,lines:[{product_id:18,qty:2}]});d.pack(r.order_id);startTurn(s,'yes');assert.ok(runTool(d,s,'confirm_order',{retailer_said:s.lastUser}).error);assert.equal(d.product(18).stock,150);
});
test('tea suggestions return three actual in-stock brands when the shop carries three',t=>{
 const d=setup(t);d.db.prepare('UPDATE products SET stock=10 WHERE id=12').run();d.db.prepare('INSERT INTO products(name,category,aliases,pack,unit,price,stock) VALUES (?,?,?,?,?,?,?)').run('3 Roses Tea 1kg','tea','["3 roses"]',1,'kg',500,10);const s=newSession(1);startTurn(s,'Lipton tea');const r=runTool(d,s,'suggest_items',{term:'Lipton tea',category:'tea'});assert.equal(r.suggestions.length,3);assert.equal(new Set(r.suggestions.map(p=>p.product_id)).size,3);assert.ok(r.suggestions.every(p=>p.stock>0));
});
