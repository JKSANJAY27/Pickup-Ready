import test from 'node:test';
import assert from 'node:assert/strict';
import {openDb} from './db.js';
import {Desk} from './desk.js';
import {OwnerVoiceAgent} from './owner-voice.js';
import {LiveSession} from './live.js';
import {newSession,startTurn} from './tools.js';
import {dailyFacts,istClock,runDueSummaries,ownerMessages,saveDailySummary} from './daily-summary.js';
const setup=(t,registered=false)=>{const db=openDb(':memory:');t.after(()=>db.close());if(registered)db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES(1,?,?,?,1)').run('Registered Test Shop','9000000000','fixture');const desk=new Desk(db),owner=new OwnerVoiceAgent(desk),s=newSession(0);return{db,desk,owner,s,tool:(name,args)=>owner.runTool(desk,s,name,args)};};

test('owner voice requires separate matching confirmation and scopes private words to one retailer',t=>{
 const {desk,s,tool}=setup(t,true);startTurn(s,'Murugan vellai means sugar');
 assert.equal(tool('prepare_change',{action:'retailer_word',retailer_id:1,term:'வெள்ளைமணி',product_id:9}).prepared,true);
 assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
 startTurn(s,'இன்னும் சேமிக்க வேண்டாம்');assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
 assert.equal(desk.memory().vocab.length,0);
 startTurn(s,'ஆமா சேமிச்சுக்கோங்க');assert.ok(tool('commit_change',{owner_said:'yes'}).error);
 assert.equal(tool('commit_change',{owner_said:s.lastUser}).saved,true);
 assert.equal(desk.resolve(1,'வெள்ளைமணி').product.id,9);assert.equal(desk.resolve(2,'வெள்ளைமணி').kind,'none');
 assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
});

test('owner voice adds aliases and stock only after readback; cancel and invalid changes do nothing',t=>{
 const {desk,s,tool}=setup(t,true);startTurn(s,'save shop word');
 assert.equal(tool('prepare_change',{action:'product_names',product_id:9,add_aliases:['மதுர சீனி']}).prepared,true);
 startTurn(s,'சரி சேமிங்க');assert.equal(tool('commit_change',{owner_said:s.lastUser}).saved,true);
 assert.equal(desk.resolve(2,'மதுர சீனி').product.id,9);
 startTurn(s,'add 2 urad');tool('prepare_change',{action:'restock',product_id:7,qty:2});
 startTurn(s,'yes');assert.equal(tool('commit_change',{owner_said:s.lastUser}).saved,true);assert.equal(desk.product(7).stock,2);
 startTurn(s,'add more');tool('prepare_change',{action:'restock',product_id:7,qty:5});tool('end_call',{});
 assert.equal(desk.product(7).stock,2);
});

test('owner Live uses owner prompt/tools and writes only owner transcripts',async t=>{
 const {desk,owner,db}=setup(t);let ws;const events=[];
 const live=new LiveSession({agent:owner,retailerId:0,key:'test',emit:e=>events.push(e),connect:()=>ws={sent:[],send(x){this.sent.push(JSON.parse(x));},close(){this.onclose?.({});}}});
 ws.onopen();assert.match(ws.sent[0].setup.systemInstruction.parts[0].text,/wholesaler/);
 assert.ok(ws.sent[0].setup.tools[0].functionDeclarations.some(tool=>tool.name==='prepare_change'));
 assert.ok(!ws.sent[0].setup.tools[0].functionDeclarations.some(tool=>tool.name==='confirm_order'));
 await ws.onmessage({data:JSON.stringify({serverContent:{inputTranscription:{text:'உப்பு'}}})});
 await ws.onmessage({data:JSON.stringify({serverContent:{outputTranscription:{text:'சொல்லுங்கள்'}}})});
 await ws.onmessage({data:JSON.stringify({serverContent:{inputTranscription:{text:' பெயர்'}}})});
 await ws.onmessage({data:JSON.stringify({serverContent:{turnComplete:true}})});
 assert.equal(db.prepare('SELECT COUNT(*) n FROM call_transcripts').get().n,0);
 assert.equal(db.prepare("SELECT text FROM owner_transcripts WHERE role='retailer'").get().text,'உப்பு பெயர்');
 assert.equal(desk.orders().length,0);live.close();
});

test('daily reports use IST boundaries and separate new orders from bills and open packing',t=>{
 const {db,desk}=setup(t);
 const a=desk.reserve({retailerId:1,items:[{product:desk.product(9),qty:2}],mode:'test'});desk.pack(a.order_id);
 db.prepare('UPDATE orders SET created_at=?,billed_at=? WHERE id=?').run('2026-11-27T18:29:59.000Z','2026-11-27T18:30:01.000Z',a.order_id);
 const b=desk.reserve({retailerId:2,items:[{product:desk.product(18),qty:1}],mode:'test'});
 db.prepare('UPDATE orders SET created_at=? WHERE id=?').run('2026-11-28T18:29:59.000Z',b.order_id);
 const facts=dailyFacts(desk,'2026-11-28');assert.equal(facts.orders,1);assert.equal(facts.order_value,22);assert.equal(facts.packed,1);assert.equal(facts.billed_value,92);assert.equal(facts.pending,1);
 assert.deepEqual(istClock(new Date('2026-11-28T15:30:00Z')),{day:'2026-11-28',minutes:1260});
});

test('daily scheduler sends once at 9 PM IST and catches up missed days without duplicates',t=>{
 const {desk}=setup(t);
 assert.equal(runDueSummaries(desk,new Date('2026-11-28T15:29:00Z')).length,0);
 assert.equal(runDueSummaries(desk,new Date('2026-11-28T15:30:00Z')).length,1);
 assert.equal(runDueSummaries(desk,new Date('2026-11-28T16:30:00Z')).length,0);
 assert.equal(runDueSummaries(desk,new Date('2026-12-01T04:00:00Z')).length,2);
 assert.deepEqual(ownerMessages(desk).map(r=>r.day),['2026-11-30','2026-11-29','2026-11-28']);
 const before=ownerMessages(desk).find(r=>r.day==='2026-11-28');
 desk.unmet(1,'ulundhu',7,'out_of_stock',2);
 const {created_at,...payload}=before; assert.deepEqual(saveDailySummary(desk,'2026-11-28'),payload);
});

import {createApp} from './index.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

test('daily messages and scheduler cursor survive restart, without leaking into retailer inbox',()=>{
 const dir=mkdtempSync(join(tmpdir(),'pickup-daily-')),file=join(dir,'shop.db');let db;
 try {
  db=openDb(file);let desk=new Desk(db);
  runDueSummaries(desk,new Date('2026-11-28T15:30:00Z'));db.close();
  db=openDb(file);desk=new Desk(db);
  assert.equal(runDueSummaries(desk,new Date('2026-11-28T16:30:00Z')).length,0);
  assert.equal(ownerMessages(desk).length,1);assert.equal(desk.messages(1).length,0);
  assert.equal(runDueSummaries(desk,new Date('2026-11-29T15:30:00Z')).length,1);
  assert.equal(ownerMessages(desk).length,2);
 } finally {db?.close();rmSync(dir,{recursive:true,force:true});}
});

test('owner audio start fails honestly without a key; keyed sessions use a separate owner hub',async t=>{
 const {desk}=setup(t);let hasKey=false;let ws;
 const app=createApp(desk.db,{},()=>hasKey,()=>ws={sent:[],send(text){this.sent.push(JSON.parse(text));},close(){this.onclose?.({});}});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>app.close(resolve)));
 const base=`http://127.0.0.1:${app.address().port}`;
 const req=(path,body)=>fetch(base+path,body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await req('/api/owner/live/start',{})).status,503);
 hasKey=true;const session=await(await req('/api/owner/live/start',{read_report:true})).json();assert.match(session.session,/^owner-/);
 ws.onopen();assert.match(ws.sent[0].setup.systemInstruction.parts[0].text,/wholesaler/);
 await ws.onmessage({data:JSON.stringify({setupComplete:{}})});assert.match(ws.sent[1].clientContent.turns[0].parts[0].text,/Read the latest saved/);
 assert.equal((await req(`/api/live/stop?session=${session.session}`,{})).status,200);
 const messages=await(await req('/api/owner/messages')).json();assert.ok(Array.isArray(messages));
 assert.equal((await req('/api/owner/daily-preview')).status,200);
 assert.equal((await req('/api/messages?retailer_id=1')).status,200);
});

