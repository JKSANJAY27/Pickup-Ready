const $ = (selector) => document.querySelector(selector);
const icons = {
  whatsapp:'<path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20.5l1.6-4.8a8.5 8.5 0 1 1 15.9-4.2Z"/><path d="m8 7 2 3-1 1q1.5 3 4.5 4l1-1 2 1q-1 3-4 1Q6 13 7 9Z"/>',

  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  camera:'<path d="M4 6h4l2-3h4l2 3h4a2 2 0 0 1 2 2v11H2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="12" r="4"/>',
  video:'<rect x="2" y="5" width="14" height="14" rx="4"/><path d="m16 10 6-4v12l-6-4"/>',
  sticker:'<path d="M14 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8l-7 7Z"/><path d="M14 21v-4a3 3 0 0 1 3-3h4"/>',
  store:'<path d="M3 9 5 3h14l2 6M4 12v9h16v-9M9 21v-7h6v7"/><path d="M3 9v1a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9H3Z"/>',
  updates:'<path d="M12 3a9 9 0 1 1-8 5M4 3v5h5"/><circle cx="12" cy="12" r="4"/>',
  users:'<circle cx="12" cy="8" r="3"/><path d="M6 21v-3a6 6 0 0 1 12 0v3M5 5a3 3 0 0 0 0 6M19 5a3 3 0 0 1 0 6M2 20v-4a3 3 0 0 1 3-3M22 20v-4a3 3 0 0 0-3-3"/>',
  'wa-chat':'<path d="M21 11a8 8 0 0 1-8 8H8l-5 3 1-7a8 8 0 1 1 17-4Z"/><path d="M8 9h8M8 13h5"/>',
  settings:'<path d="m9 3 1-2h4l1 2 3 2 3 1 1 4-2 2v3l1 3-3 3-3-1h-3l-2 2-4-1-1-3-2-3-2-1v-4l2-1 2-3 1-3 3 1Z" transform="translate(1 1) scale(.9)"/><circle cx="12" cy="12" r="3"/>',

  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2Z"/>',
  bag: '<path d="M5 7h14l1 14H4L5 7Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="m9 14 2 2 4-4"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/><path d="M8 11h8M8 14h5"/>',
  'chevron-left': '<path d="m14 18-6-6 6-6"/>',
  signal: '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M5 10h10v4H5Z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
  speaker: '<path d="m11 5-6 4H2v6h3l6 4V5ZM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>',
  captions: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M7 10H6a2 2 0 0 0 0 4h1M17 10h-1a2 2 0 0 0 0 4h1"/>',
  send: '<path d="m22 2-7 20-4-9L2 9 22 2ZM22 2 11 13"/>',
  delete: '<path d="M21 4H8l-6 8 6 8h13V4Z"/><path d="m11 9 6 6M17 9l-6 6"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 7a7 7 0 0 1 11.6-2L20 8M4 16l2.3 3A7 7 0 0 0 18 17"/>',
  receipt: '<path d="M5 2v20l3-2 4 2 4-2 3 2V2l-3 2-4-2-4 2-3-2ZM9 9h6M9 13h6"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || ''}</svg>`;
function mountIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((element) => { element.innerHTML = icon(element.dataset.icon); });
}
const esc = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const money = (amount) => `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const timeOf = (date) => new Date(date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const dayOf = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const durationOf = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
async function api(path, body) {
  const response = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.message || data.error || 'Could not complete the request'), { status: response.status, order_id: data.order_id });
  return data;
}
function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The phone works when storage is unavailable. */ }
}

let config = { live_ai: false, shop: { name: 'Pickup Ready Wholesale', number: '+91 00000 04242' } };
let retailerId = 1, retailers = [], messages = [], screen = 'home', workspace = 'call';
let activeCall = null, callGeneration = 0, sending = false, recognition = null, speaking = false;
let ownerVoiceActive = false, ownerVoiceVersion = 0, ownerCallId = null, ownerCallStarted = null, ownerCallTimer = null;
let stockReview = null, ownerChatVersion = 0;
let nameRecognition = null, catalogProducts = [];
let tamilVoice = null, notificationTimer, messageRequest = 0, historyRequest = 0;
let readIds = new Set();
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

function showWorkspace(name) {
  nameRecognition?.abort();
  if (name !== 'owner' && ownerVoiceActive) stopOwnerVoice();
  workspace = name;
  window.scrollTo(0, 0);
  $('#prototype-choice').hidden = true;
  $('.workspace-nav').hidden = false;
  ['call', 'packer', 'owner'].forEach((tab) => { $('#' + tab).hidden = tab !== name; });
  document.querySelectorAll('[data-workspace]').forEach((button) => button.classList.toggle('selected', button.dataset.workspace === name));
  if (name === 'packer') loadOrders().catch(showError);
  if (name === 'owner') loadOwner().catch(showError);
}
function showScreen(name) {
  if (name === 'phone' && activeCall) name = 'active';
  screen = name;
  document.querySelectorAll('.phone-screen').forEach((view) => { view.hidden = view.id !== 'screen-' + name; });
  $('#ongoing-call').hidden = !activeCall || name === 'active';
  if (name === 'phone') loadCalls().catch(showError);
  if (name === 'inbox' || name === 'chat') refreshMessages(false).catch(showError);
  if (name === 'chat') {
    markMessagesRead();
    requestAnimationFrame(() => { $('#message-thread').scrollTop = $('#message-thread').scrollHeight; });
  }
}
function updateClock() {
  const date = new Date();
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
  $('#device-time').textContent = time;
  $('#home-time').textContent = time;
  $('#home-date').textContent = date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
}
function setCallStatus(text, talking = false) {
  $('#call-status').textContent = text;
  $('#call-wave').classList.toggle('talking', talking);
}
function showError(error) {
  const message = error.status === 429 ? 'Gemini is busy. Wait a minute and try again.' : error.message || String(error);
  if (activeCall) $('#call-error').textContent = message;
  else notify(message, 'Please try again.', false);
}
function notify(title, subtitle, isMessage = true) {
  clearTimeout(notificationTimer);
  $('#phone-notification').hidden = true;
  $('#desktop-notification').hidden = true;
  const target = workspace === 'call' ? $('#phone-notification') : $('#desktop-notification');
  target.innerHTML = `${icon(isMessage ? 'chat' : 'phone')}<div><strong>${esc(title)}</strong><p>${esc(subtitle)}</p></div>`;
  target.hidden = false;
  target.onclick = () => {
    target.hidden = true;
    if (isMessage) { showWorkspace('call'); showScreen('chat'); }
  };
  notificationTimer = setTimeout(() => { target.hidden = true; }, 7000);
}

function updateUnread() {
  const unread = messages.filter((message) => !readIds.has(message.id)).length;
  for (const id of ['home-unread', 'inbox-unread']) {
    $('#' + id).hidden = unread === 0;
    $('#' + id).textContent = unread > 9 ? '9+' : unread;
  }
  filterWaChats($('#screen-inbox'));
}
function markMessagesRead() {
  messages.forEach((message) => readIds.add(message.id));
  saveLocal(`pickup-ready:read:${retailerId}`, [...readIds]);
  updateUnread();
}
function renderMessages() {
  const latest = messages.at(-1);
  $('#chat-preview-text').textContent = latest ? latest.type === 'bill' ? `Bill #${latest.order_id} · ${money(latest.total)} · Pickup OTP inside` : latest.message : 'Bills arrive here after packing.';
  $('#chat-preview-time').textContent = latest ? timeOf(latest.created_at) : '';
  filterWaChats($('#screen-inbox'));
  let previousDay;
  $('#message-thread').innerHTML = messages.length ? messages.map((message) => {
    const date = dayOf(message.created_at);
    const dateHeader = date !== previousDay ? `<p class="message-date">${esc(date)}</p>` : '';
    previousDay = date;
    if (message.type === 'bill') {
      return `${dateHeader}<article class="shop-message bill-card" data-message-id="${esc(message.id)}"><div class="message-label">${icon('receipt')}YOUR ORDER IS PACKED</div><h3>Bill #${message.order_id}</h3><p class="bill-subtitle">Pickup Ready Wholesale</p><div class="bill-lines">${message.lines.map((line) => `<div class="bill-line"><span>${line.qty} × ${esc(line.name)}</span><strong>${money(line.qty * line.price)}</strong></div>`).join('')}</div><div class="bill-total"><span>Total</span><strong>${money(message.total)}</strong></div><div class="otp-box"><span>PICKUP OTP</span><div class="otp-code">${esc(message.pickup_code)}</div><small>Show this code at the shop counter.</small></div><div class="message-time">${timeOf(message.created_at)}</div></article>`;
    }
    return `${dateHeader}<article class="shop-message stock-message"><div class="message-label">${icon('bag')}BACK IN STOCK</div><p>${esc(message.message)}</p><div class="message-time">${timeOf(message.created_at)}</div></article>`;
  }).join('') : '<p class="wa-chat-notice">Your bill and pickup code will arrive here when the shop finishes packing. Call the shop to place an order.</p>';
  updateUnread();
}
async function refreshMessages(announce = true) {
  const request = ++messageRequest;
  const currentRetailer = retailerId;
  const next = await api(`/api/messages?retailer_id=${currentRetailer}`);
  if (currentRetailer !== retailerId || request !== messageRequest) return;
  const previousIds = new Set(messages.map((message) => message.id));
  const incoming = next.filter((message) => !previousIds.has(message.id));
  const thread = $('#message-thread');
  const atBottom = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 70;
  messages = next;
  renderMessages();
  if (screen === 'chat' && workspace === 'call') {
    markMessagesRead();
    if (atBottom || incoming.length) thread.scrollTop = thread.scrollHeight;
  }
  if (announce && incoming.length && !(workspace === 'call' && screen === 'chat')) {
    const message = incoming.at(-1);
    notify(config.shop.name, message.type === 'bill' ? `Bill #${message.order_id} · ${money(message.total)}. Open WhatsApp for your pickup OTP.` : message.message);
  }
}
async function loadCalls() {
  const request = ++historyRequest, currentRetailer = retailerId;
  const calls = await api(`/api/calls?retailer_id=${currentRetailer}`);
  if (request !== historyRequest || currentRetailer !== retailerId) return;
  $('#call-history').innerHTML = calls.length ? calls.map((call) => `<button class="call-entry" data-redial aria-label="Call shop again"><span class="call-entry-icon">${icon('phone')}</span><span class="call-entry-copy"><strong>${esc(config.shop.name)}</strong><small>${call.status === 'active' ? 'In progress' : call.status === 'failed' ? 'Failed call' : call.status === 'interrupted' ? 'Interrupted' : `Outgoing · ${durationOf(call.duration_seconds)}`} · ${call.mode === 'text' ? 'Typed demo' : 'Voice'}</small></span><time>${timeOf(call.started_at)}<br>${dayOf(call.started_at)}</time></button>`).join('') : '<p class="empty-state">No calls yet.<br>Tap your shop above to place an order.</p>';
  document.querySelectorAll('[data-redial]').forEach((button) => { button.onclick = () => startCall(); });
}

