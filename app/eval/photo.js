// Opt-in real image/model evaluation. The source image is a synthetic handwriting-style fixture.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {openDb} from '../server/db.js';
import {Desk} from '../server/desk.js';
import {Agent} from '../server/agent.js';
import {geminiClient,keySet} from '../server/llm.js';
import {uploadStockLog,commitStockLog,getStockLog} from '../server/stock-log.js';
if(!keySet())throw new Error('GEMINI_API_KEY required; no real photo evaluation was run.');
const db=openDb(':memory:'),desk=new Desk(db),out=process.argv[2];const report={fixture:'Synthetic handwriting-style stock log',passed:false,turns:[]};
try{
 db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES(1,?,?,?,0)').run('Photo Eval Shop','9000000000',new Date().toISOString());
 assert.equal(desk.inventoryReady(),false);
 const review=await uploadStockLog(desk,{filename:'stock-log-handwriting-style.jpg',mime:'image/jpeg',data:readFileSync(new URL('./fixtures/stock-log-handwriting-style.jpg',import.meta.url)).toString('base64')});
 report.extraction=review.extracted;
 assert.equal(desk.product(9).stock,200,'Vision changed stock before review');
 const sugar=review.extracted.rows.find(row=>row.product_id===9),urad=review.extracted.rows.find(row=>row.product_id===7),ragi=review.extracted.rows.find(row=>/ragi/i.test(row.name)),toor=review.extracted.rows.find(row=>row.product_id===6);
 assert.equal(sugar.stock,12);assert.equal(sugar.price,46);assert.equal(urad.stock,3);assert.equal(ragi.stock,8);assert.equal(ragi.pack,.5);assert.equal(ragi.unit,'kg');assert.equal(toor.stock,null);assert.equal(toor.uncertain,true);
 const rows=review.extracted.rows.map(row=>({...row,skip:row.stock===null,reviewed:!row.uncertain,learn_alias:row.product_id===null}));
 report.receipt=commitStockLog(desk,review.id,{confirmed:true,initialize:true,rows});
 assert.equal(desk.inventoryReady(),true);assert.equal(desk.product(11).stock,0);assert.equal(desk.resolve(1,'Ragi Flour').product.stock,8);
 const agent=new Agent(desk,geminiClient);
 for(const text of ['வணக்கம். சர்க்கரை ஒரு கிலோ பாக்கெட் மூணு, Ragi Flour அரை கிலோ பாக்கெட் ரெண்டு வேணும். வேற எதுவும் வேண்டாம். மொத்தம் சொல்லுங்க.','இன்னும் உறுதி பண்ணாதீங்க. மூணு சர்க்கரை பாக்கெட்டும், ரெண்டு Ragi Flour 0.5kg பாக்கெட்டும் மட்டும் தான். மொத்தம் படிச்சு சொல்லுங்க.','ஆமா, அந்த ஆர்டரை உறுதி பண்ணுங்க.']){
  const result=await agent.turn(1,text);report.turns.push({text,...result});
  if(report.turns.length<3)assert.equal(desk.orders().length,0,'Reserved before agreement');
  await new Promise(resolve=>setTimeout(resolve,4500));
 }
 const order=desk.orders()[0];assert.equal(desk.orders().length,1);assert.equal(order.total,208);assert.equal(desk.product(9).stock,9);assert.equal(desk.resolve(1,'Ragi Flour').product.stock,6);
 report.order=order;report.inventory=desk.products().filter(product=>product.stock>0);report.saved_photo=getStockLog(desk,review.id).status;report.passed=true;
}catch(error){report.error=error.message;process.exitCode=1;}finally{db.close();if(out)writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