test('spoken shop registration requires readback and later consent and saves the actual phone',t=>{
 const {desk,s,tool}=setup(t);startTurn(s,'Register Demo Wholesale 9000000000');
 assert.equal(tool('prepare_change',{action:'register_shop',shop_name:'Demo Wholesale',phone:'90000 00000'}).prepared,true);
 assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
 assert.equal(desk.db.prepare('SELECT * FROM owner_profile').get(),undefined);
 startTurn(s,'இன்னும் சேமிக்க வேண்டாம்');assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
 startTurn(s,'ஆமா பதிவு பண்ணுங்க');assert.equal(tool('commit_change',{owner_said:s.lastUser}).saved,true);
 const profile=desk.db.prepare('SELECT * FROM owner_profile').get();assert.equal(profile.phone,'9000000000');assert.equal(profile.shop_name,'Demo Wholesale');
 startTurn(s,'bad phone');assert.ok(tool('prepare_change',{action:'register_shop',shop_name:'Wrong',phone:'123'}).error);
 assert.equal(desk.db.prepare('SELECT shop_name FROM owner_profile').get().shop_name,'Demo Wholesale');
});

test('owner call history is persistent and separate from customer calls; hangup is idempotent',async t=>{
 const {desk}=setup(t),app=createApp(desk.db,{},()=>false);await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>app.close(resolve)));
 const base=`http://127.0.0.1:${app.address().port}`;
 const request=(path,body)=>fetch(base+path,body===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 const call=await(await request('/api/owner/calls',{})).json();assert.equal(call.status,'active');
 const ended=await(await request(`/api/owner/calls/${call.id}/end`,{status:'completed'})).json();
 assert.deepEqual(await(await request(`/api/owner/calls/${call.id}/end`,{status:'failed'})).json(),ended);
 assert.equal((await(await request('/api/owner/calls')).json()).length,1);
 assert.equal((await(await request('/api/calls?retailer_id=1')).json()).length,0);
 assert.equal((await(await request('/api/owner/profile')).json()),null);
});

