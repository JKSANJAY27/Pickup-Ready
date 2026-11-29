import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from './db.js';
import { Desk } from './desk.js';
import { createApp } from './index.js';

function fresh(t) {
  const db = openDb(':memory:');
  t.after(() => db.close());
  return new Desk(db);
}

test('phone history is per retailer, persists completed calls, and ends idempotently', (t) => {
  const desk = fresh(t);
  assert.equal(desk.startCall(999, 'text'), null);
  assert.equal(desk.startCall(1, 'unknown'), null);
  const call = desk.startCall(1, 'text');
  assert.equal(call.status, 'active');
  assert.equal(desk.calls(2).length, 0);
  const ended = desk.endCall(call.id);
  assert.equal(ended.status, 'completed');
  assert.ok(ended.ended_at);
  assert.ok(ended.duration_seconds >= 0);
  assert.deepEqual(desk.endCall(call.id, 'interrupted'), ended);
  assert.equal(desk.endCall(call.id, 'invalid'), null);
  assert.equal(desk.calls(1).length, 1);
  desk.reset();
  assert.equal(desk.calls(1).length, 0);
});

test('the inbox gets one real bill after packing, with the stored prices and pickup OTP', (t) => {
  const desk = fresh(t);
  const reserved = desk.reserve({ retailerId: 1, items: [{ product: desk.product(9), qty: 2 }], mode: 'fixture' });
  assert.deepEqual(desk.messages(1), []);
  desk.db.prepare('UPDATE products SET price=999 WHERE id=9').run();
  const packed = desk.pack(reserved.order_id);
  const [message] = desk.messages(1);
  assert.equal(message.type, 'bill');
  assert.equal(message.total, 92);
  assert.equal(message.lines[0].price, 46);
  assert.equal(message.pickup_code, packed.pickup_code);
  assert.match(message.pickup_code, /^\d{4}$/);
  assert.ok(desk.orders()[0].billed_at);
  assert.equal(desk.messages(2).length, 0);
  assert.equal(desk.pack(reserved.order_id), null);
  assert.equal(desk.messages(1).length, 1);
});

test('bill messages and phone history survive a database restart', () => {
  const directory = mkdtempSync(join(tmpdir(), 'pickup-phone-'));
  const path = join(directory, 'phone.db');
  try {
    let db = openDb(path), desk = new Desk(db);
    const reserved = desk.reserve({ retailerId: 1, items: [{ product: desk.product(18), qty: 2 }], mode: 'fixture' });
    desk.pack(reserved.order_id);
    desk.endCall(desk.startCall(1, 'live').id);
    const before = desk.messages(1);
    db.close();
    db = openDb(path); desk = new Desk(db);
    assert.deepEqual(desk.messages(1), before);
    assert.equal(desk.calls(1)[0].status, 'completed');
    db.close();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('older billed orders migrate into the inbox without losing their pickup code', () => {
  const directory = mkdtempSync(join(tmpdir(), 'pickup-legacy-'));
  const path = join(directory, 'legacy.db');
  try {
    const legacy = new DatabaseSync(path);
    legacy.exec("CREATE TABLE orders (id INTEGER PRIMARY KEY AUTOINCREMENT, retailer_id INTEGER, status TEXT, pickup_code TEXT, total REAL, created_at TEXT)");
    legacy.prepare('INSERT INTO orders VALUES (1,1,?,?,?,?)').run('billed', '4321', 46, '2026-11-27T10:00:00.000Z');
    legacy.close();
    const db = openDb(path), desk = new Desk(db);
    db.prepare('INSERT INTO order_lines (order_id, product_id, qty, price) VALUES (1,9,1,46)').run();
    assert.equal(desk.messages(1)[0].pickup_code, '4321');
    assert.equal(desk.messages(1)[0].created_at, '2026-11-27T10:00:00.000Z');
    db.close();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('restock notifications appear only in the requesting retailer inbox', (t) => {
  const desk = fresh(t);
  desk.unmet(2, 'ulundhu', 7, 'out_of_stock', 1);
  desk.restock(7, 2);
  assert.equal(desk.messages(1).length, 0);
  assert.equal(desk.messages(2)[0].type, 'restock');
  assert.equal(desk.messages(2).length, 1);
  desk.restock(7, 2);
  assert.equal(desk.messages(2).length, 1);
});

test('HTTP phone history and messages validate retailer context and return the real bill', async (t) => {
  const desk = fresh(t), server = createApp(desk.db, {}, () => false);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, body) => fetch(base + path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await request('/api/messages')).status, 400);
  assert.equal((await request('/api/calls?retailer_id=999')).status, 400);
  const response = await request('/api/calls', { retailer_id: 1, mode: 'text' });
  assert.equal(response.status, 201);
  const call = await response.json();
  assert.equal((await request(`/api/calls/${call.id}/end`, {})).status, 200);
  assert.equal((await (await request('/api/calls?retailer_id=1')).json()).length, 1);
  assert.equal((await (await request('/api/calls?retailer_id=2')).json()).length, 0);
  const reserved = desk.reserve({ retailerId: 1, items: [{ product: desk.product(9), qty: 1 }], mode: 'fixture' });
  assert.equal((await (await request('/api/messages?retailer_id=1')).json()).length, 0);
  const packed = await (await request(`/api/orders/${reserved.order_id}/pack`, {})).json();
  const messages = await (await request('/api/messages?retailer_id=1')).json();
  assert.equal(messages[0].pickup_code, packed.pickup_code);
  assert.equal(messages[0].total, 46);
});
