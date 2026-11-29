import assert from 'node:assert/strict';
import {istClock,ownerMessages,runDueSummaries} from '../server/daily-summary.js';
export const ownerScenario={
 owner:true, confirmAt:8,
 setup(desk) {
  desk.db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES(1,?,?,?,1)').run('Owner Voice Eval Shop','9000000000',new Date().toISOString());
  const bill=desk.reserve({retailerId:1,items:[{product:desk.product(9),qty:2}],mode:'fixture'});desk.pack(bill.order_id);
  desk.reserve({retailerId:2,items:[{product:desk.product(2),qty:2}],mode:'fixture'});
  desk.unmet(1,'ulundhu',7,'out_of_stock',2);
 },
 turns:[
  'வணக்கம். நான் மொத்தக் கடை ஓனர் பேசறேன். சர்க்கரை ஒரு கிலோ பாக்கெட்டுக்கு, மதுர சீனி என்ற பெயரையும் சேர்த்துக்கோங்க. இந்தப் பெயர் எல்லா கடைக்கும் பயன்படணும்.',
  'இன்னும் சேமிக்க வேண்டாம். எந்த பொருளுக்கு எந்த பெயரை சேர்க்கப் போறீங்கன்னு படிச்சு சொல்லுங்க.',
  'ஆமா, சர்க்கரை ஒரு கிலோ பாக்கெட்டுக்கு மதுர சீனி என்ற பெயரை எல்லாருக்காகவும் சேமிச்சுக்கோங்க.',
  'முருகன் ஸ்டோர்ஸ் கடைக்காரர் வெள்ளைன்னு சொன்னா, அது ஒரு கிலோ சர்க்கரை பாக்கெட் தான். அந்த கடைக்கு மட்டும் இந்த அர்த்தத்தை பதிவு பண்ணுங்க.',
  'ஆமா, முருகன் ஸ்டோர்ஸ் கடைக்கு மட்டும் வெள்ளை என்றால் ஒரு கிலோ சர்க்கரை என்று சேமிங்க.',
  'உளுந்து ஒரு கிலோ பாக்கெட் இரண்டு புதுசா வந்திருக்கு. ஸ்டாக்கில் இரண்டு பாக்கெட் சேர்த்துக்கோங்க.',
  'ஆமா, உளுந்து இரண்டு பாக்கெட் ஸ்டாக்கில் சேருங்க.',
  'இன்னைக்கு வாட்ஸ்ஆப்பில் வந்த நாள் முடிவு அறிக்கையை படிச்சு சொல்லுங்க. எத்தனை ஆர்டர், எவ்வளவு பில், என்ன பொருள் கிடைக்கல?',
  'சரி, நன்றி. பை.',
 ],
 checkTurn({index,desk}) {
  if(index<2) assert.equal(desk.db.prepare('SELECT COUNT(*) n FROM name_edits').get().n,0,'Owner write happened before permission');
  if(index===2) assert.equal(desk.resolve(2,'மதுர சீனி').product?.id,9,'Global owner alias was not saved');
  if(index===4) { assert.equal(desk.resolve(1,'வெள்ளை').product?.id,9);assert.equal(desk.resolve(2,'வெள்ளை').kind,'none'); }
  if(index===6) {
   assert.equal(desk.product(7).stock,2);
   const day=istClock().day;runDueSummaries(desk,new Date(Math.max(Date.now(),Date.parse(`${day}T21:00:00+05:30`))));
   const reports=ownerMessages(desk);assert.equal(reports.length,1);assert.equal(reports[0].orders,2);assert.equal(reports[0].billed_value,92);assert.equal(reports[0].pending,1);assert.equal(reports[0].name_corrections,2);
  }
 },
 verify(desk,turns) {
  assert.equal(desk.orders().length,2,'Owner conversation created a customer order');
  assert.equal(desk.product(7).stock,2);
  assert.equal(ownerMessages(desk).length,1);
  assert.equal(desk.db.prepare('SELECT COUNT(*) n FROM call_transcripts').get().n,0,'Owner conversation leaked to retailer transcripts');
  assert.ok(desk.db.prepare('SELECT COUNT(*) n FROM owner_transcripts').get().n>=14);
  assert.ok(turns.some(turn=>turn.trace.some(step=>/get_daily_report/.test(step.text))),'Owner did not retrieve the actual report');
 },
};