function renderTrace(steps = []) {
  for (const step of steps) {
    const row = document.createElement('div');
    row.className = 'trace-step';
    const label = document.createElement('strong');
    label.textContent = step.who === 'ai' ? 'AI asks' : 'Desk checks';
    const text = document.createElement('span');
    text.textContent = step.text;
    row.append(label, text);
    $('#trace').append(row);
  }
}
async function loadMemory() {
  const memory = await api('/api/memory');
  const retailer = retailers.find((item) => item.id === retailerId)?.name;
  const rows = [...memory.vocab.filter((word) => word.retailer === retailer).map((word) => `“${word.term}” means ${word.product}`), ...memory.brands.filter((brand) => brand.retailer === retailer).map((brand) => `${brand.category}: ${brand.product}`)];
  $('#memory').innerHTML = rows.length ? rows.map((row) => `<div class="memory-row">${esc(row)}</div>`).join('') : '<p>No words or brands remembered yet.</p>';
}
function addCaption(role, text, streaming = false) {
  $('#call-captions .caption-placeholder')?.remove();
  let row = streaming ? $('#call-captions').querySelector(`[data-stream="${role}"]`) : null;
  if (!row) {
    row = document.createElement('div');
    row.className = 'caption-turn ' + (role === 'retailer' ? 'caller' : 'shop');
    if (streaming) row.dataset.stream = role;
    const label = document.createElement('small');
    label.textContent = role === 'retailer' ? 'நீங்கள்' : 'கடை';
    row.append(label, document.createElement('p'));
    $('#call-captions').append(row);
  }
  row.querySelector('p').textContent = text;
  $('#call-captions').scrollTop = $('#call-captions').scrollHeight;
}
function clearStreamingCaptions() {
  $('#call-captions').querySelectorAll('[data-stream]').forEach((row) => delete row.dataset.stream);
}
function updateCallTimer() {
  if (!activeCall) return;
  const seconds = Math.floor((Date.now() - activeCall.started) / 1000);
  $('#call-timer').textContent = durationOf(seconds);
  $('#banner-timer').textContent = durationOf(seconds);
}
function stopSpeech() {
  speaking = false;
  window.speechSynthesis?.cancel();
}
async function speakReply(sentences, generation) {
  if (!tamilVoice || !window.speechSynthesis || !activeCall?.speaker) return;
  speaking = true;
  recognition?.abort();
  setCallStatus('Shop is speaking', true);
  for (const sentence of sentences) {
    if (!activeCall || generation !== callGeneration || !activeCall.speaker) break;
    await new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.voice = tamilVoice;
      utterance.lang = 'ta-IN';
      utterance.onend = resolve;
      utterance.onerror = resolve;
      speechSynthesis.speak(utterance);
    });
  }
  speaking = false;
}
function listen() {
  if (!activeCall || activeCall.mode !== 'browser' || activeCall.muted || sending || speaking || !SpeechRecognition) return;
  const generation = callGeneration;
  const recorder = new SpeechRecognition();
  recognition = recorder;
  recorder.lang = 'ta-IN';
  recorder.continuous = false;
  recorder.interimResults = false;
  recorder.onresult = (event) => { if (generation === callGeneration) sendAgent(event.results[0][0].transcript); };
  recorder.onerror = (event) => {
    if (generation !== callGeneration || ['no-speech', 'aborted'].includes(event.error)) return;
    $('#call-error').textContent = 'Microphone unavailable. End this call and choose Typed conversation demo in Demo controls.';
    activeCall.muted = true;
    updateCallControls();
  };
  recorder.onend = () => { if (generation === callGeneration && !sending && !speaking && !activeCall?.muted) setTimeout(listen, 250); };
  try { recorder.start(); setCallStatus('Connected · Speak in Tamil'); } catch { /* A recognition session is already ending. */ }
}
function updateCallControls() {
  if (!activeCall) return;
  $('#retailer').disabled = true;
  $('#call-mode').disabled = true;
  $('#call-mute').disabled = activeCall.mode === 'text';
  $('#call-mute').classList.toggle('control-on', activeCall.muted);
  $('#call-mute').setAttribute('aria-pressed', String(activeCall.muted));
  $('#mute-label').textContent = activeCall.muted ? 'Unmute' : 'Mute';
  $('#call-speaker').classList.toggle('control-on', activeCall.speaker);
  $('#call-speaker').setAttribute('aria-pressed', String(activeCall.speaker));
  $('#call-compose').hidden = activeCall.mode !== 'text';
  $('#call-caption-toggle').disabled = activeCall.mode === 'text';
  $('#call-mode-label').textContent = activeCall.mode === 'text' ? 'Typed conversation · demo' : activeCall.mode === 'browser' ? 'Browser voice · Tamil' : 'Live voice · Tamil';
}
async function startCall(number = config.shop.number) {
  if (ownerVoiceActive) await stopOwnerVoice();
  if (activeCall) { showScreen('active'); return; }
  const digits = String(number).replace(/\D/g, '');
  const shopDigits = config.shop.number.replace(/\D/g, '');
  if (digits !== shopDigits && digits !== shopDigits.slice(-10)) {
    $('#dial-error').textContent = 'Dial the demo shop number shown above.';
    return;
  }
  if (!config.live_ai) { showError(new Error('Gemini key not set. Add GEMINI_API_KEY to enable calls.')); return; }
  const mode = $('#call-mode').value;
  if (mode === 'browser' && !SpeechRecognition) { showError(new Error('Use Chrome for browser voice, or choose Typed conversation demo.')); return; }
  const generation = ++callGeneration;
  activeCall = { id: null, retailerId, mode, started: Date.now(), muted: false, speaker: true, timer: null };
  $('#call-captions').innerHTML = `<p class="caption-placeholder">${mode === 'text' ? 'கீழே உங்கள் ஆர்டரை எழுதுங்கள்.' : 'தமிழில் உங்கள் ஆர்டரை சொல்லுங்கள்.'}</p>`;
  $('#call-error').textContent = '';
  $('#call-text').value = '';
  $('#call-captions').hidden = false;
  $('#call-caption-toggle').classList.add('control-on');
  $('#call-caption-toggle').setAttribute('aria-pressed', 'true');
  $('#trace').textContent = '';
  updateCallControls();
  showWorkspace('call');
  showScreen('active');
  setCallStatus('Calling…');
  updateCallTimer();
  try {
    await api('/api/agent/stop', { retailer_id: retailerId });
    const record = await api('/api/calls', { retailer_id: retailerId, mode });
    if (!activeCall || generation !== callGeneration) { await api(`/api/calls/${record.id}/end`, { status: 'interrupted' }); return; }
    activeCall.id = record.id;
    try { sessionStorage.setItem('pickup-ready:active-call', String(record.id)); } catch {}
    activeCall.timer = setInterval(updateCallTimer, 1000);
    if (mode === 'live') {
      await window.startLive(retailerId, (event) => handleLiveEvent(event, generation));
      if (!activeCall || generation !== callGeneration) await window.stopLive();
    } else {
      setCallStatus(mode === 'text' ? 'Connected · Typed demo' : 'Connected · Speak in Tamil');
      if (mode === 'browser') listen();
      else $('#call-text').focus();
    }
  } catch (error) {
    if (generation !== callGeneration) return;
    await finishCall('failed');
    notify('Call could not connect', error.message + '. You can choose a typed demo in Demo controls.', false);
  }
}
function handleLiveEvent(event, generation) {
  if (!activeCall || generation !== callGeneration) return;
  if (event.type === 'ready') setCallStatus('Connected · Speak in Tamil');
  if (event.type === 'retailer_text') { addCaption('retailer', event.text, true); setCallStatus('Listening…'); }
  if (event.type === 'desk_text') { addCaption('desk', event.text, true); setCallStatus('Shop is speaking', true); }
  if (event.type === 'turn_complete') { clearStreamingCaptions(); setCallStatus('Your turn · Speak in Tamil'); }
  if (event.type === 'interrupted') { clearStreamingCaptions(); setCallStatus('Listening…'); }
  if (event.type === 'trace') { renderTrace(event.trace); loadMemory().catch(() => {}); }
  if (event.type === 'call_ended') {
    activeCall.ending = true;
    setCallStatus('Call ending…');
    setTimeout(() => { if (generation === callGeneration) finishCall(); }, window.liveDrainMs() + 250);
  }
  if ((event.type === 'error' || event.type === 'closed') && !activeCall.ending) {
    finishCall(event.type === 'error' ? 'failed' : 'completed').then(() => {
      if (event.type === 'error') notify('Call interrupted', event.message || 'Try calling the shop again.', false);
    });
  }
}
async function sendAgent(text) {
  text = text.trim();
  if (!text || sending || !activeCall || activeCall.mode === 'live') return;
  const generation = callGeneration, callerId = activeCall.retailerId;
  sending = true;
  $('#call-send').disabled = true;
  $('#call-error').textContent = '';
  stopSpeech();
  addCaption('retailer', text);
  setCallStatus('Shop is checking your order…', true);
  try {
    const result = await api('/api/agent/turn', { retailer_id: callerId, text });
    if (!activeCall || generation !== callGeneration) return;
    addCaption('desk', result.reply);
    renderTrace(result.trace);
    loadMemory().catch(() => {});
    await speakReply(result.sentences, generation);
    if (!activeCall || generation !== callGeneration) return;
    if (result.ended) await finishCall();
    else { setCallStatus(activeCall.mode === 'text' ? 'Connected · Typed demo' : 'Your turn · Speak in Tamil'); }
  } catch (error) {
    if (generation === callGeneration) {
      if (error.order_id) {
        $('#call-error').textContent = `Order #${error.order_id} is reserved. The AI reply was unavailable. Your order is in the packing queue.`;
        setCallStatus('Order reserved');
        return;
      }
      $('#call-error').textContent = error.status === 429 ? 'சேவை பிஸியாக உள்ளது. ஒரு நிமிடம் கழித்து மீண்டும் அனுப்புங்கள்.' : 'Could not reach the shop. Please try again.';
      setCallStatus('Call connected · Please retry');
    }
  } finally {
    if (generation === callGeneration) {
      sending = false;
      $('#call-send').disabled = false;
      if (activeCall) { listen(); if (activeCall.mode === 'text') $('#call-text').focus(); }
    }
  }
}
async function finishCall(status = 'completed') {
  const call = activeCall;
  if (!call) return;
  activeCall = null;
  sending = false;
  $('#call-send').disabled = false;
  ++callGeneration;
  clearInterval(call.timer);
  recognition?.abort();
  stopSpeech();
  $('#retailer').disabled = false;
  $('#call-mode').disabled = false;
  $('#ongoing-call').hidden = true;
  const seconds = Math.floor((Date.now() - call.started) / 1000);
  $('#ended-duration').textContent = status === 'failed' ? 'Call could not connect' : `Outgoing call · ${durationOf(seconds)}`;
  showScreen('ended');
  try { sessionStorage.removeItem('pickup-ready:active-call'); } catch {}
  const tasks = [api('/api/agent/stop', { retailer_id: call.retailerId })];
  if (call.mode === 'live') tasks.push(window.stopLive());
  if (call.id) tasks.push(api(`/api/calls/${call.id}/end`, { status }));
  await Promise.allSettled(tasks);
  await Promise.allSettled([loadCalls(), refreshMessages(false)]);
}

