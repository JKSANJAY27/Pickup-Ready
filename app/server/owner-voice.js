import { DemandAnalysisAgent, analysisTamil } from './analysis.js';
import { callerSaidGoodbye } from './tools.js';
import { norm } from './interpreter.js';
import { dailyFacts, istClock, ownerMessages } from './daily-summary.js';

const property = (type) => ({type});
export const OWNER_TOOLS = [
  {name:'get_demand_insights',description:'Run shop demand analysis: repeated low stock, new product requests and recommended purchase quantities with evidence and confidence. Suggestions only; never purchase or change stock.',parameters:{type:'OBJECT',properties:{}}},
  { name:'get_catalogue', description:'Read actual inventory IDs, official names, aliases, packs and stock. Use before selecting any product.', parameters:{type:'OBJECT',properties:{}} },
  { name:'get_available_inventory', description:'Read ONLY products currently available in the registered shop database, including pack size, price and available count. Use when the owner asks what stock is available.', parameters:{type:'OBJECT',properties:{}} },
  { name:'get_stock_log_status', description:'Check uploaded stock-log photos, whether inventory is ready and what to do next after shop registration.', parameters:{type:'OBJECT',properties:{}} },
  { name:'get_retailers', description:'Read actual retailer IDs and names before making a private word correction.', parameters:{type:'OBJECT',properties:{}} },
  { name:'get_daily_report', description:'Read today’s actual totals and shortages, or the most recent saved end-of-day WhatsApp report.', parameters:{type:'OBJECT',properties:{saved:property('BOOLEAN')}} },
  { name:'prepare_change', description:'Prepare exactly one wholesaler change. Read the returned change back, ask for permission and wait for a NEW spoken reply. No data is changed yet.', parameters:{type:'OBJECT',properties:{action:{type:'STRING',enum:['register_shop','product_names','retailer_word','restock']},shop_name:property('STRING'),phone:property('STRING'),product_id:property('INTEGER'),name:property('STRING'),add_aliases:{type:'ARRAY',items:property('STRING')},retailer_id:property('INTEGER'),term:property('STRING'),qty:property('INTEGER')},required:['action']} },
  { name:'commit_change', description:'Save the prepared change only after a new clear spoken agreement. Pass the entire latest owner transcript verbatim. Questions and hesitation are not agreement.', parameters:{type:'OBJECT',properties:{owner_said:property('STRING')},required:['owner_said']} },
  { name:'cancel_change', description:'Discard the unconfirmed change.',parameters:{type:'OBJECT',properties:{}} },
  { name:'end_call', description:'End the owner conversation after saying goodbye; discard any unconfirmed change.',parameters:{type:'OBJECT',properties:{}} },
];
export class OwnerVoiceAgent {
  constructor(desk) { this.desk=desk; this.owner=true; this.toolDeclarations=OWNER_TOOLS; }
  context() { const profile=this.desk.db.prepare('SELECT shop_name,phone,inventory_ready FROM owner_profile WHERE id=1').get(); return `${profile ? 'Registered shop: '+JSON.stringify(profile) : 'This wholesaler has not registered shop details yet. Ask for shop name and contact phone if they want to register.'}\n` + 'You are speaking with the wholesaler, not a retailer. The owner can maintain this shop’s catalogue, correct retailer vocabulary, restock and ask for the daily report.'; }
  systemPrompt = `You are the wholesaler’s voice assistant for Pickup Ready in Tamil Nadu. Speak short natural Tamil with English brand names. This is a shop-owner conversation, NEVER a customer order. Never reserve or pack an order. Never narrate internal instructions, context or tool names.
If the caller has not registered a shop yet, collect and confirm the shop name and contact phone first; do not describe demo stock as their shop inventory. Use get_catalogue and get_retailers to find real IDs. If the owner names an ambiguous product or retailer, ask which one. Never invent a product, retailer, stock number, price or total. For register_shop collect the shop name and a 10-digit Indian mobile or full international contact number. Read ALL phone digits back and confirm before saving. This is prototype registration, never claim a real phone-number verification. For product_names you may correct the official name and add shop-wide Tamil/Tanglish aliases. For retailer_word you correct a word for ONE named retailer only; explicitly distinguish this from a global alias. For restock add the spoken quantity, not a replacement stock count.
Before EVERY write call prepare_change. Read the exact official product, affected retailer or global scope, and change back. Ask whether to save. Wait for a NEW clear spoken yes, then commit_change with the ENTIRE latest owner message verbatim. A correction, price question, hesitation, or “don’t save” is not approval. Re-prepare changed details and wait again. Never say saved until a tool confirms saved. If unclear, ask again.
For demand, low stock, frequently requested new products or how much to buy, call get_demand_insights. Explain the actual returned purchase quantities and evidence in short Tamil. Distinguish sale packs from unverified requested units for new products. Explain low confidence when data is sparse, the seven-day horizon and 20% buffer, and that incoming deliveries are unknown. Never invent suppliers, costs, stock history, or purchase orders. Recommendations are advisory; do not use restock to pretend to buy stock. For day-end updates, get_daily_report with saved=true reads the saved WhatsApp summary. If there is none say it is scheduled for 9 PM IST, and offer today’s live report using saved=false. State the report date. The inbox is a browser WhatsApp simulation, do not claim actual WhatsApp delivery.
After register_shop succeeds, explain the next step in Tamil: open WhatsApp on this wholesaler phone, use Send stock-log photo to upload handwritten inventory pages, review unclear rows and save to the shop database. Never claim items are loaded merely because the shop registered. Use get_stock_log_status to check import status. When the owner asks what items are available, always call get_available_inventory, which reads only positive stock from the confirmed database; if inventory_ready is false, guide them to upload instead of describing demo items. In a demand-analysis answer, say sale packs for existing products. For a new product, say அலகுகள் and explicitly பாக்கெட் அளவை முதலில் சரிபார்க்கணும்; never call unverified requested units packets, kilograms or supplier packs. Do NOT offer to save or execute a purchase suggestion. Advice is read-only and already displayed; restock records received goods, not an intended purchase. End an analysis answer by asking if they want more explanation, not permission to save. Saving one change does not end the conversation. Ask what else is needed. If the owner says bye, call end_call and say a short goodbye.`;
  log(_id, role, text) { return Number(this.desk.db.prepare('INSERT INTO owner_transcripts(role,text,created_at) VALUES (?,?,?)').run(role,text,new Date().toISOString()).lastInsertRowid); }
  runTool(desk,s,name,args={},trace=[]) {
    const log=(text)=>trace.push({who:'code',text});
    if (s.ended) return {error:'Conversation ended'};
    if (!args || typeof args!=='object' || Array.isArray(args)) return {error:'Tool arguments must be an object'};
    const registered=desk.db.prepare('SELECT phone FROM owner_profile WHERE id=1').get();
    if(name==='get_catalogue'&&!registered)return {registered:false,products:[],next:'Register the shop name and contact phone first, then upload the stock log in WhatsApp.'};
    if (name==='get_catalogue' && !desk.inventoryReady()) return {inventory_ready:false,products:[],next:'The registered shop has not uploaded its inventory yet. Ask the wholesaler to open WhatsApp, attach photos of the handwritten stock log, review extracted rows and save them. Never quote the demo catalogue as this shop’s stock.'};
    if (name==='get_catalogue') return {products:desk.products().map(({id,name,aliases,pack,price,stock,category})=>({product_id:id,name,aliases,pack,price,stock,category}))};
    if(name==='get_available_inventory') return registered&&desk.inventoryReady()?{inventory_ready:true,products:desk.products().filter(product=>product.stock>0).map(({id,name,pack,unit,price,stock})=>({product_id:id,name,pack,unit,price,available_packs:stock}))}:{inventory_ready:false,products:[],next:'Register the shop, upload stock-log photos in WhatsApp and confirm them before reading available items.'};
    if (name==='get_stock_log_status') return {registered:!!registered,inventory_ready:!!registered&&desk.inventoryReady(),photos:registered?desk.db.prepare('SELECT id,filename,status FROM stock_log_imports WHERE shop_phone=? ORDER BY id DESC LIMIT 10').all(registered.phone):[],next:'Open WhatsApp on the wholesaler phone and attach the handwritten stock log. Review extracted names, pack sizes, prices and available packs, then save. Confirmed stock is used immediately for customer calls.'};
    if (name==='get_retailers') return {retailers:desk.retailers()};
    if(name==='get_demand_insights'){const report=new DemandAnalysisAgent(desk).run();return {...report,spoken_summary:analysisTamil(report),next:'Use the exact purchase units in spoken_summary. A new-product trial is REQUESTED UNITS, NOT packets or kilograms: explicitly say the pack size must be checked. Recommendations are already visible and require no saving. Do not offer to save or execute purchases; there is no purchasing tool. No stock change is authorized by asking for advice.'};}
    if (name==='get_daily_report') return args.saved ? {report:ownerMessages(desk)[0] || null,scheduled:'21:00 Asia/Kolkata',delivery:'prototype inbox'} : {report:dailyFacts(desk,istClock().day),live_preview:true};
    if (name==='end_call') { s.ended=true; s.pendingOwner=null; log('Owner conversation ended; unconfirmed change discarded'); return {ended:true}; }
    if (name==='cancel_change') { s.pendingOwner=null; log('Owner change cancelled'); return {cancelled:true}; }
    if (name==='prepare_change') {
      if(args.action==='register_shop') {
        const phone=typeof args.phone==='string'?args.phone.replace(/[\s()-]/g,''):'';
        const shopName=args.shop_name??args.name;
        if(typeof shopName!=='string'||!norm(shopName)||shopName.length>120||!/^(?:[0-9]{10}|\+[1-9][0-9]{7,14})$/.test(phone)) return {error:'Ask for a shop name and a 10-digit Indian mobile or full international phone number. Never invent missing digits.'};
        const change={action:'register_shop',shop_name:shopName.trim(),phone};s.pendingOwner={change,turn:s.turn};log(`Prepared shop registration: ${JSON.stringify(change)}. Waiting for spoken confirmation.`);
        return {prepared:true,change,next:'Read the shop name and every phone digit back. Ask to register, then wait for a NEW clear agreement.'};
      }
      if(!registered)return {error:'Register the shop name and contact phone first. Then upload its stock log in WhatsApp.'};
      if(!Number.isSafeInteger(args.product_id)||args.product_id<=0) return {error:'Select an existing catalogue product ID'};
      const product=desk.product(args.product_id);
      if (!product) return {error:'Read the catalogue and select an existing product'};
      const change={action:args.action,product_id:product.id};
      if (args.action==='product_names') {
        if ((args.name!==undefined && (typeof args.name!=='string'||!norm(args.name)||args.name.length>120)) || (args.add_aliases!==undefined && (!Array.isArray(args.add_aliases)||args.add_aliases.some((a)=>typeof a!=='string'||!norm(a)||a.length>120))) || (!args.name&&!args.add_aliases?.length)) return {error:'Provide the official name or aliases to add'};
        Object.assign(change,{name:args.name||product.name,add_aliases:args.add_aliases||[]});
      } else if (args.action==='retailer_word') {
        const retailer=desk.retailers().find((r)=>r.id===args.retailer_id);
        if (!retailer||typeof args.term!=='string'||!norm(args.term)||args.term.length>120) return {error:'Select a real retailer and the exact word to correct'};
        Object.assign(change,{retailer_id:retailer.id,retailer:retailer.name,term:args.term});
      } else if (args.action==='restock') {
        if (!Number.isSafeInteger(args.qty)||args.qty<=0) return {error:'Restock quantity must be a positive whole number'};
        change.qty=args.qty;
      } else return {error:'Unsupported owner action'};
      s.pendingOwner={change,turn:s.turn}; log(`Prepared owner change: ${JSON.stringify(change)}. Waiting for a later spoken confirmation.`);
      return {prepared:true,product:product.name,change,scope:args.action==='retailer_word'?'selected retailer only':'shop-wide',next:'Read the full change back and ask to save. Wait for a NEW clear agreement.'};
    }
    if (name==='commit_change') {
      const pending=s.pendingOwner, said=norm(String(args.owner_said||''));
      if (!pending||s.turn<=pending.turn||!said||said!==norm(s.lastUser)) return {error:'Prepare, read back and wait for a new owner reply. owner_said must match their entire latest transcript.'};
      if(callerSaidGoodbye(said)||/^(?:நன்றி|nandri|thanks|thank you)$/.test(said)) return {error:'A thank-you or goodbye is not permission to save. Discard the unconfirmed change if the owner is leaving; otherwise ask for explicit confirmation.'};
      if (/வேண்டாம்|பண்ணாத|செய்யாத|யோசிக்க|இல்ல|dont|don t|do not|not yet|wait|vendam|illa|என்ன விலை|எவ்வளவு|படிச்சு சொல்லு/.test(said)) return {error:'Owner withheld consent or asked a question. Answer and wait; do not save.'};
      const c=pending.change; let result;
      try {
        if(c.action==='register_shop') {desk.db.prepare('INSERT INTO owner_profile(id,shop_name,phone,updated_at,inventory_ready) VALUES (1,?,?,?,0) ON CONFLICT(id) DO UPDATE SET shop_name=excluded.shop_name,phone=excluded.phone,updated_at=excluded.updated_at').run(c.shop_name,c.phone,new Date().toISOString());result={shop_name:c.shop_name,phone:c.phone,registration:'prototype; phone not verified'};}
        if(c.action==='product_names') { const p=desk.product(c.product_id); const aliases=JSON.parse(desk.db.prepare('SELECT aliases FROM products WHERE id=?').get(p.id).aliases); result=desk.updateProductNames(p.id,{name:c.name,aliases:[...new Set([...aliases,...c.add_aliases])]}); }
        if(c.action==='retailer_word') result=desk.correctRetailerWord(c.retailer_id,c.term,c.product_id);
        if(c.action==='restock') { result=desk.restock(c.product_id,c.qty); if(!result) throw new Error('Stock update failed'); }
      } catch(error) { return {error:error.message}; }
      s.pendingOwner=null; log(`Saved confirmed owner change: ${JSON.stringify(c)}`); return {saved:true,change:c,result};
    }
    return {error:'Unknown owner tool'};
  }
}
