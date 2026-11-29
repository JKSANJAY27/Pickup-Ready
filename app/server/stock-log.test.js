import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openDb} from './db.js';
import {Desk} from './desk.js';
import {newSession,startTurn,runTool} from './tools.js';
import {createApp} from './index.js';
import {uploadStockLog,getStockLog,commitStockLog,listStockLogs,refreshStockLog,imageInput} from './stock-log.js';
const image={filename:'stock.png',mime:'image/png',data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU1sAAAAASUVORK5CYII='};
const extracted={notes:'One unclear count',rows:[{source_text:'Sugar 1kg 12 packs Rs46.50',name:'Sugar 1kg',category:'sugar',pack_size:1,pack_unit:'kg',price:46.5,available_packs:12,uncertain:false},{source_text:'Ragi Flour 500g 8 packs Rs35',name:'Ragi Flour 500g',category:'flour',pack_size:500,pack_unit:'g',price:35,available_packs:8,uncertain:false},{source_text:'Gold Winner 1L qty ? Rs140',name:'Gold Winner Sunflower Oil 1L',category:'oil',pack_size:1,pack_unit:'L',price:140,available_packs:null,uncertain:true,notes:'Count unclear'}]};
function setup(t){const db=openDb(':memory:');t.after(()=>db.close());db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES (1,?,?,?,0)').run('Test Wholesale','9000000000','revision-1');return new Desk(db);}
const payload=review=>({confirmed:true,initialize:true,rows:review.extracted.rows.map(row=>({...row,index:row.index,stock:row.stock??4,reviewed:true,learn_alias:false}))});
const upload=desk=>uploadStockLog(desk,image,async()=>structuredClone(extracted));

test('stock photo requires registration and validates bytes and file type',async t=>{
 const db=openDb(':memory:');t.after(()=>db.close());const desk=new Desk(db);let called=false;
 await assert.rejects(uploadStockLog(desk,image,async()=>{called=true;}),/register your shop/);assert.equal(called,false);
 assert.throws(()=>imageInput({...image,mime:'image/svg+xml'}));assert.throws(()=>imageInput({...image,data:Buffer.from('not an image').toString('base64')}));
 assert.equal(imageInput(image).mime,'image/png');
});

test('photo extraction preserves missing fields and creates a review without touching stock',async t=>{
 const desk=setup(t),before=desk.product(9).stock;const review=await upload(desk);
 assert.equal(review.status,'review');assert.equal(review.first_stock_log,true);assert.equal(desk.product(9).stock,before);assert.equal(desk.inventoryReady(),false);
 assert.equal(review.extracted.rows[0].product_id,9);assert.equal(review.extracted.rows[1].pack,.5);assert.equal(review.extracted.rows[1].unit,'kg');assert.equal(review.extracted.rows[2].stock,null);assert.equal(review.extracted.rows[2].uncertain,true);
 const s=newSession(1);startTurn(s,'2 sugar');assert.equal(runTool(desk,s,'propose_order',{lines:[{product_id:9,qty:2}]}).inventory_ready,false);
});

test('review confirmation initializes actual shop stock, creates new items and enables customer ordering',async t=>{
 const desk=setup(t),review=await upload(desk),result=commitStockLog(desk,review.id,payload(review));
 assert.equal(result.items.length,3);assert.equal(desk.product(9).stock,12);assert.equal(desk.product(9).price,46.5);assert.equal(desk.product(2).stock,4);assert.equal(desk.product(11).stock,0);
 const ragi=desk.resolve(1,'Ragi Flour 500g').product;assert.equal(ragi.stock,8);assert.equal(ragi.unit,'kg');assert.equal(ragi.pack,.5);assert.equal(desk.inventoryReady(),true);
 const s=newSession(1);startTurn(s,'2 sugar');assert.equal(runTool(desk,s,'propose_order',{lines:[{product_id:9,qty:2}]}).total,93);
 startTurn(s,'சரி பதிவு பண்ணுங்க');assert.equal(runTool(desk,s,'confirm_order',{retailer_said:s.lastUser}).status,'reserved');assert.equal(desk.product(9).stock,10);
});

test('unclear rows, absent quantities and invalid values cannot be silently saved',async t=>{
 const desk=setup(t),review=await upload(desk);
 for(const change of [p=>p.confirmed=false,p=>p.rows[2].reviewed=false,p=>p.rows[2].stock=null,p=>p.rows[0].stock=-1,p=>p.rows[0].stock=1.5,p=>p.rows[0].price=null,p=>p.rows[1].pack=0,p=>p.rows.pop()]){const p=payload(review);change(p);assert.throws(()=>commitStockLog(desk,review.id,p));assert.equal(desk.product(9).stock,200);assert.equal(desk.inventoryReady(),false);}
});

test('same photo and repeated confirmation are idempotent, including after a customer reservation',async t=>{
 const desk=setup(t);let count=0;const read=async()=>{count++;return extracted;};const a=await uploadStockLog(desk,image,read),b=await uploadStockLog(desk,image,read);assert.equal(a.id,b.id);assert.equal(count,1);
 commitStockLog(desk,a.id,payload(a));desk.reserve({retailerId:1,items:[{product:desk.product(9),qty:2}],mode:'fixture'});
 assert.equal(commitStockLog(desk,a.id,payload(a)).already_saved,true);assert.equal(desk.product(9).stock,10);assert.equal(desk.products().length,26);assert.equal(listStockLogs(desk).length,1);
});

test('stock changes during review are rejected, then can be explicitly refreshed',async t=>{
 const desk=setup(t),review=await upload(desk);desk.db.prepare('UPDATE products SET stock=199 WHERE id=9').run();
 assert.throws(()=>commitStockLog(desk,review.id,payload(review)),/changed while reviewing/);assert.equal(desk.product(9).stock,199);
 const fresh=refreshStockLog(desk,review.id);commitStockLog(desk,review.id,payload(fresh));assert.equal(desk.product(9).stock,12);
});

test('batch stock updates, new products and receipt all roll back on an injected database failure',async t=>{
 const desk=setup(t),review=await upload(desk);desk.db.exec("CREATE TRIGGER fail_new BEFORE INSERT ON products WHEN NEW.name='Ragi Flour 500g' BEGIN SELECT RAISE(ABORT,'write failed'); END");
 assert.throws(()=>commitStockLog(desk,review.id,payload(review)),/write failed/);assert.equal(desk.product(9).stock,200);assert.equal(desk.product(9).price,46);assert.equal(desk.products().length,25);assert.equal(getStockLog(desk,review.id).status,'review');assert.equal(desk.inventoryReady(),false);
});

test('saving a photo does not rewrite an earlier bill and does not teach source words without permission',async t=>{
 const desk=setup(t);const order=desk.reserve({retailerId:1,items:[{product:desk.product(9),qty:2}],mode:'fixture'});desk.pack(order.order_id);
 const review=await upload(desk),p=payload(review);p.initialize=false;commitStockLog(desk,review.id,p);
 assert.equal(desk.messages(1)[0].total,92);assert.equal(desk.messages(1)[0].lines[0].price,46);
 assert.equal(desk.memory().vocab.length,0);
});

test('a failed image read can retry the same photo without duplicating imports',async t=>{
 const desk=setup(t);await assert.rejects(uploadStockLog(desk,image,async()=>{throw new Error('vision offline');}),/vision offline/);assert.equal(listStockLogs(desk)[0].status,'failed');const review=await upload(desk);assert.equal(review.id,1);assert.equal(review.status,'review');
});

test('pending image reads cannot write after reset or into a newly registered shop',async t=>{
 const desk=setup(t);let release;const promise=uploadStockLog(desk,image,()=>new Promise(resolve=>release=resolve));await new Promise(resolve=>setImmediate(resolve));desk.reset();release(extracted);await assert.rejects(promise,/cancelled or reset/);assert.equal(desk.products().length,25);assert.equal(listStockLogs(desk).length,0);
});

test('initializing from a log cannot zero stock while a reserved order is open',async t=>{
 const desk=setup(t),review=await upload(desk);desk.reserve({retailerId:1,items:[{product:desk.product(18),qty:1}],mode:'fixture'});
 assert.throws(()=>commitStockLog(desk,review.id,payload(review)),/Finish open orders/);assert.equal(desk.product(18).stock,149);
 const refreshed=refreshStockLog(desk,review.id),p=payload(refreshed);p.initialize=false;commitStockLog(desk,review.id,p);assert.equal(desk.product(18).stock,149);
});

test('stock-log photo, reviewed inventory and receipt survive database restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'pickup-stock-photo-')),path=join(dir,'shop.db');let db;
 try{db=openDb(path);db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES(1,?,?,?,0)').run('Shop','9000000000','rev');let desk=new Desk(db);const review=await upload(desk);commitStockLog(desk,review.id,payload(review));db.close();db=openDb(path);desk=new Desk(db);assert.equal(getStockLog(desk,review.id).status,'saved');assert.equal(desk.product(9).stock,12);assert.equal(desk.resolve(1,'Ragi Flour 500g').product.stock,8);assert.equal(desk.inventoryReady(),true);}finally{db?.close();rmSync(dir,{recursive:true,force:true});}
});

test('stock-log HTTP upload, photo, review and confirmation use the real endpoints',async t=>{
 const desk=setup(t);let hasKey=false;const server=createApp(desk.db,{},()=>hasKey,undefined,async()=>extracted);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const request=(path,body)=>fetch(`http://127.0.0.1:${server.address().port}${path}`,body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await request('/api/owner/stock-logs',image)).status,503);hasKey=true;const review=await(await request('/api/owner/stock-logs',image)).json();assert.equal(review.status,'review');
 const photo=await request(`/api/owner/stock-logs/${review.id}/photo`);assert.equal(photo.headers.get('content-type'),'image/png');assert.ok((await photo.arrayBuffer()).byteLength>0);
 assert.equal((await request(`/api/owner/stock-logs/${review.id}/confirm`,payload(review))).status,200);
 assert.equal((await(await request('/api/owner/stock-logs')).json())[0].status,'saved');
});

test('pack-size matching selects an existing generic item and defaults new names to an explicit sale pack',async t=>{
 const desk=setup(t);const raw={rows:[{name:'Sugar',source_text:'Sugar 1kg 12 46',category:'sugar',pack_size:1,pack_unit:'kg',price:46,available_packs:12},{name:'Ragi Flour',source_text:'Ragi Flour 500g 8 35',category:'flour',pack_size:500,pack_unit:'g',price:35,available_packs:8}]};
 const review=await uploadStockLog(desk,image,async()=>raw);assert.equal(review.extracted.rows[0].product_id,9);assert.equal(review.extracted.rows[1].name,'Ragi Flour 0.5kg');
 const p=payload(review);p.rows[1].learn_alias=true;commitStockLog(desk,review.id,p);
 assert.equal(desk.resolve(1,'Ragi Flour').product.stock,8);
});

import {dailyFacts,istClock} from './daily-summary.js';
test('daily report counts stock-log photos/items separately from name corrections',async t=>{
 const desk=setup(t),review=await upload(desk);commitStockLog(desk,review.id,payload(review));const facts=dailyFacts(desk,istClock().day);assert.equal(facts.stock_log_photos,1);assert.equal(facts.stock_log_items,3);assert.equal(facts.name_corrections,0);
});

test('one photo cannot overwrite the same catalogue product twice',async t=>{
 const desk=setup(t),review=await upload(desk),p=payload(review);p.rows[1].product_id=9;assert.throws(()=>commitStockLog(desk,review.id,p),/same product appears twice/);assert.equal(desk.product(9).stock,200);assert.equal(desk.inventoryReady(),false);
});

test('shop registration changes invalidate an open photo review until explicitly refreshed',async t=>{
 const desk=setup(t),review=await upload(desk);desk.db.prepare('UPDATE owner_profile SET updated_at=? WHERE id=1').run('revision-2');assert.throws(()=>commitStockLog(desk,review.id,payload(review)),/Shop details changed/);const fresh=refreshStockLog(desk,review.id);assert.equal(commitStockLog(desk,review.id,payload(fresh)).saved,true);
});

test('a written unfamiliar brand is not learned as another catalogue brand without the alias checkbox',async t=>{
 const desk=setup(t),review=await uploadStockLog(desk,image,async()=>({rows:[{name:'Taj Mahal Tea',source_text:'Taj Mahal Tea 1kg 2 packs Rs540',category:'tea',pack_size:1,pack_unit:'kg',price:540,available_packs:2}]}));const p=payload(review);p.rows[0].product_id=11;p.rows[0].learn_alias=false;commitStockLog(desk,review.id,p);assert.equal(desk.resolve(1,'Taj Mahal Tea').kind,'none');assert.equal(desk.product(11).stock,2);
});
