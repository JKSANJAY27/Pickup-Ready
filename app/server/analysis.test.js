import test from 'node:test';
import assert from 'node:assert/strict';
import {openDb} from './db.js';
import {Desk} from './desk.js';
import {DemandAnalysisAgent,observeStock,analysisTamil} from './analysis.js';
import {saveDailySummary,istClock,ownerMessages} from './daily-summary.js';
import {OwnerVoiceAgent} from './owner-voice.js';
import {newSession} from './tools.js';
import {createApp} from './index.js';
const at=new Date('2026-11-29T12:00:00Z');
function setup(t){const db=openDb(':memory:');t.after(()=>db.close());const desk=new Desk(db);return {db,desk,agent:new DemandAnalysisAgent(desk)};}
function sale(db,date,qty=7,retailer=1,id=9){const result=db.prepare("INSERT INTO orders(retailer_id,status,total,created_at) VALUES (?,'reserved',?,?)").run(retailer,qty*46,date);db.prepare('INSERT INTO order_lines(order_id,product_id,qty,price) VALUES (?,?,?,46)').run(result.lastInsertRowid,id,qty);}
function request(db,date,qty=4,retailer=1,term='Ginger biscuits',id=null,kind='not_carried'){db.prepare('INSERT INTO unmet_demand(retailer_id,term,product_id,kind,qty,created_at) VALUES (?,?,?,?,?,?)').run(retailer,term,id,kind,qty,date);}
function week(db){for(let d=23;d<=29;d++)sale(db,`2026-11-${d}T08:00:00.000Z`,7,d%2+1);}

