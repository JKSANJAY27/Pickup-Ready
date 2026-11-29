import { DemandAnalysisAgent } from './analysis.js';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { Desk, SHOP_CONTACT } from './desk.js';
import { Agent } from './agent.js';
import { LiveHub, liveModel } from './live.js';
import { OwnerVoiceAgent } from './owner-voice.js';
import { dailyFacts, istClock, ownerMessages, runDueSummaries, saveDailySummary } from './daily-summary.js';
import {extractStockLog,uploadStockLog,listStockLogs,getStockLog,stockLogPhoto,refreshStockLog,commitStockLog} from './stock-log.js';
import { geminiClient, keySet, textModel } from './llm.js';

const PUBLIC = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

export function createApp(db = openDb(), llm = geminiClient, hasKey = keySet, connect = undefined, extractLog = extractStockLog) {
  const desk = new Desk(db);
  const agent = new Agent(desk, llm);
  const hub = new LiveHub(agent, () => process.env.GEMINI_API_KEY, connect);
  const ownerHub = new LiveHub(new OwnerVoiceAgent(desk), () => process.env.GEMINI_API_KEY, connect, 'owner-');
  const sessionHub = (id) => String(id || '').startsWith('owner-') ? ownerHub : hub;
  const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  const body = (req) => new Promise((ok) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => { try { ok(JSON.parse(d || '{}')); } catch { ok({}); } }); });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const path = url.pathname;
    try {
      if (path === '/api/health') return json(res, 200, { status: 'ok' });
      if (path === '/api/config') return json(res, 200, { shop: SHOP_CONTACT, live_ai: hasKey(), live_model: hasKey() ? liveModel() : null, model: hasKey() ? textModel() : null, ai_note: hasKey() ? 'Live AI on' : 'GEMINI_API_KEY key not set: the Call tab needs a key' });
      if (path === '/api/state') return json(res, 200, { products: desk.products(), retailers: desk.retailers(), orders: desk.orders() });
      if ((path === '/api/messages' || path === '/api/calls') && req.method === 'GET') {
        const retailerId = Number(url.searchParams.get('retailer_id'));
        if (!desk.retailers().some((retailer) => retailer.id === retailerId)) return json(res, 400, { error: 'valid retailer_id required' });
        return json(res, 200, path === '/api/messages' ? desk.messages(retailerId) : desk.calls(retailerId));
      }
      if (path === '/api/calls' && req.method === 'POST') {
        const b = await body(req);
        const call = desk.startCall(Number(b.retailer_id), b.mode);
        return call ? json(res, 201, call) : json(res, 400, { error: 'valid retailer_id and call mode required' });
      }
      const callEnd = path.match(/^\/api\/calls\/(\d+)\/end$/);
      if (callEnd && req.method === 'POST') {
        const b = await body(req);
        const call = desk.endCall(Number(callEnd[1]), b.status);
        return call ? json(res, 200, call) : json(res, 400, { error: 'invalid call or status' });
      }
      if (path === '/api/agent/turn' && req.method === 'POST') {
        if (!hasKey()) return json(res, 503, { error: 'key_not_set', message: 'GEMINI_API_KEY key not set' });
        const b = await body(req);
        try { return json(res, 200, await agent.turn(Number(b.retailer_id), String(b.text || ''))); } catch (e) { if (e.status === 429) res.setHeader('retry-after', e.retryAfter || '60'); return json(res, e.status === 429 ? 429 : 502, { error: e.status === 429 ? 'rate_limited' : 'ai_error', message: String(e.message || e), order_id: e.order_id || null }); }
      }
      if (path === '/api/agent/stop' && req.method === 'POST') { const b = await body(req); agent.endCall(Number(b.retailer_id)); return json(res, 200, { ended: true }); }
      if(path==='/api/owner/stock-logs' && req.method==='GET') return json(res,200,listStockLogs(desk));
      if(path==='/api/owner/stock-logs' && req.method==='POST') {
        if(!hasKey())return json(res,503,{error:'key_not_set',message:'GEMINI_API_KEY is required to read stock-log photos.'});
        try {
          const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size<=9*1024*1024)chunks.push(chunk);}if(size>9*1024*1024){const error=new Error('Photo upload is too large. Choose a photo under 6 MB.');error.status=413;throw error;}
          let input;try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{const error=new Error('Invalid photo upload.');error.status=400;throw error;}
          return json(res,200,await uploadStockLog(desk,input,extractLog));
        }catch(error){return json(res,error.status||502,{error:error.message});}
      }
      const stockLogRoute=path.match(/^\/api\/owner\/stock-logs\/(\d+)(?:\/(photo|confirm|refresh|retry))?$/);
      if(stockLogRoute){
        const id=Number(stockLogRoute[1]),action=stockLogRoute[2];
        try{
          if(action==='photo' && req.method==='GET'){const photo=stockLogPhoto(desk,id);res.writeHead(200,{'content-type':photo.mime,'cache-control':'private, max-age=3600','x-content-type-options':'nosniff'});return res.end(Buffer.from(photo.image));}
          if(action==='retry' && req.method==='POST'){if(!hasKey())return json(res,503,{error:'key_not_set',message:'Set GEMINI_API_KEY to read stock photos.'});const old=stockLogPhoto(desk,id);return json(res,200,await uploadStockLog(desk,{filename:old.filename,mime:old.mime,data:Buffer.from(old.image).toString('base64')},extractLog));}
          if(action==='confirm' && req.method==='POST')return json(res,200,commitStockLog(desk,id,await body(req)));
          if(action==='refresh' && req.method==='POST')return json(res,200,refreshStockLog(desk,id));
          if(!action && req.method==='GET')return json(res,200,getStockLog(desk,id));
          return json(res,405,{error:'Method not allowed'});
        }catch(error){return json(res,error.status||500,{error:error.message});}
      }
      if(path==='/api/owner/analysis' && req.method==='GET')return json(res,200,new DemandAnalysisAgent(desk).run());
      if (path === '/api/owner/profile') return json(res,200,db.prepare('SELECT shop_name,phone,inventory_ready FROM owner_profile WHERE id=1').get()||null);
      if(path==='/api/owner/calls' && req.method==='GET') return json(res,200,db.prepare('SELECT * FROM owner_calls ORDER BY id DESC').all());
      if(path==='/api/owner/calls' && req.method==='POST') {
        const result=db.prepare("INSERT INTO owner_calls(status,started_at) VALUES ('active',?)").run(new Date().toISOString());
        return json(res,201,db.prepare('SELECT * FROM owner_calls WHERE id=?').get(result.lastInsertRowid));
      }
      const ownerEnd=path.match(/^\/api\/owner\/calls\/(\d+)\/end$/);
      if(ownerEnd && req.method==='POST') {
        const input=await body(req), id=Number(ownerEnd[1]);
        const call=db.prepare('SELECT * FROM owner_calls WHERE id=?').get(id);
        if(!call || !['completed','interrupted','failed'].includes(input.status)) return json(res,400,{error:'Invalid owner call or status'});
        if(call.status==='active') db.prepare('UPDATE owner_calls SET status=?,ended_at=?,duration_seconds=? WHERE id=?').run(input.status,new Date().toISOString(),Math.max(0,Math.floor((Date.now()-Date.parse(call.started_at))/1000)),id);
        return json(res,200,db.prepare('SELECT * FROM owner_calls WHERE id=?').get(id));
      }
      if (path === '/api/owner/live/start' && req.method === 'POST') {
        if (!hasKey()) return json(res, 503, {error:'key_not_set',message:'GEMINI_API_KEY key not set'});
        const input = await body(req);
        return json(res,200,{session:ownerHub.start(0,input.read_analysis === true ? 'Run get_demand_insights and explain the top three purchase recommendations and their evidence in short Tamil. State that these are estimates and do not make changes.' : input.read_report === true ? 'Read the latest saved end-of-day WhatsApp report aloud in short Tamil. Use get_daily_report with saved=true. If none exists, explain the 9 PM IST schedule and read today’s live preview instead. Do not make any changes.' : null)});
      }
      if (path === '/api/owner/messages' && req.method === 'GET') { runDueSummaries(desk); return json(res,200,ownerMessages(desk)); }
      if (path === '/api/owner/daily-preview' && req.method === 'GET') return json(res,200,dailyFacts(desk,istClock().day));
      if (path === '/api/owner/daily-summary' && req.method === 'POST') return json(res,200,saveDailySummary(desk,istClock().day));
      if (path === '/api/owner/transcripts') return json(res,200,db.prepare('SELECT * FROM owner_transcripts ORDER BY id DESC LIMIT 100').all());
      if (path === '/api/live/start' && req.method === 'POST') {
        if (!hasKey()) return json(res, 503, { error: 'key_not_set', message: 'GEMINI_API_KEY key not set' });
        const b = await body(req);
        return json(res, 200, { session: hub.start(Number(b.retailer_id)) });
      }
      if (path === '/api/live/events') {
        const e = sessionHub(url.searchParams.get('session')).get(url.searchParams.get('session'));
        if (!e) return json(res, 404, { error: 'no_session' });
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        const send = (ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`);
        e.queue.splice(0).forEach(send); e.listeners.add(send);
        return void req.on('close', () => { e.listeners.delete(send); if (!e.listeners.size) sessionHub(url.searchParams.get('session')).stop(url.searchParams.get('session')); });
      }
      if (path === '/api/live/audio' && req.method === 'POST') {
        const e = sessionHub(url.searchParams.get('session')).get(url.searchParams.get('session'));
        const chunks = []; for await (const c of req) chunks.push(c);
        if (!e) return json(res, 404, { error: 'no_session' });
        e.session.audio(Buffer.concat(chunks)); return json(res, 200, { ok: true });
      }
      if (path === '/api/live/stop' && req.method === 'POST') { sessionHub(url.searchParams.get('session')).stop(url.searchParams.get('session')); return json(res, 200, { ok: true }); }
      if (path === '/api/transcripts') return json(res, 200, agent.transcripts());
      if (path === '/api/orders') return json(res, 200, desk.orders());
      let m;
      if ((m = path.match(/^\/api\/orders\/(\d+)\/add$/)) && req.method === 'POST') { const b = await body(req); return json(res, 200, await desk.addToOrder(Number(m[1]), String(b.text || ''))); }
      if ((m = path.match(/^\/api\/orders\/(\d+)\/pack$/)) && req.method === 'POST') { const r = desk.pack(Number(m[1])); return r ? json(res, 200, r) : json(res, 409, { error: 'not open' }); }
      const productNames = path.match(/^\/api\/products\/(\d+)\/names$/);
      if (productNames && req.method === 'POST') {
        try { return json(res, 200, desk.updateProductNames(Number(productNames[1]), await body(req))); }
        catch (error) { return json(res, 400, { error: error.message }); }
      }
      if (path === '/api/memory/correct' && req.method === 'POST') {
        const input = await body(req);
        try { return json(res, 200, desk.correctRetailerWord(Number(input.retailer_id), input.term, Number(input.product_id))); }
        catch (error) { return json(res, 400, { error: error.message }); }
      }
      if (path === '/api/name-edits') return json(res, 200, desk.db.prepare('SELECT * FROM name_edits ORDER BY id DESC LIMIT 50').all());
      if (path === '/api/memory') return json(res, 200, desk.memory());
      if (path === '/api/reset' && req.method === 'POST') { hub.reset(); ownerHub.reset(); agent.reset(); desk.reset(); return json(res, 200, { ok: true }); }
      if (path === '/api/restock' && req.method === 'POST') { const b = await body(req); const r = desk.restock(Number(b.product_id), Number(b.qty)); return r ? json(res, 200, r) : json(res, 400, { error: 'bad request' }); }
      if (path === '/api/notifications') return json(res, 200, desk.notifications());
      if (path === '/api/owner') return json(res, 200, { ...desk.owner(), answer: desk.ownerAnswer(), insights: desk.insights() });
      if (path.startsWith('/api/')) return json(res, 404, { error: 'not found' });
      const file = normalize(path === '/' ? '/index.html' : path).replace(/^(\.\.[/\\])+/, '');
      const full = join(PUBLIC, file);
      if (!full.startsWith(PUBLIC) || !existsSync(full)) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'content-type': TYPES[extname(full)] || 'application/octet-stream' });
      res.end(readFileSync(full));
    } catch (e) { json(res, 500, { error: String(e.message || e) }); }
  });
  let dailyTimer;
  server.on('listening', () => {
    const tick = () => { try { runDueSummaries(desk); } catch (error) { console.error('Daily report failed:', error.message); } };
    tick(); dailyTimer=setInterval(tick,60000); dailyTimer.unref();
  });
  server.on('close', () => { clearInterval(dailyTimer); hub.reset(); ownerHub.reset(); });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, '0.0.0.0', () => console.log(`Pickup Ready listening on :${port}`));
}
