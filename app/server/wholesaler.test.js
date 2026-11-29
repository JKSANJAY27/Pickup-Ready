import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from './db.js';
import { Desk } from './desk.js';
import { createApp } from './index.js';
const setup = (t) => { const db = openDb(':memory:'); t.after(() => db.close()); return new Desk(db); };

test('wholesaler naming updates global aliases and keeps existing bills unchanged', (t) => {
  const desk = setup(t), product = desk.product(9);
  const order = desk.reserve({ retailerId: 1, items: [{ product, qty: 2 }], mode: 'test' });
  const before = desk.pack(order.order_id);
  desk.updateProductNames(9, { name: 'Shop Sugar 1kg', aliases: ['sakkarai', 'மதுர சீனி'] });
  assert.equal(desk.resolve(2, 'மதுர சீனி').product.name, 'Shop Sugar 1kg');
  assert.equal(desk.orders()[0].lines[0].name, 'Sugar 1kg');
  assert.equal(desk.messages(1)[0].lines[0].name, 'Sugar 1kg');
  assert.equal(desk.messages(1)[0].total, before.total);
  const edit = JSON.parse(desk.db.prepare('SELECT details FROM name_edits').get().details);
  assert.equal(edit.before.name, 'Sugar 1kg');
  assert.ok(edit.before.aliases.includes('seeni'));
});

test('retailer name corrections replace the wrong meaning without leaking to another shop', (t) => {
  const desk = setup(t);
  desk.correctRetailerWord(1, 'வெள்ளைப் பொடி', 18);
  desk.correctRetailerWord(1, 'வெள்ளைப் பொடி', 9);
  assert.equal(desk.resolve(1, 'வெள்ளைப் பொடி').product.id, 9);
  assert.equal(desk.resolve(2, 'வெள்ளைப் பொடி').kind, 'none');
  const last = desk.db.prepare('SELECT details FROM name_edits ORDER BY id DESC').get();
  assert.equal(JSON.parse(last.details).previous_product_id, 18);
});

test('invalid name edits never change the catalogue or audit history', (t) => {
  const desk = setup(t), before = desk.product(9);
  for (const input of [{ name: '', aliases: [] }, { name: '!!!', aliases: [] }, { name: 'Sugar', aliases: ['!!!'] }, { name: 'Sugar', aliases: 'text' }, null]) assert.throws(() => desk.updateProductNames(9, input));
  for (const args of [[999,'x',9],[1,'',9],[1,'x',999]]) assert.throws(() => desk.correctRetailerWord(...args));
  assert.deepEqual(desk.product(9), before);
  assert.equal(desk.db.prepare('SELECT COUNT(*) n FROM name_edits').get().n, 0);
});

test('wholesaler name APIs validate writes and serve correction history', async (t) => {
  const desk = setup(t), app = createApp(desk.db);
  await new Promise((resolve) => app.listen(0,'127.0.0.1',resolve));
  t.after(() => new Promise((resolve) => app.close(resolve)));
  const request = async (path, body) => fetch(`http://127.0.0.1:${app.address().port}${path}`, body === undefined ? {} : { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body) });
  assert.equal((await request('/api/products/9/names',{name:'Sugar 1kg',aliases:['மதுர சீனி']})).status,200);
  assert.equal((await request('/api/memory/correct',{retailer_id:1,term:'வெள்ளைப் பொடி',product_id:9})).status,200);
  assert.equal((await request('/api/products/999/names',{})).status,400);
  assert.equal((await request('/api/memory/correct',{retailer_id:1,term:'',product_id:9})).status,400);
  assert.equal((await (await request('/api/name-edits')).json()).length,2);
});

test('wholesaler names, retailer correction and historical bill names survive restart', () => {
  const dir = mkdtempSync(join(tmpdir(),'pickup-names-')), path = join(dir,'shop.db');
  let db;
  try {
    db = openDb(path); let desk = new Desk(db);
    const order = desk.reserve({retailerId:1,items:[{product:desk.product(9),qty:1}],mode:'test'});
    desk.pack(order.order_id);
    desk.updateProductNames(9,{name:'Shop Sugar 1kg',aliases:['சீனிப்பொதி']});
    desk.correctRetailerWord(1,'வெள்ளைப் பொடி',9); db.close();
    db = openDb(path); desk = new Desk(db);
    assert.equal(desk.resolve(2,'சீனிப்பொதி').product.id,9);
    assert.equal(desk.resolve(1,'வெள்ளைப் பொடி').product.id,9);
    assert.equal(desk.messages(1)[0].lines[0].name,'Sugar 1kg');
    assert.equal(desk.db.prepare('SELECT COUNT(*) n FROM name_edits').get().n,2);
  } finally { db?.close(); rmSync(dir,{recursive:true,force:true}); }
});
