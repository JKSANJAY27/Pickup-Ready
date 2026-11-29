// Demand analysis agent. Quantities are computed from evidence; the voice AI explains them.
import { norm } from './interpreter.js';
import { shopTerm } from './catalogue.js';
const DAY=86400000;
export const istDay=date=>new Date(new Date(date).getTime()+19800000).toISOString().slice(0,10);
export function observeStock(db, ids=null, at=new Date()) {
  const stamp=new Date(at).toISOString(),day=istDay(stamp);
  const rows=ids?ids.map(id=>db.prepare('SELECT id,stock FROM products WHERE id=?').get(id)).filter(Boolean):db.prepare('SELECT id,stock FROM products').all();
  const save=db.prepare(`INSERT INTO inventory_daily(product_id,day,min_available,available,observed_at) VALUES (?,?,?,?,?)
    ON CONFLICT(product_id,day) DO UPDATE SET min_available=MIN(min_available,excluded.min_available),available=CASE WHEN excluded.observed_at>=observed_at THEN excluded.available ELSE available END,observed_at=MAX(observed_at,excluded.observed_at)`);
  for(const p of rows)save.run(p.id,day,p.stock,p.stock,stamp);
}
export class DemandAnalysisAgent {
  constructor(desk){this.desk=desk;}
  run({asOf=new Date(),observe=true}={}) {
    const stamp=new Date(asOf).toISOString(),end=Date.parse(stamp),today=istDay(stamp);
    const start=new Date(`${today}T00:00:00+05:30`);start.setTime(start.getTime()-6*DAY);
    const since=start.toISOString(),prior=new Date(start.getTime()-7*DAY).toISOString();
    const base={generated_at:stamp,window:{from:since,to:stamp,days:7},policy:{cover_days:7,safety_buffer:0.2,low_cover_days:2,repeated_days:2,assumes_incoming_packs:0,demand_method:'Per customer and day, use the greater of reserved packs and unmet packs; repeat requests use their maximum, not their sum. Estimates are conservative.',quantity_unit:'sale packs for catalogue items; requested units for new products'},recommendations:[],watchlist:[]};
    if(!this.desk.inventoryReady())return {...base,inventory_ready:false,note:'Upload and confirm shop inventory before planning purchases.'};
    const db=this.desk.db,products=this.desk.products(),byId=new Map(products.map(p=>[p.id,p]));
    if(observe)observeStock(db,null,asOf);
    const buckets=new Map(),newItems=new Map();
    const bucket=id=>{if(!buckets.has(id))buckets.set(id,{days:new Map(),previous:0,shortDays:new Set(),shortRetailers:new Set(),unmet:0});return buckets.get(id);};
    const add=(b,day,retailer,kind,qty)=>{const key=day+':'+retailer,cell=b.days.get(key)||{day,retailer,ordered:0,missed:0};cell[kind]=kind==='ordered'?cell.ordered+qty:Math.max(cell.missed,qty);b.days.set(key,cell);};
    const orders=db.prepare(`SELECT l.product_id,l.qty,o.retailer_id,o.created_at FROM order_lines l JOIN orders o ON o.id=l.order_id WHERE o.status IN ('reserved','billed') AND o.created_at>=? AND o.created_at<=?`).all(prior,stamp);
    for(const r of orders){const b=bucket(r.product_id);if(r.created_at<since)b.previous+=r.qty;else add(b,istDay(r.created_at),r.retailer_id,'ordered',r.qty);}
    const baseName=text=>shopTerm(norm(text).replace(/\b\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|pack|packs|carton|bag)\b/g,'').replace(/\s+/g,' ').trim());
    const requests=db.prepare(`SELECT * FROM unmet_demand WHERE kind IN ('out_of_stock','not_carried') AND created_at>=? AND created_at<=? ORDER BY id`).all(since,stamp);
    for(const r of requests){
      if(!Number.isSafeInteger(r.qty)||r.qty<=0)continue;
      let id=r.product_id,candidates=[];
      if(!id){const found=this.desk.resolve(r.retailer_id,r.term);if(found.kind==='match')id=found.product.id;else if(found.kind==='ask')candidates=found.options.map(p=>p.name);
        if(!id&&!candidates.length)candidates=products.filter(p=>baseName(p.name)===baseName(r.term)).map(p=>p.name);
      }
      if(id&&byId.has(id)){const b=bucket(id);add(b,istDay(r.created_at),r.retailer_id,'missed',r.qty);b.shortDays.add(istDay(r.created_at));b.shortRetailers.add(r.retailer_id);}
      else if(r.kind==='not_carried'){
        const key=shopTerm(norm(r.term));if(!key)continue;
        if(!newItems.has(key))newItems.set(key,{name:r.term.trim(),days:new Map(),candidates});
        add(newItems.get(key),istDay(r.created_at),r.retailer_id,'missed',r.qty);
      }
    }
    const observations=db.prepare('SELECT * FROM inventory_daily WHERE day>=? AND observed_at<=? ORDER BY day').all(istDay(since),stamp);
    const history=db.prepare('SELECT * FROM inventory_daily WHERE observed_at<=? ORDER BY observed_at').all(stamp);
    const latest=new Map(history.map(r=>[r.product_id,r]));
    for(const [id,b] of buckets){
      const p=byId.get(id);if(!p)continue;
      const cells=[...b.days.values()],demand=cells.reduce((n,c)=>n+Math.max(c.ordered,c.missed),0),reserved=cells.reduce((n,c)=>n+c.ordered,0),missed=cells.reduce((n,c)=>n+c.missed,0);
      if(!demand)continue;
      const daily=demand/7,threshold=daily*2,available=observe?p.stock:latest.get(id)?.available??null;
      const lowDays=new Set(observations.filter(r=>r.product_id===id&&r.min_available<=threshold).map(r=>r.day));
      const repeated=lowDays.size>=2||b.shortDays.size>=2,target=Math.ceil(daily*7*1.2),buy=available===null?null:Math.max(0,target-available);
      const customers=new Set(cells.map(c=>c.retailer)).size,days=new Set(cells.map(c=>c.day)).size;
      const evidence={demand_packs:demand,reserved_packs:reserved,unmet_packs:missed,retailers:customers,active_days:days,low_stock_days:lowDays.size,shortage_days:b.shortDays.size,previous_week_reserved:b.previous};
      const r={id:`stock:${id}`,kind:repeated?'repeated_low_stock':'low_stock',product_id:id,name:p.name,pack:p.pack,unit:p.unit,available_packs:available,daily_demand:Number(daily.toFixed(2)),cover_days:available===null?null:Number((available/daily).toFixed(1)),target_packs:target,buy_packs:buy,confidence:days>=3&&customers>=2?'medium':'low',evidence,reason:repeated?`Low stock observed on ${lowDays.size} ${lowDays.size===1?'day':'days'}; shortages on ${b.shortDays.size} ${b.shortDays.size===1?'day':'days'} in the last 7 days.`:`${available??'Unknown'} available against ${demand} packs of recorded 7-day demand.`,caution:'Estimate, not a supplier order. No incoming deliveries are recorded. Confirm lead time and budget.'};
      if(available===null){r.kind='stock_unknown';r.reason='Historical stock was not observed. No purchase quantity is estimated.';base.watchlist.push(r);}
      else if(buy>0&&(repeated||available<=threshold))base.recommendations.push(r);
    }
    for(const [key,b] of newItems){
      const cells=[...b.days.values()],qty=cells.reduce((n,c)=>n+c.missed,0),retailers=new Set(cells.map(c=>c.retailer)).size,days=new Set(cells.map(c=>c.day)).size,qualified=!b.candidates.length&&(retailers>=2||days>=3);
      const r={id:`new:${key}`,kind:b.candidates.length?'catalogue_check':'new_product',name:b.name,product_id:null,buy_packs:null,trial_units:qualified?Math.ceil(qty*1.2):null,confidence:'low',evidence:{requested_units:qty,retailers,active_days:days},reason:b.candidates.length?`Could refer to existing catalogue items: ${b.candidates.join(', ')}. Confirm the product and pack before recommending a purchase.`:`${retailers} ${retailers===1?'customer':'customers'} requested ${qty} units across ${days} ${days===1?'day':'days'}.`,caution:'Verify the exact product, sale-pack size and supplier first. Requested units may not equal supplier packs.'};
      (qualified?base.recommendations:base.watchlist).push(r);
    }
    base.recommendations.sort((a,b)=>(a.kind==='repeated_low_stock'?-1:0)-(b.kind==='repeated_low_stock'?-1:0)||(b.evidence.retailers-a.evidence.retailers)||a.name.localeCompare(b.name));
    return {...base,inventory_ready:true,note:'Purchase suggestions only. Stock changes require owner confirmation.'};
  }
}
export function analysisTamil(report){
  if(!report?.inventory_ready)return 'சரக்குப் பட்டியலை முதலில் பதிவு செய்யவும்.';
  if(!report.recommendations.length)return 'புதிய கொள்முதல் பரிந்துரைக்க போதுமான தேவை அல்லது குறைந்த சரக்கு ஆதாரம் இல்லை.';
  return report.recommendations.slice(0,5).map(r=>r.kind==='new_product'?`புதிய பொருள்: ${r.name} · ${r.evidence.retailers} கடைகள் கேட்டுள்ளன · சோதனைக்கு ${r.trial_units} கோரிக்கை அலகுகள். பாக்கெட் அளவை முதலில் சரிபார்க்கவும்.`:`${r.name} · இருப்பு ${r.available_packs} பாக்கெட் · 7 நாள் தேவை ${r.evidence.demand_packs} · மேலும் ${r.buy_packs} பாக்கெட் வாங்க பரிந்துரை.${r.kind==='repeated_low_stock'?` தொடர்ந்து சரக்கு குறைவு: ${r.evidence.low_stock_days} நாட்கள்; பற்றாக்குறை: ${r.evidence.shortage_days} நாட்கள்.`:''}`).join('\n')+'\n7 நாள் தேவைக்கு 20% கூடுதல் கையிருப்பு; வரவிருக்கும் சரக்கு கணக்கில் இல்லை. வாங்கும் முன் சரிபார்க்கவும்.';
}
