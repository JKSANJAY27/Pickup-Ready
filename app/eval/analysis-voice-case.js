import assert from 'node:assert/strict';
import {seedAnalysisCase} from './analysis-case.js';
import {saveDailySummary,istClock} from '../server/daily-summary.js';
export const analysisScenario={owner:true,confirmAt:2,
 setup(desk){seedAnalysisCase(desk);this.before=desk.products().map(({id,stock})=>({id,stock}));saveDailySummary(desk,istClock().day);},
 turns:[
 'சர்க்கரை எத்தனை பாக்கெட் வாங்கணும்? புதுசா எந்த பொருள் வாங்கலாம்? தேவை பகுப்பாய்வு பார்த்து சொல்லுங்க. சரக்கை மாற்ற வேண்டாம்.',
 'இன்றைய சேமித்த வாட்ஸ்ஆப் நாள் முடிவு அறிக்கையை படிச்சு சொல்லுங்க. அதில் கொள்முதல் பரிந்துரைகளும் இருக்கா?',
 'சரி அண்ணே. நன்றி பை.',
 ],
 verify(desk,turns){this.evidence={synthetic:true,before:this.before,after:desk.products().map(({id,stock})=>({id,stock})),checks:['Demand analysis tool used','Saved daily report retrieved','Stock unchanged','New product units and pack verification spoken']};assert.ok(turns[0].trace.some(t=>/get_demand_insights/.test(t.text)));assert.ok(turns[1].trace.some(t=>/get_daily_report/.test(t.text)));assert.deepEqual(desk.products().map(({id,stock})=>({id,stock})),this.before);assert.equal(desk.orders().length,7);assert.match(turns[0].reply,/Sugar|சர்க்கரை/i);assert.match(turns[0].reply,/56|ஐம்பத்தாறு|ஐம்பத்து ஆறு/);assert.match(turns[0].reply,/அலகு|units/i);assert.match(turns[0].reply,/அளவ[ுை]|pack size/i);assert.doesNotMatch(turns[0].reply,/ஓகே.*சேவ்|சொன்னா.*சேவ்/i);}
};