async function loadOrders() {
  const orders = await api('/api/orders');
  $('#orders').innerHTML = orders.length ? orders.map((order) => `<article class="order-card"><div class="order-heading"><div><h2>Order #${order.id}</h2><p>${esc(order.retailer)} · ${dayOf(order.created_at)}</p></div><span class="order-state ${order.status}">${order.status === 'billed' ? 'Packed & billed' : 'Ready to pack'}</span></div><ul class="order-lines">${order.lines.map((line) => `<li><span class="line-quantity">${line.qty} ×</span>${esc(line.name)}</li>`).join('')}</ul><div class="order-total">Total ${money(order.total)}</div>${order.status === 'reserved' ? `<div class="packer-actions"><input id="add-${order.id}" aria-label="Add items to order ${order.id}" placeholder="Add items, e.g. ரெண்டு கிலோ உப்பு"><button class="secondary-button" data-add="${order.id}">Add items</button><button class="primary-button" data-pack="${order.id}">${icon('chat')}Packing done · Send bill</button></div>` : `<p class="receipt-note">${icon('chat')}Bill saved in WhatsApp demo · Pickup OTP <strong>${esc(order.pickup_code)}</strong></p>`}<p id="order-feedback-${order.id}" class="order-feedback" role="status"></p></article>`).join('') : '<div class="staff-card empty-state">No orders to pack yet. Call the shop from the retailer’s phone and confirm an order.</div>';
  document.querySelectorAll('[data-add]').forEach((button) => { button.onclick = async () => {
    button.disabled = true;
    try {
      const result = await api(`/api/orders/${button.dataset.add}/add`, { text: $('#add-' + button.dataset.add).value });
      await loadOrders();
      $('#order-feedback-' + button.dataset.add).textContent = [result.mode === 'scripted' ? 'Scripted sample, not live AI.' : '', ...(result.added || []), ...(result.flagged || []), result.message || ''].filter(Boolean).join(' ');
    } catch (error) { button.disabled = false; showError(error); }
  }; });
  document.querySelectorAll('[data-pack]').forEach((button) => { button.onclick = async () => {
    button.disabled = true;
    try {
      await api(`/api/orders/${button.dataset.pack}/pack`, {});
      await loadOrders();
      await refreshMessages();
      $('#order-feedback-' + button.dataset.pack).textContent = 'Bill and pickup OTP are ready in the retailer’s WhatsApp demo inbox.';
    } catch (error) { button.disabled = false; showError(error); }
  }; });
}
async function loadOwner() {
  const [owner, state, notifications, transcripts, edits, dailyMessages] = await Promise.all([api('/api/owner'), api('/api/state'), api('/api/notifications'), api('/api/transcripts'), api('/api/name-edits'), api('/api/owner/messages')]);
  renderOwnerMessages(dailyMessages);
  loadDemandAnalysis().catch(()=>{});
  api('/api/owner/profile').then(profile=>{$('#owner-profile-label').textContent=profile?`${profile.shop_name} · ${profile.phone}`:'Wholesaler prototype';}).catch(()=>{});
  catalogProducts = state.products;
  const picked = $('#catalog-product').value;
  const productOptions = state.products.map((product) => `<option value="${product.id}">${esc(product.name)}</option>`).join('');
  $('#catalog-product').innerHTML = productOptions;
  if (state.products.some((product) => String(product.id) === picked)) $('#catalog-product').value = picked;
  fillCatalogNames();
  const correctionProduct = $('#correction-product').value;
  $('#correction-product').innerHTML = productOptions;
  if (state.products.some((product) => String(product.id) === correctionProduct)) $('#correction-product').value = correctionProduct;
  const correctionRetailer = $('#correction-retailer').value;
  $('#correction-retailer').innerHTML = state.retailers.map((retailer) => `<option value="${retailer.id}">${esc(retailer.name)}</option>`).join('');
  if (state.retailers.some((retailer) => String(retailer.id) === correctionRetailer)) $('#correction-retailer').value = correctionRetailer;
  $('#wholesaler-transcripts').innerHTML = transcripts.slice(-20).map((turn) => `<p><strong>${esc(turn.retailer)} · ${turn.role === 'retailer' ? 'Retailer' : 'AI desk'}</strong><br>${esc(turn.text)}</p>`).join('') || '<p>No calls recorded yet.</p>';
  $('#name-edit-history').innerHTML = edits.slice(0, 8).map((edit) => `<p>${edit.retailer_id ? esc(state.retailers.find((retailer) => retailer.id === edit.retailer_id)?.name || 'Retailer') : 'Shop catalogue'} · “${esc(edit.term)}” → ${esc(state.products.find((product) => product.id === edit.product_id)?.name || '')}</p>`).join('') || '<p>No wholesaler name changes yet.</p>';
  $('#owner-metrics').innerHTML = `<div><span>Orders</span><strong>${owner.orders}</strong></div><div><span>Order value</span><strong>${money(owner.order_value)}</strong></div><div><span>Unmet requests</span><strong>${owner.unmet.reduce((total, row) => total + row.times, 0)}</strong></div>`;
  $('#answer').textContent = owner.answer;
  $('#insights').innerHTML = owner.insights.map((insight) => `<p class="insight">${esc(insight.text)}</p>`).join('');
  $('#owner-table').innerHTML = owner.unmet.length ? `<table><thead><tr><th>ITEM</th><th>REASON</th><th>QUANTITY</th></tr></thead><tbody>${owner.unmet.map((row) => `<tr><td>${esc(row.item)}</td><td>${esc(row.kind.replaceAll('_', ' '))}</td><td>${row.qty}</td></tr>`).join('')}</tbody></table>` : '';
  const selected = $('#rs-product').value;
  $('#rs-product').innerHTML = state.products.map((product) => `<option value="${product.id}">${esc(product.name)} · ${product.stock} in stock</option>`).join('');
  if (state.products.some((product) => String(product.id) === selected)) $('#rs-product').value = selected;
  $('#notifs').innerHTML = notifications.length ? notifications.map((notice) => `<p class="insight"><strong>${esc(notice.retailer)}</strong><br>${esc(notice.message)}</p>`).join('') : '<p class="empty-state">Restock a requested item to notify its retailers.</p>';
}