test('repeated low positive stock: evidence, 7-day buffer and purchase quantity',t=>{
 const {db,agent}=setup(t);week(db);db.prepare('UPDATE products SET stock=3 WHERE id=9').run();
 observeStock(db,[9],new Date('2026-11-27T12:00:00Z'));observeStock(db,[9],new Date('2026-11-28T12:00:00Z'));
 const before=db.prepare('SELECT stock FROM products WHERE id=9').get().stock,r=agent.run({asOf:at}).recommendations.find(r=>r.product_id===9);
 assert.equal(r.kind,'repeated_low_stock');assert.equal(r.evidence.demand_packs,49);assert.equal(r.evidence.low_stock_days,3);assert.equal(r.buy_packs,56);assert.equal(r.target_packs,59);assert.equal(r.confidence,'medium');assert.equal(db.prepare('SELECT stock FROM products WHERE id=9').get().stock,before);
});
test('many observations on one day never manufacture a repeated-low-stock pattern',t=>{
 const {db,agent}=setup(t);week(db);db.prepare('UPDATE products SET stock=3 WHERE id=9').run();for(let i=0;i<5;i++)observeStock(db,[9],at);
 const r=agent.run({asOf:at}).recommendations.find(r=>r.product_id===9);assert.equal(r.kind,'low_stock');assert.equal(r.evidence.low_stock_days,1);
});
test('shortages on two days still flag repetition while stock remains positive',t=>{
 const {db,agent}=setup(t);db.prepare('UPDATE products SET stock=1 WHERE id=9').run();
 for(const day of [27,28])request(db,`2026-11-${day}T09:00:00.000Z`,10,1,'Sugar',9,'out_of_stock');
 const r=agent.run({asOf:at}).recommendations.find(r=>r.product_id===9);assert.equal(r.kind,'repeated_low_stock');assert.equal(r.evidence.shortage_days,2);assert.equal(r.buy_packs,23);
});
test('restocking sufficiently suppresses stale alerts even with low-stock history',t=>{
 const {db,desk,agent}=setup(t);week(db);db.prepare('UPDATE products SET stock=2 WHERE id=9').run();observeStock(db,[9],new Date('2026-11-28T12:00:00Z'));desk.restock(9,100);
 assert.ok(!agent.run({asOf:new Date()}).recommendations.some(r=>r.product_id===9));
});
test('new product demand groups case variants, counts distinct customers and deduplicates repeats',t=>{
 const {db,agent}=setup(t);request(db,'2026-11-28T08:00:00.000Z',4,1);request(db,'2026-11-28T09:00:00.000Z',2,1,'GINGER BISCUITS');request(db,'2026-11-29T08:00:00.000Z',6,2,'ginger biscuits');
 const r=agent.run({asOf:at}).recommendations.find(r=>r.kind==='new_product');assert.equal(r.evidence.requested_units,10);assert.equal(r.evidence.retailers,2);assert.equal(r.trial_units,12);assert.equal(r.buy_packs,null);assert.match(r.caution,/pack size/);
});
test('one customer request stays on watchlist; never fabricates a bulk purchase',t=>{
 const {db,agent}=setup(t);request(db,'2026-11-29T08:00:00.000Z',20);const report=agent.run({asOf:at});assert.equal(report.recommendations.length,0);assert.equal(report.watchlist[0].trial_units,null);assert.equal(report.watchlist[0].confidence,'low');
});
test('a repeated new request on three different days qualifies as low-confidence trial',t=>{
 const {db,agent}=setup(t);for(const d of [25,27,29])request(db,`2026-11-${d}T08:00:00.000Z`,2);const r=agent.run({asOf:at}).recommendations[0];assert.equal(r.evidence.active_days,3);assert.equal(r.trial_units,8);assert.equal(r.confidence,'low');
});
test('existing catalogue words never become new-product recommendations',t=>{
 const {db,agent}=setup(t);for(const r of [1,2])request(db,'2026-11-29T08:00:00.000Z',2,r,'சர்க்கரை');assert.ok(!agent.run({asOf:at}).recommendations.some(r=>r.kind==='new_product'));
});
test('committed and missed requests from same customer/day do not double count demand',t=>{
 const {db,agent}=setup(t);sale(db,'2026-11-29T08:00:00.000Z',10);request(db,'2026-11-29T09:00:00.000Z',3,1,'Sugar',9,'out_of_stock');db.prepare('UPDATE products SET stock=0 WHERE id=9').run();const r=agent.run({asOf:at}).recommendations[0];assert.equal(r.evidence.demand_packs,10);assert.equal(r.buy_packs,12);
});
test('old, future and declined-substitute requests are excluded',t=>{
 const {db,agent}=setup(t);for(const r of [1,2]){request(db,'2026-11-20T08:00:00.000Z',100,r);request(db,'2026-11-30T08:00:00.000Z',100,r);request(db,'2026-11-29T08:00:00.000Z',100,r,'Ginger biscuits',null,'declined_substitute');}assert.equal(agent.run({asOf:at}).recommendations.length,0);
});
test('historical reports never use today’s stock when no old observation exists',t=>{
 const {db,agent}=setup(t);week(db);const report=agent.run({asOf:at,observe:false}),r=report.watchlist.find(r=>r.product_id===9);assert.equal(r.kind,'stock_unknown');assert.equal(r.available_packs,null);assert.equal(r.buy_packs,null);
});
test('low-demand item with enough days of cover is not flagged just because count is small',t=>{
 const {db,agent}=setup(t);sale(db,'2026-11-29T08:00:00.000Z',1);db.prepare('UPDATE products SET stock=1 WHERE id=9').run();assert.equal(agent.run({asOf:at}).recommendations.length,0);
});
test('newly registered shop awaiting inventory has no seeded-stock recommendations',t=>{
 const {db,agent}=setup(t);db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES(1,?,?,?,0)').run('New shop','9000000000',at.toISOString());week(db);const report=agent.run({asOf:at});assert.equal(report.inventory_ready,false);assert.equal(report.recommendations.length,0);
});
test('daily WhatsApp snapshots include Tamil recommendations and remain frozen',t=>{
 const {db,desk}=setup(t);const now=new Date().toISOString();sale(db,now,10);db.prepare('UPDATE products SET stock=0 WHERE id=9').run();
 const day=istClock().day,saved=saveDailySummary(desk,day);assert.equal(saved.analysis.recommendations[0].buy_packs,12);assert.match(saved.text,/12 பாக்கெட் வாங்க/);assert.match(saved.text,/20%/);
 desk.restock(9,50);assert.deepEqual(saveDailySummary(desk,day),saved);assert.equal(ownerMessages(desk)[0].analysis.recommendations[0].buy_packs,12);
});
test('stock observations persist after reservations and reset clears history',t=>{
 const {desk,db}=setup(t);assert.ok(desk.reserve({retailerId:1,items:[{product:desk.product(9),qty:2}],mode:'agent'}).order_id);assert.equal(db.prepare('SELECT available FROM inventory_daily WHERE product_id=9').get().available,198);desk.reset();assert.equal(db.prepare('SELECT COUNT(*) n FROM inventory_daily').get().n,0);
});
test('owner AI tool exposes the same analysis evidence without changing stock',t=>{
 const {desk,db}=setup(t);sale(db,new Date().toISOString(),10);db.prepare('UPDATE products SET stock=0 WHERE id=9').run();const agent=new OwnerVoiceAgent(desk);const r=agent.runTool(desk,newSession(0),'get_demand_insights',{});assert.equal(r.recommendations[0].buy_packs,12);assert.match(analysisTamil(r),/12 பாக்கெட்/);assert.equal(desk.product(9).stock,0);
});
test('HTTP analysis endpoint serves computed recommendations and legacy owner APIs still work',async t=>{
 const {desk,db}=setup(t);sale(db,new Date().toISOString(),10);db.prepare('UPDATE products SET stock=0 WHERE id=9').run();const server=createApp(db,undefined,()=>false);await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));const base=`http://127.0.0.1:${server.address().port}`;
 const r=await fetch(base+'/api/owner/analysis');assert.equal(r.status,200);assert.equal((await r.json()).recommendations[0].buy_packs,12);assert.equal((await fetch(base+'/api/owner')).status,200);
});


test('a product already stocked under a sale-pack name is a catalogue check, never a new-product purchase',t=>{
 const {db,agent}=setup(t);db.prepare('INSERT INTO products(name,category,aliases,pack,unit,price,stock) VALUES (?,?,?,?,?,?,?)').run('Ginger biscuits 250g','snack','[]',0.25,'kg',40,20);
 for(const retailer of [1,2])request(db,'2026-11-29T08:00:00.000Z',4,retailer,'Ginger biscuits');
 const report=agent.run({asOf:at});assert.equal(report.recommendations.length,0);assert.equal(report.watchlist[0].kind,'catalogue_check');assert.equal(report.watchlist[0].trial_units,null);
});
