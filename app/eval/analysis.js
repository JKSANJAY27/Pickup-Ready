import assert from 'node:assert/strict';
import {openDb} from '../server/db.js';
import {Desk} from '../server/desk.js';
import {DemandAnalysisAgent} from '../server/analysis.js';
import {saveDailySummary,istClock} from '../server/daily-summary.js';
import {seedAnalysisCase} from './analysis-case.js';
const db=openDb(':memory:'),desk=new Desk(db),now=new Date();
try{
 const fixture=seedAnalysisCase(desk,now),analysis=new DemandAnalysisAgent(desk).run({asOf:now});
 assert.equal(analysis.recommendations.find(r=>r.product_id===9).buy_packs,56);
 assert.equal(analysis.recommendations.find(r=>r.product_id===7).buy_packs,24);
 assert.equal(analysis.recommendations.find(r=>r.kind==='new_product').trial_units,12);
 assert.equal(analysis.watchlist.find(r=>r.name==='Green tea 250g').trial_units,null);
 const saved=saveDailySummary(desk,istClock(now).day);
 assert.match(saved.text,/56 பாக்கெட்/);assert.match(saved.text,/12 கோரிக்கை அலகுகள்/);
 console.log(JSON.stringify({passed:true,fixture,analysis,daily_whatsapp_report:saved},null,2));
}finally{db.close();}
