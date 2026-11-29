// Path B: Gemini Live (native speech-to-speech). The browser sends 16kHz PCM mic audio to this server; the server relays it
// to a Gemini Live WebSocket and streams 24kHz PCM replies back. The model's tool calls run through the SAME runTool gates as Path A.
// No npm dependency: uses Node 22's built-in WebSocket client. Browser <-> server uses plain HTTP (POST audio, SSE events).
import { TOOL_DECLARATIONS, newSession, startTurn, runTool, callerSaidGoodbye } from './tools.js';
import { SYSTEM_PROMPT } from './agent.js';

export const liveModel = () => process.env.GEMINI_LIVE_MODEL || 'gemini-3.1-flash-live-preview'; // verified with a real AI Studio key on Nov 27
const URL_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

export class LiveSession {
  // connect(url) must return a WebSocket-like object (tests pass a fake).
  constructor({ agent, retailerId, key, emit, initialText = null, connect = (u) => new WebSocket(u) }) {
    Object.assign(this, { agent, retailerId, emit, initialText });
    this.desk = agent.desk;
    this.runTool = agent.runTool?.bind(agent) || runTool;
    this.toolDeclarations = agent.toolDeclarations || TOOL_DECLARATIONS;
    this.s = newSession(retailerId);
    this.inBuf = ''; this.inputText = ''; this.inputArmed = false; this.inputRow = null; this.interrupted = false; this.incoming = Promise.resolve(); this.outBuf = ''; this.endAfterGoodbye = false; this.trace = []; this.ready = false; this.closed = false;
    this.ws = connect(`${URL_BASE}?key=${encodeURIComponent(key)}`);
    this.ws.onopen = () => this.send({ setup: {
      model: `models/${liveModel()}`,
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { languageCode: 'ta-IN' } },
      systemInstruction: { parts: [{ text: `${agent.systemPrompt || SYSTEM_PROMPT}\n\n${agent.context(retailerId)}` }] },
      tools: [{ functionDeclarations: this.toolDeclarations }],
      inputAudioTranscription: {}, outputAudioTranscription: {} } });
    this.ws.onmessage = (ev) => {
      const message = this.incoming.then(() => this.onMessage(ev.data));
      this.incoming = message.catch(() => { this.emit({ type: 'error', message: 'Could not process the live reply' }); });
      return message;
    };
    this.ws.onerror = () => { this.emit({ type: 'error', message: 'live connection error' }); };
    this.ws.onclose = (ev) => { this.closed = true; this.flush(); this.emit({ type: 'closed', reason: ev?.reason || '' }); };
  }
  send(o) { try { this.ws.send(JSON.stringify(o)); } catch { /* socket closed */ } }
  audio(buf) { if (this.ready && !this.closed) this.send({ realtimeInput: { audio: { data: Buffer.from(buf).toString('base64'), mimeType: 'audio/pcm;rate=16000' } } }); }
  // Transcription fragments from one utterance share a single confirmation turn.
  armGate() {
    if (!this.inBuf) return;
    this.inputText += this.inBuf;
    this.inBuf = '';
    const text = this.inputText.trim();
    if (!text) return;
    if (!this.inputArmed) {
      startTurn(this.s, text);
      this.inputRow = this.agent.log(this.retailerId, 'retailer', text);
      this.inputArmed = true;
    } else {
      this.s.lastUser = text;
      this.desk.db.prepare(`UPDATE ${this.agent.owner ? 'owner_transcripts' : 'call_transcripts'} SET text=? WHERE id=?`).run(text, this.inputRow);
    }
  }
  resetInput() {
    this.inBuf = '';
    this.inputText = '';
    this.inputArmed = false;
    this.inputRow = null;
  }
  flush() { if (this.outBuf.trim()) this.agent.log(this.retailerId, 'desk', this.outBuf.trim()); this.outBuf = ''; }
  async onMessage(raw) {
    // Gemini sends JSON in binary frames; Node's WebSocket delivers those as Blob.
    if (typeof raw !== 'string') raw = typeof raw.text === 'function' ? await raw.text() : Buffer.from(raw).toString('utf8');
    if (this.closed) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.setupComplete) { this.ready = true; this.emit({type:'ready'}); if(this.initialText) this.send({clientContent:{turns:[{role:'user',parts:[{text:this.initialText}]}],turnComplete:true}}); return; }
    const sc = m.serverContent;
    if (sc) {
      if (sc.interrupted) {
        this.flush();
        const pending = this.inBuf;
        this.resetInput();
        this.inBuf = pending;
        this.interrupted = true;
        this.emit({ type: 'interrupted' });
      }
      if (sc.inputTranscription?.text) {
        this.inBuf += sc.inputTranscription.text;
        this.emit({ type: 'retailer_text', text: (this.inputText + this.inBuf).trim() });
      }
      if (sc.outputTranscription?.text) { this.armGate(); this.outBuf += sc.outputTranscription.text; this.emit({ type: 'desk_text', text: this.outBuf }); }
      for (const p of sc.modelTurn?.parts || []) if (p.inlineData?.data) { this.armGate(); this.emit({ type: 'audio', data: p.inlineData.data, mime: p.inlineData.mimeType }); }
      if (sc.turnComplete) {
        this.armGate();
        this.flush();
        if (!this.interrupted && !this.s.ended && callerSaidGoodbye(this.s.lastUser)) {
          this.runTool(this.desk, this.s, 'end_call', {}, this.trace);
          this.endAfterGoodbye = true;
          this.emit({ type: 'trace', trace: this.trace.splice(0) });
        }
        if (!this.interrupted) this.resetInput();
        this.interrupted = false;
        this.emit({ type: 'turn_complete' });
        if (this.endAfterGoodbye) { this.emit({ type: 'call_ended' }); this.close(); }
      }
    }
    if (m.toolCall) {
      this.armGate();
      const responses = [];
      for (const fc of m.toolCall.functionCalls || []) {
        this.trace.push({ who: 'ai', text: `AI asked the desk: ${fc.name}(${JSON.stringify(fc.args || {})})` });
        const result = this.runTool(this.desk, this.s, fc.name, fc.args || {}, this.trace);
        responses.push({ id: fc.id, name: fc.name, response: result });
      }
      this.emit({ type: 'trace', trace: this.trace.splice(0) });
      this.send({ toolResponse: { functionResponses: responses } });
      if (this.s.ended) { this.endAfterGoodbye = true; setTimeout(() => { if (!this.closed) { this.emit({ type: 'call_ended' }); this.close(); } }, 10000).unref?.(); } // close after the goodbye turn completes (10 s fallback)
    }
  }
  close() { this.s.pending = null; this.s.pendingOwner = null; this.s.ended = true; this.closed = true; try { this.ws.close(); } catch { /* already closed */ } }
}

// Registry of live sessions and their SSE listeners (one active session per browser tab, keyed by id).
export class LiveHub {
  constructor(agent, key, connect, prefix = 'live') { Object.assign(this, { agent, key, connect, prefix }); this.sessions = new Map(); this.n = 0; }
  start(retailerId, initialText = null) {
    if (!this.agent.owner && !this.agent.desk.retailers().some((r) => r.id === retailerId)) throw new Error('Unknown retailer');
    const id = `${this.prefix}${++this.n}`;
    const entry = { listeners: new Set(), queue: [] };
    const emit = (e) => { if (!entry.listeners.size) entry.queue.push(e); for (const l of entry.listeners) l(e); if (entry.queue.length > 500) entry.queue.shift(); };
    entry.session = new LiveSession({ agent: this.agent, retailerId, key: this.key(), emit, initialText, connect: this.connect });
    this.sessions.set(id, entry);
    return id;
  }
  reset() { for (const id of this.sessions.keys()) this.stop(id); }
  get(id) { return this.sessions.get(id); }
  stop(id) { this.get(id)?.session.close(); this.sessions.delete(id); }
}
