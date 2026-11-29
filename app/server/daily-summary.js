import { DemandAnalysisAgent, analysisTamil } from './analysis.js';
// Daily WhatsApp-style owner inbox. All figures come from SQLite, with IST day boundaries.
export function istClock(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).formatToParts(now).map(({type,value}) => [type,value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour)*60+Number(parts.minute) };
}
export const nextDay = (day, delta = 1) => new Date(Date.parse(`${day}T12:00:00Z`)+delta*86400000).toISOString().slice(0,10);
export function dailyFacts(desk, day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(`${day}T00:00:00Z`).toISOString().slice(0,10) !== day) throw new Error('Valid report day required');
  const start = new Date(`${day}T00:00:00+05:30`).toISOString(), end = new Date(Date.parse(start)+86400000).toISOString();
  const db = desk.db;
  const orders = db.prepare('SELECT COUNT(*) count, COALESCE(SUM(total),0) value FROM orders WHERE created_at>=? AND created_at<?').get(start,end);
  const packed = db.prepare("SELECT COUNT(*) count, COALESCE(SUM(total),0) value FROM orders WHERE status='billed' AND billed_at>=? AND billed_at<?").get(start,end);
  const shortages = db.prepare(`SELECT COALESCE(p.name,u.term) item, SUM(u.qty) qty, COUNT(DISTINCT retailer_id) retailers FROM unmet_demand u LEFT JOIN products p ON p.id=u.product_id WHERE u.created_at>=? AND u.created_at<? AND u.kind IN ('out_of_stock','not_carried') GROUP BY item ORDER BY qty DESC LIMIT 5`).all(start,end);
  const edits = db.prepare('SELECT details FROM name_edits WHERE created_at>=? AND created_at<?').all(start,end).filter(row=>{try{return JSON.parse(row.details).source!=='reviewed stock-log photo';}catch{return true;}}).length;
  const imports=db.prepare("SELECT receipt FROM stock_log_imports WHERE status='saved' AND saved_at>=? AND saved_at<?").all(start,end);
  const stock_log_items=imports.reduce((total,row)=>total+JSON.parse(row.receipt).items.length,0);
  const pending = db.prepare("SELECT COUNT(*) n FROM orders WHERE created_at<? AND (status='reserved' OR billed_at>=?)").get(end,end).n;
  const currentDay=istClock().day;
  const analysis=new DemandAnalysisAgent(desk).run({asOf:day===currentDay?new Date():new Date(Date.parse(end)-1),observe:day===currentDay});
  return { analysis, day, timezone:'Asia/Kolkata', orders:orders.count, order_value:orders.value, packed:packed.count, billed_value:packed.value, pending, name_corrections:edits, stock_log_photos:imports.length, stock_log_items, shortages };
}
export function summaryText(facts) {
  return `${facts.day} · நாள் முடிவு அறிக்கை\nபுதிய ஆர்டர்கள்: ${facts.orders} · ₹${facts.order_value}\nபேக் செய்து பில் போட்டது: ${facts.packed} · ₹${facts.billed_value}\nபேக்கிங் நிலுவை: ${facts.pending}\nபெயர் திருத்தங்கள்: ${facts.name_corrections}\nஸ்டாக் லாக் படங்கள்: ${facts.stock_log_photos||0} · ${facts.stock_log_items||0} சரக்கு பதிவுகள்\n${facts.shortages.length ? 'கிடைக்காத பொருட்கள்:\n'+facts.shortages.map((row) => `${row.item}: ${row.qty} · ${row.retailers} கடைகள்`).join('\n') : 'கிடைக்காத பொருட்களுக்கான புதிய கோரிக்கைகள் இல்லை.'}\n\nசரக்கு திட்டமிடல் · 7 நாள் பகுப்பாய்வு\n${analysisTamil(facts.analysis)}`;
}
export function saveDailySummary(desk, day, now = new Date()) {
  const saved=desk.db.prepare('SELECT payload FROM daily_summaries WHERE day=?').get(day);
  if(saved)return JSON.parse(saved.payload);
  const facts = dailyFacts(desk,day), payload = { ...facts, text:summaryText(facts), delivery:'prototype_whatsapp_inbox' };
  desk.db.prepare('INSERT OR IGNORE INTO daily_summaries VALUES (?,?,?)').run(day,JSON.stringify(payload),now.toISOString());
  return JSON.parse(desk.db.prepare('SELECT payload FROM daily_summaries WHERE day=?').get(day).payload);
}
export function ownerMessages(desk) {
  return desk.db.prepare('SELECT * FROM daily_summaries ORDER BY day DESC LIMIT 60').all().map((row) => ({...JSON.parse(row.payload),created_at:row.created_at}));
}
export function runDueSummaries(desk, now = new Date()) {
  const clock = istClock(now), dueDay = clock.minutes >= 21*60 ? clock.day : nextDay(clock.day,-1);
  desk.db.prepare('INSERT OR IGNORE INTO summary_schedule VALUES (1,?)').run(clock.day);
  let day = desk.db.prepare('SELECT next_day FROM summary_schedule WHERE id=1').get().next_day;
  const generated = [];
  // Catch up missed days after restart; bound each tick without losing the saved cursor.
  for (let count=0; day<=dueDay && count<31; count++) {
    generated.push(saveDailySummary(desk,day,now)); day=nextDay(day);
    desk.db.prepare('UPDATE summary_schedule SET next_day=? WHERE id=1').run(day);
  }
  return generated;
}