test('owner thanks and goodbye cannot approve a pending shop registration',t=>{
 const {desk,s,tool}=setup(t);startTurn(s,'register');
 tool('prepare_change',{action:'register_shop',shop_name:'Test Wholesale',phone:'9000000000'});
 startTurn(s,'நன்றி பே');assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
 assert.equal(desk.db.prepare('SELECT * FROM owner_profile').get(),undefined);
 startTurn(s,'thanks');assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
 startTurn(s,'ஆமா பதிவு பண்ணுங்க');assert.equal(tool('commit_change',{owner_said:s.lastUser}).saved,true);
});

test('an unregistered wholesaler cannot write inventory or be shown demo stock as available',t=>{
 const {tool}=setup(t);assert.equal(tool('get_available_inventory',{}).inventory_ready,false);assert.deepEqual(tool('get_catalogue',{}).products,[]);assert.ok(tool('prepare_change',{action:'restock',product_id:7,qty:5}).error);
});


test('registration accepts the unambiguous shop-name alias while retaining the spoken confirmation gate',t=>{
 const {desk,s,tool}=setup(t);startTurn(s,'Register Muthu shop 9000000000');
 const draft=tool('prepare_change',{action:'register_shop',name:'Muthu shop',phone:'90000 00000'});assert.equal(draft.prepared,true);assert.equal(draft.change.phone,'9000000000');assert.ok(tool('commit_change',{owner_said:s.lastUser}).error);
 startTurn(s,'ஆமா பதிவு பண்ணுங்க');assert.equal(tool('commit_change',{owner_said:s.lastUser}).saved,true);assert.equal(desk.db.prepare('SELECT shop_name FROM owner_profile WHERE id=1').get().shop_name,'Muthu shop');
});
