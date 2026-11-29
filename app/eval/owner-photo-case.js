import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {uploadStockLog,commitStockLog} from '../server/stock-log.js';
export const ownerPhotoScenario={owner:true,confirmAt:2,
 setup(desk){desk.db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES(1,?,?,?,0)').run('Photo Voice Shop','9000000000',new Date().toISOString());},
 turns:[
 'என் கடை பதிவு ஆகிடுச்சு. இன்னும் ஸ்டாக் லாக் படம் அனுப்பலை. இப்போ என்ன பண்ணனும்? கையிருப்பை எப்படி பதிவு பண்றது?',
 'வாட்ஸ்ஆப்பில் ஸ்டாக் லாக் படம் அனுப்பி சரிபார்த்து சேமிச்சுட்டேன். இப்போ என்னென்ன பொருள் கையிருப்பில் இருக்கு? பாக்கெட் எண்ணிக்கையும் விலையும் படிச்சு சொல்லுங்க.',
 'சரி அண்ணே. நன்றி பை.',
 ],
 async checkTurn({index,desk,turn}){if(index!==0)return;assert.equal(desk.inventoryReady(),false);assert.match(turn.reply,/WhatsApp|வாட்ஸ்|வாட்ஸ்அப்/i);const review=await uploadStockLog(desk,{filename:'stock-log.jpg',mime:'image/jpeg',data:readFileSync(new URL('./fixtures/stock-log-handwriting-style.jpg',import.meta.url)).toString('base64')});const rows=review.extracted.rows.map(row=>({...row,skip:row.stock===null,reviewed:!row.uncertain,learn_alias:row.product_id===null}));this.evidence=commitStockLog(desk,review.id,{confirmed:true,initialize:true,rows});},
 verify(desk,turns){assert.equal(desk.inventoryReady(),true);assert.equal(desk.product(9).stock,12);assert.equal(desk.product(7).stock,3);assert.equal(desk.resolve(1,'Ragi Flour').product.stock,8);assert.equal(desk.product(11).stock,0);assert.ok(turns[1].trace.some(step=>step.text.includes('get_available_inventory')));assert.equal(desk.orders().length,0);}
};