async function choosePrototype(name) {
  if(activeCall) await finishCall('interrupted');
  if(ownerVoiceActive) await stopOwnerVoice('interrupted');
  if(!name) {
    ['call','owner','packer'].forEach(id=>$('#'+id).hidden=true);
    $('#prototype-choice').hidden=false; $('.workspace-nav').hidden=true; window.scrollTo(0,0); return;
  }
  showWorkspace(name);
  if(name==='call') showScreen('home');
  if(name==='owner') showOwnerScreen('home');
}
function showOwnerScreen(name) {
  if(name==='phone' && ownerVoiceActive) name='active';
  document.querySelectorAll('[data-owner-screen]').forEach(view=>view.hidden=view.dataset.ownerScreen!==name);
  if(name==='phone') loadOwnerCalls().catch(showError);
  if(name==='inbox'||name==='chat') api('/api/owner/messages').then(renderOwnerMessages).catch(showError);
}
async function loadOwnerCalls() {
  const calls=await api('/api/owner/calls');
  $('#owner-call-history').innerHTML=calls.length?calls.map(call=>`<button class="history-row" data-owner-redial="${call.id}"><span class="history-icon">${icon('phone')}</span><span><strong>Pickup Ready Registration</strong><small>${esc(dayOf(call.started_at))} · ${esc(call.status)} · ${durationOf(call.duration_seconds||0)}</small></span><span>${icon('phone')}</span></button>`).join(''):'<p class="empty-state">No calls yet. Call the registration number to get started.</p>';
  document.querySelectorAll('[data-owner-redial]').forEach(button=>button.onclick=()=>startOwnerVoice());
}
document.querySelectorAll('[data-prototype]').forEach(button=>button.onclick=()=>choosePrototype(button.dataset.prototype));
$('#choose-prototype-again').onclick=()=>choosePrototype(null);
document.querySelectorAll('[data-owner-open]').forEach(button=>button.onclick=()=>showOwnerScreen(button.dataset.ownerOpen));
$('#owner-device-home').onclick=()=>showOwnerScreen('home');
$('#owner-dial-pad').innerHTML=['1','2','3','4','5','6','7','8','9','*','0','#'].map(digit=>`<button data-owner-digit="${digit}" aria-label="Wholesaler dial ${digit}">${digit}<small>${digit==='0'?'+':'&nbsp;'}</small></button>`).join('');
document.querySelectorAll('[data-owner-digit]').forEach(button=>button.onclick=()=>{if($('#owner-dial-number').textContent.length<15) $('#owner-dial-number').textContent+=button.dataset.ownerDigit;$('#owner-dial-error').textContent='';});
$('#owner-dial-delete').onclick=()=>{$('#owner-dial-number').textContent=$('#owner-dial-number').textContent.slice(0,-1);};
$('#owner-dial-call').onclick=()=>{
  const number=$('#owner-dial-number').textContent.replace(/\D/g,'');
  if(!['0000004243','910000004243'].includes(number)) { $('#owner-dial-error').textContent='Dial the demo registration number: 00000 04243';return; }
  startOwnerVoice();
};
setInterval(()=>{const clock=new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Kolkata'});$('#owner-device-time').textContent=clock;$('#owner-home-time').textContent=clock;},1000);

async function renderOwnerMessages(messages) {
  const version=++ownerChatVersion;
  let logs=[];try{logs=await api('/api/owner/stock-logs');}catch{}
  if(version!==ownerChatVersion)return;
  const entries=[...messages.map(message=>({time:message.created_at,html:`<article class="owner-report-message"><p>${esc(message.text).replaceAll('\n','<br>')}</p><small>${esc(timeOf(message.created_at))}</small></article>`})),...logs.map(log=>({time:log.created_at,html:`<article class="stock-photo-message"><img src="/api/owner/stock-logs/${log.id}/photo" alt="${esc(log.filename)}"><p>${esc(log.filename)}</p><small>${esc(timeOf(log.created_at))} <span class="wa-ticks" aria-label="Delivered">✓✓</span></small></article><article class="owner-report-message"><p>${log.status==='reading'?'Reading your handwritten stock log…':log.status==='saved'?`${log.receipt.items.length} stock items saved to your shop database. ${log.receipt.initialized?'Unlisted catalogue items have 0 available packs.':''}`:log.status==='failed'?esc(log.error||'Could not read this photo. Try a clearer image.'):log.extracted.rows.length?`Found ${log.extracted.rows.length} written lines. Check names, sale packs, prices and available counts before saving.`:'No stock rows could be read. Send a clearer stock-log photo.'}</p>${log.status==='review'&&log.extracted.rows.length?`<button class="primary-button" data-review-log="${log.id}">Review & save stock</button>`:''}${log.status==='saved'?'<button class="quiet-button" data-show-stock>View shop stock</button>':''}${log.status==='failed'?`<button class="quiet-button" data-retry-log="${log.id}">Retry reading photo</button>`:''}</article>`}))].sort((a,b)=>a.time.localeCompare(b.time));
  const latestEntry=entries.at(-1);
  $('#owner-chat-preview-time').textContent=latestEntry?timeOf(latestEntry.time):'';
  $('#owner-chat-preview-text').textContent=logs.at(-1)?.status==='reading'?'Reading your stock-log photo…':messages.length?'Your daily report is ready':logs.length?'Photo · Stock log':'Photos, stock updates & daily report';
  const html=entries.length?entries.map((entry,index)=>`${index===0||dayOf(entry.time)!==dayOf(entries[index-1].time)?`<p class="message-date">${esc(dayOf(entry.time))}</p>`:''}${entry.html}`).join(''):'<div class="owner-inbox-empty">Send a photo of your handwritten stock log using + or the camera. Review the items before saving. Your daily report arrives here at 9 PM.</div>';
  if($('#owner-daily-messages').innerHTML!==html){$('#owner-daily-messages').innerHTML=html;$('#owner-daily-messages').scrollTop=$('#owner-daily-messages').scrollHeight;}
  document.querySelectorAll('[data-review-log]').forEach(button=>button.onclick=()=>openStockReview(Number(button.dataset.reviewLog)));
  document.querySelectorAll('[data-show-stock]').forEach(button=>button.onclick=()=>showOwnerInventory());
  document.querySelectorAll('[data-retry-log]').forEach(button=>button.onclick=async()=>{button.disabled=true;try{await api(`/api/owner/stock-logs/${button.dataset.retryLog}/retry`,{});await refreshOwnerChat();}catch(error){$('#stock-upload-status').textContent=error.message;}finally{button.disabled=false;}});
}
async function refreshOwnerChat(){await renderOwnerMessages(await api('/api/owner/messages'));}
async function preparePhoto(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPG, PNG or WebP photo.');
  if(file.size>20*1024*1024)throw new Error('This photo is too large. Choose a smaller page image.');
  const url=URL.createObjectURL(file),image=new Image();
  try{image.src=url;await image.decode();const scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);const data=canvas.toDataURL('image/jpeg',.92).split(',')[1];if(data.length>8*1024*1024)throw new Error('Choose a smaller photo, under 6 MB.');return {filename:file.name.replace(/\.[^/.]+$/,'')+'.jpg',mime:'image/jpeg',data};}finally{URL.revokeObjectURL(url);}
}
$('#stock-photo-files').onchange=async(event)=>{
  const files=[...event.target.files];event.target.value='';if(!files.length)return;
  try{
    const profile=await api('/api/owner/profile');if(!profile)throw new Error('Call Pickup Ready Registration first to register your shop. Then send your stock-log photo here.');
    event.target.disabled=true;
    for(const file of files.slice(0,5)){
      $('#stock-upload-status').textContent=`Reading ${file.name}… No stock changes until you review and save.`;
      const timer=setInterval(()=>refreshOwnerChat().catch(()=>{}),2000);
      try{const result=await api('/api/owner/stock-logs',await preparePhoto(file));$('#stock-upload-status').textContent=result.duplicate?'This photo is already in your chat. Reopening it does not change stock twice.':'Photo read. Open Review & save stock to check the written rows.';await refreshOwnerChat();}finally{clearInterval(timer);}
    }
  }catch(error){$('#stock-upload-status').textContent=error.message;await refreshOwnerChat().catch(()=>{});}finally{event.target.disabled=false;}
};
async function openStockReview(id){
  try{stockReview=await api(`/api/owner/stock-logs/${id}`);renderStockReview();showOwnerScreen('stock-review');}catch(error){$('#stock-upload-status').textContent=error.message;}
}
function renderStockReview(){
  const review=stockReview;$('#stock-review-photo').src=`/api/owner/stock-logs/${review.id}/photo`;$('#stock-full-photo').href=`/api/owner/stock-logs/${review.id}/photo`;$('#stock-review-notes').textContent=review.extracted.notes;
  $('#stock-initialize').checked=review.first_stock_log&&review.can_initialize;$('#stock-initialize').disabled=!review.can_initialize;
  $('#stock-review-error').textContent='';
  $('#stock-review-rows').innerHTML=review.extracted.rows.map((row,index)=>`<article class="stock-row-review" data-stock-row="${index}"><h3>Line ${index+1}${row.uncertain?' · Check handwriting':''}</h3><blockquote>${esc(row.source_text||row.name||'Unclear line')}</blockquote>${row.notes?`<p>${esc(row.notes)}</p>`:''}<label>Catalogue item<select data-field="product_id" aria-label="Line ${index+1} catalogue item"><option value="">New item</option>${review.catalogue.map(product=>`<option value="${product.id}" ${product.id===row.product_id?'selected':''}>${esc(product.name)} · ${product.stock} available</option>`).join('')}</select></label><div data-new-item-fields ${row.product_id?'hidden':''}><label>Official item name<input data-field="name" value="${esc(row.name)}" maxlength="120" aria-label="Line ${index+1} name"></label><label>Category<input data-field="category" value="${esc(row.category)}" maxlength="40" aria-label="Line ${index+1} category"></label><div class="stock-two-fields"><label>Sale-pack size<input data-field="pack" type="number" min="0.001" step="any" value="${row.pack??''}" aria-label="Line ${index+1} pack size"></label><label>Unit<select data-field="unit" aria-label="Line ${index+1} unit"><option value="">Choose unit</option>${['kg','L','pack','bag','carton'].map(unit=>`<option ${unit===row.unit?'selected':''}>${unit}</option>`).join('')}</select></label></div></div><div class="stock-two-fields"><label>₹ per sale pack<input data-field="price" type="number" min="0" step=".01" value="${row.price??''}" aria-label="Line ${index+1} price"></label><label>Available packs<input data-field="stock" type="number" min="0" step="1" value="${row.stock??''}" aria-label="Line ${index+1} stock"></label></div><label class="stock-check"><input type="checkbox" data-field="learn_alias" ${!row.product_id?'checked':''}>Remember the written name for this item</label>${row.uncertain?'<label class="stock-check uncertain-check"><input type="checkbox" data-field="reviewed">I checked this unclear line against the photo</label>':''}<label class="stock-check"><input type="checkbox" data-field="skip">Skip this line</label></article>`).join('');
  document.querySelectorAll('[data-stock-row] select[data-field="product_id"]').forEach(select=>select.onchange=()=>{select.closest('[data-stock-row]').querySelector('[data-new-item-fields]').hidden=Boolean(select.value);});
}
$('#stock-refresh-review').onclick=async()=>{try{stockReview=await api(`/api/owner/stock-logs/${stockReview.id}/refresh`,{});renderStockReview();$('#stock-review-error').textContent='Current stock refreshed. Check your rows again before saving.';}catch(error){$('#stock-review-error').textContent=error.message;}};
$('#stock-review-form').onsubmit=async(event)=>{
  event.preventDefault();const button=event.submitter;button.disabled=true;
  try{
    const rows=[...document.querySelectorAll('[data-stock-row]')].map((card,index)=>{const field=key=>card.querySelector(`[data-field="${key}"]`),number=key=>field(key).value.trim()===''?null:Number(field(key).value);return {index,product_id:field('product_id').value?Number(field('product_id').value):null,name:field('name').value,category:field('category').value,pack:number('pack'),unit:field('unit').value,price:number('price'),stock:number('stock'),reviewed:field('reviewed')?.checked===true,skip:field('skip').checked,learn_alias:field('learn_alias').checked};});
    const result=await api(`/api/owner/stock-logs/${stockReview.id}/confirm`,{confirmed:true,initialize:$('#stock-initialize').checked,rows});
    $('#stock-upload-status').textContent=`Saved ${result.items.length} items to your shop. Customer calls now use this inventory.`;
    showOwnerScreen('chat');await refreshOwnerChat();
  }catch(error){$('#stock-review-error').textContent=error.message;}finally{button.disabled=false;}
};
function demandCard(r) {
 const isNew=['new_product','catalogue_check'].includes(r.kind),stockUnknown=r.kind==='stock_unknown';
 const tag=r.kind==='catalogue_check'?'Check catalogue':isNew?'New product':r.kind==='repeated_low_stock'?'Repeated low stock':stockUnknown?'Stock history unavailable':'Running low';
 const amount=isNew?r.trial_units:r.buy_packs;
 const action=r.kind==='catalogue_check'?'Confirm product & pack':amount===null?'Keep watching':isNew?`Trial ${amount} requested units`:`Buy ${amount} sale packs`;
 return `<article class="demand-card ${isNew?'new-product':''}"><div class="demand-card-top"><span class="demand-tag">${tag}</span><span class="demand-confidence">${esc(r.confidence)} confidence</span></div><h3>${esc(r.name)}</h3><strong class="demand-action">${action}</strong><p>${esc(r.reason)}</p>${!isNew?`<div class="demand-facts"><span>Available <b>${r.available_packs??'Unknown'}</b></span><span>7-day demand <b>${r.evidence.demand_packs}</b></span><span>Customers <b>${r.evidence.retailers}</b></span></div>`:''}<small>${esc(r.caution)}</small></article>`;
}
async function loadDemandAnalysis(){
 try{
  const report=await api('/api/owner/analysis');
  const cards=report.recommendations.map(demandCard).join('');
  const empty=`<div class="demand-empty">${report.inventory_ready?'No urgent purchase recommendations yet. More orders and daily stock observations will improve the evidence.':'Register your shop and confirm its stock log to start planning purchases.'}</div>`;
  const watch=report.watchlist.length?`<h3 class="demand-watch-title">Watchlist · more evidence needed</h3>${report.watchlist.map(demandCard).join('')}`:'';
  $('#demand-cards').innerHTML=cards||empty;
  $('#demand-phone-cards').innerHTML=(cards||empty)+watch;
  $('#demand-overview').innerHTML=`<span>${report.recommendations.length} recommendations</span><span>${report.watchlist.length} on watchlist</span><span>Updated ${esc(timeOf(report.generated_at))}</span>`;
  const previous=$('#demand-watchlist');if(previous)previous.remove();
  if(watch){const list=document.createElement('div');list.id='demand-watchlist';list.className='demand-grid';list.innerHTML=watch;$('#demand-cards').after(list);}
  $('#demand-status').textContent='Suggestions only. Review lead time, incoming deliveries and pack sizes before purchasing.';
 }catch(error){$('#demand-status').textContent=`Could not load stock insights: ${error.message}`;$('#demand-phone-cards').innerHTML='<p>Insights could not be loaded. Use Refresh insights to retry.</p>';throw error;}
}
document.querySelectorAll('[data-refresh-analysis]').forEach(button=>button.onclick=()=>loadDemandAnalysis().catch(()=>{}));
document.querySelectorAll('[data-open-analysis]').forEach(button=>button.onclick=()=>{showOwnerScreen('analysis');loadDemandAnalysis().catch(()=>{});});
$('#owner-hear-analysis').onclick=()=>startOwnerVoice(false,true);
async function showOwnerInventory(){
  try{const [profile,state]=await Promise.all([api('/api/owner/profile'),api('/api/state')]);showOwnerScreen('inventory');$('#owner-inventory-list').innerHTML=profile?.inventory_ready===0?'<p>Register your shop, then send and confirm your handwritten stock log in WhatsApp to load available items.</p>':state.products.filter(product=>product.stock>0).map(product=>`<article class="inventory-phone-row"><strong>${esc(product.name)}</strong><span>${product.stock} available · ${money(product.price)} per sale pack</span></article>`).join('')||'<p>No items currently available. Upload a stock log or add stock by phone.</p>';}catch(error){$('#stock-upload-status').textContent=error.message;}
}
$('#owner-view-inventory').onclick=()=>showOwnerInventory();
async function stopOwnerVoice(status='completed') {
  ownerVoiceVersion++; ownerVoiceActive=false;
  clearInterval(ownerCallTimer);
  const callId=ownerCallId; ownerCallId=null;
  try { sessionStorage.removeItem('pickup-ready:owner-call'); } catch {}
  await window.stopLive();
  if(callId) await api(`/api/owner/calls/${callId}/end`,{status}).catch(()=>{});
  $('#owner-ended-duration').textContent=ownerCallStarted?`Duration ${durationOf(Math.floor((Date.now()-ownerCallStarted)/1000))}`:'';
  $('#owner-ended-error').textContent=$('#owner-voice-error').textContent;
  showOwnerScreen('ended');
  $('#owner-voice-start').disabled=false; $('#owner-voice-start').hidden=false; $('#owner-voice-stop').hidden=true;
  $('#owner-voice-status').textContent='Conversation ended';
  loadOwner().catch(showError);
}
async function startOwnerVoice(readReport=false,readAnalysis=false) {
  if (activeCall) { $('#owner-voice-error').textContent='End the retailer call before starting the wholesaler conversation.'; return; }
  if (ownerVoiceActive) return;
  nameRecognition?.abort();
  const version=++ownerVoiceVersion; ownerVoiceActive=true;
  showOwnerScreen('active'); ownerCallStarted=Date.now(); $('#owner-call-timer').textContent='00:00';
  clearInterval(ownerCallTimer); ownerCallTimer=setInterval(()=>{$('#owner-call-timer').textContent=durationOf(Math.floor((Date.now()-ownerCallStarted)/1000));},1000);
  $('#owner-voice-start').disabled=true; $('#owner-voice-error').textContent=''; $('#owner-voice-captions').textContent=''; $('#owner-voice-trace').textContent='';
  $('#owner-voice-status').textContent='Connecting…'; $('#owner-voice-stop').hidden=false;
  const rows={};
  try {
    const record=await api('/api/owner/calls',{});
    if(version!==ownerVoiceVersion) { await api(`/api/owner/calls/${record.id}/end`,{status:'interrupted'}); return; }
    ownerCallId=record.id;
    try { sessionStorage.setItem('pickup-ready:owner-call',String(record.id)); } catch {}
    await window.startLive(0,(event)=>{
      if(version!==ownerVoiceVersion) return;
      if(event.type==='ready') { $('#owner-voice-status').textContent=readAnalysis?'Explaining stock insights…':readReport?'Reading your report…':'Listening · தமிழில் சொல்லுங்கள்'; $('#owner-voice-start').hidden=true; }
      if(event.type==='retailer_text'||event.type==='desk_text') {
        const role=event.type==='retailer_text'?'Wholesaler':'Assistant';
        if(!rows[role]) { rows[role]=document.createElement('p'); $('#owner-voice-captions').append(rows[role]); }
        rows[role].textContent=`${role}: ${event.text}`;
        $('#owner-voice-captions').scrollTop=$('#owner-voice-captions').scrollHeight;
      }
      if(event.type==='trace') { for(const step of event.trace||[]) { const row=document.createElement('p'); row.textContent=step.text; $('#owner-voice-trace').append(row); } }
      if(event.type==='turn_complete') { delete rows.Wholesaler; delete rows.Assistant; $('#owner-voice-status').textContent='Listening · சொல்லுங்கள்'; }
      if(event.type==='call_ended') { const drain=Math.min(15000,window.liveDrainMs()); setTimeout(()=>{if(version===ownerVoiceVersion) stopOwnerVoice();},drain); }
      if(event.type==='error') { $('#owner-voice-error').textContent=event.message; stopOwnerVoice('failed'); }
      if(event.type==='closed' && ownerVoiceActive) { const drain=Math.min(15000,window.liveDrainMs()); setTimeout(()=>{if(version===ownerVoiceVersion) stopOwnerVoice();},drain); }
    },{owner:true,readReport,readAnalysis});
  } catch(error) { if(version===ownerVoiceVersion) { $('#owner-voice-error').textContent=error.message; await stopOwnerVoice('failed'); } }
}
$('#owner-voice-start').onclick=()=>startOwnerVoice();
$('#owner-voice-stop').onclick=()=>stopOwnerVoice();
$('#owner-read-report').onclick=()=>startOwnerVoice(true);
$('#owner-preview-report').onclick=async()=>{
  try { const report=await api('/api/owner/daily-preview'); $('#owner-report-status').textContent=`Live preview · ${report.day} · ${report.orders} orders · ${report.packed} packed · ₹${report.billed_value} billed · ${report.pending} awaiting packing. Saved evening messages stay unchanged.`; }
  catch(error) { $('#owner-report-status').textContent=error.message; }
};
setInterval(()=>{if(workspace==='owner') api('/api/owner/messages').then(renderOwnerMessages).catch(()=>{});},60000);

function fillCatalogNames() {
  const product = catalogProducts.find((item) => item.id === Number($('#catalog-product').value));
  if (!product) return;
  $('#catalog-name').value = product.name;
  $('#catalog-aliases').value = product.aliases.filter((alias) => alias !== product.name).join('\n');
}
$('#catalog-product').onchange = () => { nameRecognition?.abort(); fillCatalogNames(); $('#catalog-result').textContent = ''; };
$('#catalog-form').onsubmit = async (event) => {
  event.preventDefault(); nameRecognition?.abort(); event.submitter.disabled = true;
  try {
    const product = await api(`/api/products/${$('#catalog-product').value}/names`, { name: $('#catalog-name').value, aliases: $('#catalog-aliases').value.split('\n').map((name) => name.trim()).filter(Boolean) });
    $('#catalog-result').textContent = `Saved ${product.name}. Shop names apply to all retailers. Existing bills keep their original names.`;
    await loadOwner();
  } catch (error) { $('#catalog-result').textContent = error.message; }
  finally { event.submitter.disabled = false; }
};
$('#word-correction-form').onsubmit = async (event) => {
  event.preventDefault(); nameRecognition?.abort(); event.submitter.disabled = true;
  try {
    const result = await api('/api/memory/correct', { retailer_id: Number($('#correction-retailer').value), term: $('#correction-term').value, product_id: Number($('#correction-product').value) });
    $('#correction-result').textContent = `Saved “${result.term}” as ${result.product} for this retailer only. Use it in their next call.`;
    await Promise.all([loadOwner(), loadMemory()]);
  } catch (error) { $('#correction-result').textContent = error.message; }
  finally { event.submitter.disabled = false; }
};
document.querySelectorAll('[data-record-name]').forEach((button) => {
  button.disabled = !SpeechRecognition;
  if (!SpeechRecognition) button.textContent = 'Tamil dictation needs Chrome · type the name instead';
  button.onclick = () => {
    if (activeCall) { showError(new Error('Finish the retailer call before recording a wholesaler correction.')); return; }
    nameRecognition?.abort();
    const input = $('#' + button.dataset.recordName);
    const status = button.dataset.recordName === 'catalog-aliases' ? $('#catalog-result') : $('#correction-result');
    const recording = new SpeechRecognition(); nameRecognition = recording;
    recording.lang = 'ta-IN'; recording.interimResults = false;
    recording.onstart = () => { status.textContent = 'Listening in Tamil…'; button.disabled = true; };
    recording.onresult = (event) => {
      const text = event.results[0][0].transcript.trim();
      input.value = input.tagName === 'TEXTAREA' ? [input.value.trim(), text].filter(Boolean).join('\n') : text;
      status.textContent = 'Name recorded. Review the text, choose the correct product, then save.';
    };
    recording.onerror = (event) => { status.textContent = `Recording unavailable (${event.error}). You can type the name.`; };
    recording.onend = () => { button.disabled = false; if (nameRecognition === recording) nameRecognition = null; };
    try { recording.start(); } catch { status.textContent = 'Could not start recording. You can type the name.'; button.disabled = false; }
  };
});

function waNotice(element, text) {
  const phone=element.closest('.phone-display');
  phone.querySelector('.wa-notice')?.remove();
  const notice=document.createElement('div');notice.className='wa-notice';notice.setAttribute('role','status');notice.textContent=text;phone.append(notice);setTimeout(()=>notice.remove(),4500);
}
function filterWaChats(inbox) {
  const query=inbox.querySelector('input[type="search"]').value.toLocaleLowerCase().trim();
  const filter=inbox.querySelector('[data-wa-filter].selected').dataset.waFilter;
  let visible=0;
  inbox.querySelectorAll('[data-wa-chat]').forEach(chat=>{
    const unread=parseInt(chat.querySelector('.unread-count')?.textContent||'0',10)>0;
    chat.hidden=!chat.textContent.toLocaleLowerCase().includes(query)||(filter==='unread'&&!unread)||(filter==='groups')||(filter==='favorites'&&chat.dataset.waFavorite!=='true');
    if(!chat.hidden)visible++;
  });
  inbox.querySelector('.wa-no-results').hidden=visible>0;
}
document.querySelectorAll('[data-wa-search]').forEach(input=>input.oninput=()=>filterWaChats(input.closest('.wa-inbox')));
document.querySelectorAll('[data-wa-filter]').forEach(button=>button.onclick=()=>{
  const inbox=button.closest('.wa-inbox');inbox.querySelectorAll('[data-wa-filter]').forEach(item=>{item.classList.toggle('selected',item===button);item.setAttribute('aria-pressed',String(item===button));});filterWaChats(inbox);
});
document.querySelectorAll('[data-wa-panel]').forEach(button=>button.onclick=()=>{
  const inbox=button.closest('.wa-inbox'),panel=inbox.querySelector('.wa-tab-panel'),name=button.dataset.waPanel;
  if(name==='chats'){panel.hidden=true;return;}
  const content={updates:['Updates','No status updates yet.'],communities:['Communities','Your shop conversations are in Chats.'],settings:['Settings','Pickup Ready · WhatsApp prototype. Messages are simulated on this phone. Use the phone home button to switch apps.']}[name];
  panel.querySelector('h2').textContent=content[0];panel.querySelector('p').textContent=content[1];panel.hidden=false;
});
document.querySelectorAll('.wa-panel-back').forEach(button=>button.onclick=()=>button.closest('.wa-tab-panel').hidden=true);
document.querySelectorAll('[data-wa-info]').forEach(button=>button.onclick=()=>waNotice(button,button.dataset.waInfo));
document.querySelectorAll('[data-wa-video]').forEach(button=>button.onclick=()=>waNotice(button,'This shop takes voice calls. Tap the phone icon to call.'));
document.querySelectorAll('[data-wa-owner-call]').forEach(button=>button.onclick=()=>startOwnerVoice());
document.querySelectorAll('[data-wa-customer-call]').forEach(button=>button.onclick=()=>startCall());
document.querySelectorAll('.stock-photo-attach').forEach(label=>label.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();$('#stock-photo-files').click();}});
document.querySelectorAll('[data-wa-camera]').forEach(button=>button.onclick=()=>$('#stock-photo-files').click());
mountIcons();
updateClock();
setInterval(updateClock, 1000);
document.querySelectorAll('[data-workspace]').forEach((button) => { button.onclick = () => ['call','owner'].includes(button.dataset.workspace)?choosePrototype(button.dataset.workspace):showWorkspace(button.dataset.workspace); });
document.querySelectorAll('[data-screen]').forEach((button) => { button.onclick = () => showScreen(button.dataset.screen); });
$('#open-phone').onclick = () => showScreen('phone');
$('#open-whatsapp').onclick = () => showScreen('inbox');
$('#open-shop-chat').onclick = () => showScreen('chat');
$('#ended-whatsapp').onclick = () => showScreen('inbox');
$('#device-home').onclick = () => showScreen('home');
$('#ongoing-call').onclick = () => showScreen('active');
$('#call-shop').onclick = () => startCall();
$('#chat-call').onclick = () => startCall();
$('#hang-up').onclick = () => finishCall();
$('#refresh-orders').onclick = () => loadOrders().catch(showError);
$('#dial-call').onclick = () => startCall($('#dial-number').textContent);
$('#dial-delete').onclick = () => { $('#dial-number').textContent = $('#dial-number').textContent.slice(0, -1); $('#dial-error').textContent = ''; };
const letters = ['', '', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ'];
$('#dial-pad').innerHTML = ['1','2','3','4','5','6','7','8','9','*','0','#'].map((digit) => `<button data-digit="${digit}" aria-label="Dial ${digit}">${digit}<small>${letters[Number(digit)] || (digit === '0' ? '+' : '&nbsp;')}</small></button>`).join('');
document.querySelectorAll('[data-digit]').forEach((button) => { button.onclick = () => {
  if ($('#dial-number').textContent.length < 15) $('#dial-number').textContent += button.dataset.digit;
  $('#dial-error').textContent = '';
}; });
$('#call-compose').onsubmit = (event) => {
  event.preventDefault();
  if (sending || !$('#call-text').value.trim()) return;
  const text = $('#call-text').value;
  $('#call-text').value = '';
  sendAgent(text);
};
$('#call-mute').onclick = () => {
  if (!activeCall) return;
  activeCall.muted = !activeCall.muted;
  if (activeCall.mode === 'live') window.setLiveMuted(activeCall.muted);
  else if (activeCall.muted) recognition?.abort();
  else listen();
  updateCallControls();
};
$('#call-speaker').onclick = () => {
  if (!activeCall) return;
  activeCall.speaker = !activeCall.speaker;
  if (activeCall.mode === 'live') window.setLiveSpeaker(activeCall.speaker);
  else if (!activeCall.speaker) stopSpeech();
  updateCallControls();
};
$('#call-caption-toggle').onclick = () => {
  $('#call-captions').hidden = !$('#call-captions').hidden;
  $('#call-caption-toggle').classList.toggle('control-on', !$('#call-captions').hidden);
  $('#call-caption-toggle').setAttribute('aria-pressed', String(!$('#call-captions').hidden));
};
$('#restock-form').onsubmit = async (event) => {
  event.preventDefault();
  const button = event.submitter;
  button.disabled = true;
  try {
    const result = await api('/api/restock', { product_id: Number($('#rs-product').value), qty: Number($('#rs-qty').value) });
    $('#restock-result').textContent = `${result.product}: ${result.stock} in stock. ${result.notified} retailer notification${result.notified === 1 ? '' : 's'}.`;
    await loadOwner();
    await refreshMessages();
  } catch (error) { showError(error); }
  finally { button.disabled = false; }
};
$('#retailer').onchange = async () => {
  if (activeCall) return;
  retailerId = Number($('#retailer').value);
  readIds = new Set(readLocal(`pickup-ready:read:${retailerId}`, []));
  messages = [];
  $('#home-retailer-name').textContent = retailers.find((retailer) => retailer.id === retailerId)?.name || 'Retailer phone';
  $('#trace').textContent = '';
  $('#saved-transcripts').textContent = '';
  await Promise.allSettled([loadCalls(), refreshMessages(false), loadMemory()]);
};
$('#transcript-btn').onclick = async () => {
  try {
    const transcript = (await api('/api/transcripts')).filter((turn) => turn.retailer_id === retailerId);
    $('#saved-transcripts').textContent = transcript.length ? transcript.map((turn) => `${turn.role === 'retailer' ? 'You' : 'Shop'}\n${turn.text}`).join('\n\n') : 'No saved conversations yet.';
  } catch (error) { showError(error); }
};
$('#reset').onclick = async () => {
  if (activeCall) await finishCall('interrupted');
  try {
    await api('/api/reset', {});
    messages = [];
    readIds.clear();
    saveLocal(`pickup-ready:read:${retailerId}`, []);
    $('#trace').textContent = '';
    $('#saved-transcripts').textContent = '';
    showScreen('home');
    await Promise.allSettled([loadCalls(), refreshMessages(false), loadMemory()]);
    notify('Demo reset', 'Stock and orders have been restored.', false);
  } catch (error) { showError(error); }
};
function pickVoice() {
  tamilVoice = window.speechSynthesis?.getVoices().find((voice) => voice.lang.toLowerCase().startsWith('ta')) || null;
  $('#voice-note').textContent = tamilVoice ? `Browser speech voice: ${tamilVoice.name}. Live voice uses Gemini audio.` : 'Browser Tamil voice is unavailable. Gemini Live supplies its own audio.';
}
async function init() {
  try {
    [config, { retailers }] = await Promise.all([api('/api/config'), api('/api/state')]);
    $('#retailer').innerHTML = retailers.map((retailer) => `<option value="${retailer.id}">${esc(retailer.name)}, ${esc(retailer.town)}</option>`).join('');
    retailerId = Number($('#retailer').value);
    readIds = new Set(readLocal(`pickup-ready:read:${retailerId}`, []));
    $('#home-retailer-name').textContent = retailers[0]?.name || 'Retailer phone';
    document.querySelectorAll('.shop-number').forEach((element) => { element.textContent = config.shop.number; });
    $('#owner-phone-service').textContent=config.live_ai?'Registration calls use live Gemini audio.':'Key not set. Add GEMINI_API_KEY to enable registration calls.';
    $('#service-status').textContent = config.live_ai ? 'Gemini connected. Calls use live AI.' : 'Key not set. Add GEMINI_API_KEY to enable calls.';
    let previousCall;
    try { previousCall = Number(sessionStorage.getItem('pickup-ready:active-call')); sessionStorage.removeItem('pickup-ready:active-call'); } catch {}
    let previousOwnerCall;
    try { previousOwnerCall=Number(sessionStorage.getItem('pickup-ready:owner-call')); sessionStorage.removeItem('pickup-ready:owner-call'); } catch {}
    if(previousOwnerCall) await api(`/api/owner/calls/${previousOwnerCall}/end`,{status:'interrupted'}).catch(()=>{});
    if (previousCall) await api(`/api/calls/${previousCall}/end`, { status: 'interrupted' }).catch(() => {});
    pickVoice();
    if (window.speechSynthesis) speechSynthesis.onvoiceschanged = pickVoice;
    await Promise.all([refreshMessages(false), loadMemory()]);
  } catch (error) { $('#service-status').textContent = 'Could not connect to the shop. Refresh to try again.'; showError(error); }
}
setInterval(() => { if (!document.hidden) refreshMessages().catch(() => {}); }, 3000);
window.addEventListener('pagehide', () => {
  if(ownerCallId) navigator.sendBeacon(`/api/owner/calls/${ownerCallId}/end`,new Blob([JSON.stringify({status:'interrupted'})],{type:'application/json'}));
  if(ownerVoiceActive) window.stopLive();
  if (!activeCall) return;
  const body = new Blob([JSON.stringify({ status: 'interrupted' })], { type: 'application/json' });
  if (activeCall.id) navigator.sendBeacon(`/api/calls/${activeCall.id}/end`, body);
  navigator.sendBeacon('/api/agent/stop', new Blob([JSON.stringify({ retailer_id: activeCall.retailerId })], { type: 'application/json' }));
  if (activeCall.mode === 'live') window.stopLive();
  recognition?.abort();
  stopSpeech();
});
init();
