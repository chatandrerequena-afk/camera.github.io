(function(){
"use strict";

/* =========================================================================
   1. CONFIGURACIÓN Y CONSTANTES
   ========================================================================= */
const LOBBY_TOPIC = 'senal-videochat-demo/lobby/v1';
const BLOCKLIST_KEY = 'senal_blocklist_v1';
const SETTINGS_KEY = 'senal_settings_v1';
const AGE_KEY = 'senal_age_ok_v1';

const NSFW_THRESHOLD = 0.72;
const STRIKES_TO_BAN = 2;
const MIN_BRIGHTNESS = 22;

// Servidores ICE: STUN público de Google + TURN público gratuito (Open Relay
// Project, credenciales de demostración de uso libre) para el modo privacidad.
const ICE_SERVERS_NORMAL = [
  { urls: 'stun:stun.l.google.com:19302' },
];
const ICE_SERVERS_RELAY = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' },
];

const COUNTRIES = [
  ['any','🌍 Cualquier país'], ['PE','🇵🇪 Perú'], ['MX','🇲🇽 México'], ['CO','🇨🇴 Colombia'],
  ['AR','🇦🇷 Argentina'], ['CL','🇨🇱 Chile'], ['ES','🇪🇸 España'], ['US','🇺🇸 Estados Unidos'],
  ['BR','🇧🇷 Brasil'], ['EC','🇪🇨 Ecuador'], ['VE','🇻🇪 Venezuela'], ['BO','🇧🇴 Bolivia'],
  ['UY','🇺🇾 Uruguay'], ['PY','🇵🇾 Paraguay'], ['DO','🇩🇴 Rep. Dominicana'], ['GT','🇬🇹 Guatemala'],
  ['CR','🇨🇷 Costa Rica'], ['PA','🇵🇦 Panamá'], ['FR','🇫🇷 Francia'], ['DE','🇩🇪 Alemania'],
  ['IT','🇮🇹 Italia'], ['GB','🇬🇧 Reino Unido'], ['CA','🇨🇦 Canadá'], ['JP','🇯🇵 Japón'],
];

function countryToFlag(code){
  if(!code || code.length !== 2) return '🌐';
  const A = 0x1F1E6;
  return String.fromCodePoint(...[...code.toUpperCase()].map(c => A + c.charCodeAt(0) - 65));
}

/* =========================================================================
   2. CONFIGURACIÓN DEL USUARIO (persistida en localStorage)
   ========================================================================= */
const defaultSettings = {
  theme: 'violet', aurora: true, reduceMotion: false,
  privacyRelay: true, showStats: false, countryFilter: 'any', chatSound: true,
};
let settings = loadSettings();

function loadSettings(){
  try{ return Object.assign({}, defaultSettings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); }
  catch(e){ return { ...defaultSettings }; }
}
function saveSettings(){ localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

function applySettings(){
  document.body.setAttribute('data-theme', settings.theme);
  document.body.classList.toggle('reduce-motion', settings.reduceMotion);
  document.documentElement.style.setProperty('--motion', settings.reduceMotion ? '999' : '1');
  document.getElementById('auroraBg').style.display = settings.aurora ? '' : 'none';
  document.getElementById('setAurora').checked = settings.aurora;
  document.getElementById('setReduceMotion').checked = settings.reduceMotion;
  document.getElementById('setPrivacy').checked = settings.privacyRelay;
  document.getElementById('setStats').checked = settings.showStats;
  document.getElementById('setChatSound').checked = settings.chatSound;
  document.getElementById('setCountryFilter').value = settings.countryFilter;
  document.querySelectorAll('.theme-swatch').forEach(sw => sw.classList.toggle('active', sw.dataset.theme === settings.theme));
  document.getElementById('statsBadge').classList.toggle('hidden', !settings.showStats || status !== 'connected');
}

/* =========================================================================
   3. BLOCKLIST LOCAL
   ========================================================================= */
function getBlocklist(){ try{ return JSON.parse(localStorage.getItem(BLOCKLIST_KEY) || '[]'); }catch(e){ return []; } }
function isBlocked(id){ return getBlocklist().some(e => e.id === id); }
function blockPeer(id){
  const list = getBlocklist().filter(e => e.id !== id);
  list.push({ id, ts: Date.now() });
  localStorage.setItem(BLOCKLIST_KEY, JSON.stringify(list.slice(-500)));
  updateBlockCountNote();
}
function updateBlockCountNote(){
  const n = getBlocklist().length;
  document.getElementById('blockCountNote').textContent = `${n} persona${n===1?'':'s'} bloqueada${n===1?'':'s'} en este navegador.`;
}

/* =========================================================================
   4. PUERTA DE ACCESO: EDAD + TOS + CAPTCHA
   ========================================================================= */
let captchaCode = '';
function drawCaptcha(){
  const canvas = document.getElementById('captchaCanvas');
  const ctx = canvas.getContext('2d');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  captchaCode = Array.from({length:5}, () => chars[Math.floor(Math.random()*chars.length)]).join('');

  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#191d2a';
  ctx.fillRect(0,0,canvas.width,canvas.height);

  for(let i=0;i<5;i++){
    ctx.strokeStyle = `rgba(124,92,255,${0.2 + Math.random()*0.3})`;
    ctx.beginPath();
    ctx.moveTo(Math.random()*canvas.width, Math.random()*canvas.height);
    ctx.lineTo(Math.random()*canvas.width, Math.random()*canvas.height);
    ctx.stroke();
  }

  const gap = canvas.width / (captchaCode.length + 1);
  [...captchaCode].forEach((ch, i) => {
    ctx.save();
    const x = gap * (i + 1);
    const y = canvas.height/2 + (Math.random()*10 - 5);
    ctx.translate(x, y);
    ctx.rotate((Math.random()*0.5 - 0.25));
    ctx.font = 'bold 26px Space Grotesk, sans-serif';
    ctx.fillStyle = `hsl(${240 + Math.random()*80}, 80%, 75%)`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  });
}

function checkGateReady(){
  const ok = document.getElementById('ageCheck').checked
    && document.getElementById('tosCheck').checked
    && document.getElementById('captchaInput').value.trim().toUpperCase() === captchaCode;
  document.getElementById('gateEnterBtn').disabled = !ok;
}

function initGate(){
  drawCaptcha();
  ['ageCheck','tosCheck'].forEach(id => document.getElementById(id).addEventListener('change', checkGateReady));
  document.getElementById('captchaInput').addEventListener('input', checkGateReady);
  document.getElementById('captchaRefresh').addEventListener('click', () => { drawCaptcha(); checkGateReady(); });

  const alreadyOk = (() => { try{ return JSON.parse(localStorage.getItem(AGE_KEY)||'null'); }catch(e){ return null; } })();
  if(alreadyOk && alreadyOk.accepted){
    enterApp();
    return;
  }

  document.getElementById('gateEnterBtn').addEventListener('click', () => {
    localStorage.setItem(AGE_KEY, JSON.stringify({ accepted:true, ts: Date.now() }));
    enterApp();
  });
}

function enterApp(){
  document.getElementById('gate').classList.add('hidden');
  document.getElementById('app').classList.remove('app-hidden');
}

/* =========================================================================
   5. ELEMENTOS DE LA APP
   ========================================================================= */
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const startBtn = document.getElementById('startBtn');
const searchAgainBtn = document.getElementById('searchAgainBtn');
const nextBtn = document.getElementById('nextBtn');
const endBtn = document.getElementById('endBtn');
const micBtn = document.getElementById('micBtn');
const camBtn = document.getElementById('camBtn');
const overlayIdle = document.getElementById('overlayIdle');
const overlaySearching = document.getElementById('overlaySearching');
const overlayEnded = document.getElementById('overlayEnded');
const overlayBanned = document.getElementById('overlayBanned');
const statusPill = document.getElementById('statusPill');
const statusText = document.getElementById('statusText');
const peerTag = document.getElementById('peerTag');
const peerFlag = document.getElementById('peerFlag');
const peerCountry = document.getElementById('peerCountry');
const flagEmoji = document.getElementById('flagEmoji');
const countryName = document.getElementById('countryName');
const micBadge = document.getElementById('micBadge');
const timerEl = document.getElementById('timer');
const modBadge = document.getElementById('modBadge');
const statsBadge = document.getElementById('statsBadge');
const sampleCanvas = document.getElementById('sampleCanvas');
const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
const searchingCountryLabel = document.getElementById('searchingCountryLabel');

let myId = 'u-' + Math.random().toString(36).slice(2, 10);
let myCountry = { name: 'Desconocido', code: '' };
let localStream = null;
let peer = null;
let mqttClient = null;
let currentCall = null;
let currentChatConn = null;
let status = 'idle';
let announceInterval = null;
let callTimerInterval = null;
let callSeconds = 0;

/* =========================================================================
   6. DETECCIÓN DE PAÍS
   ========================================================================= */
fetch('https://ipapi.co/json/')
  .then(r => r.json())
  .then(d => {
    myCountry = { name: d.country_name || 'Desconocido', code: d.country_code || '' };
    countryName.textContent = myCountry.name;
    flagEmoji.textContent = countryToFlag(myCountry.code);
  })
  .catch(() => { countryName.textContent = 'No detectado'; });

/* =========================================================================
   7. MODERACIÓN DE CONTENIDO (NSFWJS, en el navegador)
   ========================================================================= */
let nsfwModel = null, modelReady = false, modInterval = null, remoteStrikes = 0;

nsfwjs.load('https://nsfwjs.com/model/').then(m => { nsfwModel = m; modelReady = true; }).catch(() => { modelReady = false; });

async function analyzeFrame(videoEl){
  if(!modelReady || videoEl.readyState < 2 || videoEl.videoWidth === 0) return null;
  sampleCtx.drawImage(videoEl, 0, 0, 224, 224);
  const imgData = sampleCtx.getImageData(0, 0, 224, 224).data;
  let sum = 0;
  for(let i = 0; i < imgData.length; i += 4 * 8) sum += (imgData[i] + imgData[i+1] + imgData[i+2]) / 3;
  const brightness = sum / (imgData.length / (4 * 8));
  if(brightness < MIN_BRIGHTNESS) return { nsfwScore: null, brightness };

  const predictions = await nsfwModel.classify(sampleCanvas);
  let score = 0;
  predictions.forEach(p => {
    if(p.className === 'Porn' || p.className === 'Hentai') score += p.probability;
    if(p.className === 'Sexy') score += p.probability * 0.35;
  });
  return { nsfwScore: score, brightness };
}

function startModeration(){
  if(modInterval) return;
  modBadge.classList.remove('hidden');
  remoteStrikes = 0;
  modInterval = setInterval(async () => {
    if(status !== 'connected') return;
    const result = await analyzeFrame(remoteVideo);
    if(!result) return;
    if(result.nsfwScore === null){
      modBadge.textContent = '🌑 video muy oscuro, verificación pausada';
      modBadge.className = 'mod-badge dark';
      return;
    }
    if(result.nsfwScore >= NSFW_THRESHOLD){
      remoteStrikes++;
      modBadge.textContent = `🛡️ contenido sospechoso (${remoteStrikes}/${STRIKES_TO_BAN})`;
      modBadge.className = 'mod-badge flagged';
      if(remoteStrikes >= STRIKES_TO_BAN) handleBan();
    }else{
      remoteStrikes = 0;
      modBadge.textContent = '🛡️ verificación activa';
      modBadge.className = 'mod-badge';
    }
  }, 3000);
}
function stopModeration(){ clearInterval(modInterval); modInterval = null; modBadge.classList.add('hidden'); }

function handleBan(){
  const bannedId = currentCall ? currentCall.peer : null;
  if(bannedId) blockPeer(bannedId);
  stopModeration();
  endCurrentCall();
  stopTimer();
  remoteVideo.srcObject = null;
  setPeerTag(null);
  setStatus('Persona expulsada');
  showOverlay(overlayBanned);
  status = 'searching';
  setTimeout(() => { showOverlay(overlaySearching); beginSearch(); }, 1800);
}

/* =========================================================================
   8. FPS Y PING
   ========================================================================= */
let fpsFrames = 0, fpsValue = 0, lastFpsTime = performance.now(), pingValue = null, statsRAF = null;

function fpsLoop(){
  fpsFrames++;
  const now = performance.now();
  if(now - lastFpsTime >= 1000){
    fpsValue = fpsFrames;
    fpsFrames = 0; lastFpsTime = now;
    updateStatsBadge();
  }
  statsRAF = requestAnimationFrame(fpsLoop);
}
function updateStatsBadge(){
  statsBadge.textContent = `${fpsValue} FPS · ${pingValue !== null ? pingValue + ' ms' : '-- ms'}`;
}
let pingInterval = null;
function startStatsMonitor(){
  if(!statsRAF) statsRAF = requestAnimationFrame(fpsLoop);
  statsBadge.classList.toggle('hidden', !settings.showStats);
  pingInterval = setInterval(async () => {
    if(!currentCall || !currentCall.peerConnection) return;
    try{
      const stats = await currentCall.peerConnection.getStats();
      stats.forEach(r => {
        if(r.type === 'candidate-pair' && r.state === 'succeeded' && r.currentRoundTripTime != null){
          pingValue = Math.round(r.currentRoundTripTime * 1000);
        }
      });
      updateStatsBadge();
    }catch(e){}
  }, 2000);
}
function stopStatsMonitor(){
  cancelAnimationFrame(statsRAF); statsRAF = null;
  clearInterval(pingInterval);
  pingValue = null; fpsValue = 0;
  statsBadge.classList.add('hidden');
}

/* =========================================================================
   9. UI HELPERS
   ========================================================================= */
function showOverlay(which){
  [overlayIdle, overlaySearching, overlayEnded, overlayBanned].forEach(o => o.classList.add('hidden'));
  if(which) which.classList.remove('hidden');
}
function setStatus(text, cls){
  statusText.textContent = text;
  statusPill.className = 'status-pill' + (cls ? ' ' + cls : '');
}
function setPeerTag(country, code){
  if(!country){ peerTag.classList.add('hidden'); return; }
  peerFlag.textContent = countryToFlag(code);
  peerCountry.textContent = country;
  peerTag.classList.remove('hidden');
}
function startTimer(){
  callSeconds = 0;
  timerEl.classList.remove('hidden');
  callTimerInterval = setInterval(() => {
    callSeconds++;
    const m = String(Math.floor(callSeconds/60)).padStart(2,'0');
    const s = String(callSeconds%60).padStart(2,'0');
    timerEl.textContent = `${m}:${s}`;
  }, 1000);
}
function stopTimer(){ clearInterval(callTimerInterval); timerEl.classList.add('hidden'); timerEl.textContent = '00:00'; }

/* =========================================================================
   10. WEBRTC: PEER, MQTT, EMPAREJAMIENTO
   ========================================================================= */
async function init(){
  try{
    localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  }catch(e){
    alert('No se pudo acceder a la cámara/micrófono. Revisa los permisos del navegador.');
    return;
  }
  localVideo.srcObject = localStream;
  startBtn.disabled = true;
  startBtn.textContent = 'Conectando…';
  connectPeer();
}

function connectPeer(){
  const iceServers = settings.privacyRelay ? ICE_SERVERS_RELAY : ICE_SERVERS_NORMAL;
  const config = { iceServers };
  if(settings.privacyRelay) config.iceTransportPolicy = 'relay';

  peer = new Peer(myId, { debug: 0, config });

  peer.on('open', () => connectMqtt());

  peer.on('call', (call) => {
    if(status === 'connected'){ call.close(); return; }
    if(isBlocked(call.peer)){ call.close(); return; }
    stopAnnouncing();
    call.answer(localStream);
    attachCall(call);
  });

  peer.on('connection', (conn) => {
    if(conn.label !== 'chat') return;
    if(isBlocked(conn.peer)) { conn.close(); return; }
    attachChat(conn);
  });

  peer.on('error', (err) => console.warn('Peer error', err));
}

function connectMqtt(){
  mqttClient = mqtt.connect('wss://broker.emqx.io:8084/mqtt', {
    clientId: myId + '-' + Math.random().toString(16).slice(2,8), clean: true, reconnectPeriod: 2000,
  });
  mqttClient.on('connect', () => {
    mqttClient.subscribe(LOBBY_TOPIC);
    nextBtn.disabled = false;
    endBtn.disabled = false;
    beginSearch();
  });
  mqttClient.on('message', (topic, payload) => {
    if(status !== 'searching') return;
    let msg;
    try{ msg = JSON.parse(payload.toString()); }catch(e){ return; }
    if(msg.type !== 'hello' || msg.id === myId) return;
    if(isBlocked(msg.id)) return;

    // filtro de país mutuo: si cualquiera pidió un país específico, debe coincidir
    const myWant = settings.countryFilter;
    const theirWant = msg.want || 'any';
    const iAccept = (myWant === 'any' || msg.code === myWant);
    const theyAccept = (theirWant === 'any' || myCountry.code === theirWant);
    if(!iAccept || !theyAccept) return;

    if(myId < msg.id){
      status = 'connecting';
      stopAnnouncing();
      setPeerTag(msg.country, msg.code);
      const call = peer.call(msg.id, localStream, { metadata: { country: myCountry.name, code: myCountry.code } });
      attachCall(call);
      const conn = peer.connect(msg.id, { label: 'chat' });
      attachChat(conn);
    }
  });
}

function attachCall(call){
  currentCall = call;
  call.on('stream', (remoteStream) => {
    remoteVideo.srcObject = remoteStream;
    status = 'connected';
    showOverlay(null);
    setStatus('En vivo', 'live');
    startTimer();
    startModeration();
    startStatsMonitor();
    resetChat();
    const meta = call.metadata;
    if(meta && meta.country) setPeerTag(meta.country, meta.code);
  });
  call.on('close', () => onPeerLeft());
  call.on('error', () => onPeerLeft());
}

function onPeerLeft(){
  if(status === 'idle') return;
  stopModeration();
  stopTimer();
  stopStatsMonitor();
  remoteVideo.srcObject = null;
  setPeerTag(null);
  setStatus('Desconectado');
  showOverlay(overlayEnded);
  status = 'ended';
  closeChat();
}

function beginSearch(){
  if(!peer || !mqttClient) return;
  status = 'searching';
  remoteVideo.srcObject = null;
  setPeerTag(null);
  setStatus('Buscando…', 'searching');
  const filterLabel = COUNTRIES.find(c => c[0] === settings.countryFilter);
  searchingCountryLabel.textContent = settings.countryFilter === 'any'
    ? 'Explorando cualquier país' : `Buscando en ${filterLabel ? filterLabel[1] : settings.countryFilter}`;
  showOverlay(overlaySearching);

  announceInterval = setInterval(() => {
    if(status !== 'searching' || !mqttClient.connected) return;
    mqttClient.publish(LOBBY_TOPIC, JSON.stringify({
      type: 'hello', id: myId, country: myCountry.name, code: myCountry.code,
      want: settings.countryFilter, ts: Date.now()
    }));
  }, 1200);
}
function stopAnnouncing(){ clearInterval(announceInterval); }

function endCurrentCall(){
  stopAnnouncing();
  stopTimer();
  stopModeration();
  stopStatsMonitor();
  closeChat();
  if(currentCall){ currentCall.close(); currentCall = null; }
}

/* =========================================================================
   11. CHAT
   ========================================================================= */
const chatPanel = document.getElementById('chatPanel');
const chatMessages = document.getElementById('chatMessages');
const chatEmpty = document.getElementById('chatEmpty');
const chatForm = document.getElementById('chatForm');
const chatInput = document.getElementById('chatInput');
const chatSendBtn = document.getElementById('chatSendBtn');
const chatDot = document.getElementById('chatDot');

function attachChat(conn){
  currentChatConn = conn;
  conn.on('open', () => {
    chatInput.disabled = false;
    chatSendBtn.disabled = false;
  });
  conn.on('data', (data) => {
    // Nunca se interpreta como HTML/código: solo texto plano.
    if(data && typeof data.text === 'string'){
      appendChatMessage(data.text.slice(0, 500), 'them');
      if(settings.chatSound) playChatSound();
      if(!chatPanel.classList.contains('open')) chatDot.classList.remove('hidden');
    }
  });
  conn.on('close', () => { chatInput.disabled = true; chatSendBtn.disabled = true; });
}
function resetChat(){
  chatMessages.innerHTML = '';
  chatMessages.appendChild(chatEmpty);
  chatDot.classList.add('hidden');
}
function closeChat(){
  if(currentChatConn){ currentChatConn.close(); currentChatConn = null; }
  chatInput.disabled = true; chatSendBtn.disabled = true;
}
function appendChatMessage(text, who){
  const p = document.createElement('p');
  p.className = 'chat-msg ' + who;
  p.textContent = text; // textContent siempre: nunca se ejecuta como HTML/JS
  chatMessages.appendChild(p);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}
function playChatSound(){
  try{
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination);
    o.frequency.value = 720; g.gain.value = 0.05;
    o.start(); o.stop(ctx.currentTime + 0.08);
  }catch(e){}
}
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if(!text || !currentChatConn) return;
  currentChatConn.send({ text });
  appendChatMessage(text, 'me');
  chatInput.value = '';
});

/* =========================================================================
   12. CONTROLES: mic, cámara, siguiente (con cooldown silencioso), terminar
   ========================================================================= */
startBtn.addEventListener('click', init);
searchAgainBtn.addEventListener('click', () => { showOverlay(overlaySearching); beginSearch(); });

let nextClickTimes = [];
nextBtn.addEventListener('click', () => {
  const now = Date.now();
  nextClickTimes = nextClickTimes.filter(t => now - t < 15000);
  nextClickTimes.push(now);
  const extra = Math.max(0, nextClickTimes.length - 4);
  const delay = Math.min(6000, extra * 1400); // se demora más, sin avisar por qué

  nextBtn.classList.toggle('throttled', delay > 0);
  nextBtn.disabled = true;
  setTimeout(() => {
    endCurrentCall();
    beginSearch();
    nextBtn.disabled = false;
    nextBtn.classList.remove('throttled');
  }, delay || 50);
});

endBtn.addEventListener('click', () => {
  endCurrentCall();
  status = 'idle';
  remoteVideo.srcObject = null;
  setPeerTag(null);
  setStatus('Sin iniciar');
  showOverlay(overlayIdle);
  startBtn.disabled = false;
  startBtn.textContent = 'Buscar persona';
  nextBtn.disabled = true;
  endBtn.disabled = true;
});

let micOn = true, camOn = true;
micBtn.addEventListener('click', () => {
  if(!localStream) return;
  micOn = !micOn;
  localStream.getAudioTracks().forEach(t => t.enabled = micOn);
  micBtn.classList.toggle('off', !micOn);
  micBtn.textContent = micOn ? '🎤' : '🔇';
  micBadge.style.display = micOn ? 'none' : 'flex';
});
camBtn.addEventListener('click', () => {
  if(!localStream) return;
  camOn = !camOn;
  localStream.getVideoTracks().forEach(t => t.enabled = camOn);
  camBtn.classList.toggle('off', !camOn);
  camBtn.textContent = camOn ? '📷' : '🚫';
});

/* =========================================================================
   13. PANEL DE CONFIGURACIÓN
   ========================================================================= */
const settingsPanel = document.getElementById('settingsPanel');
const scrim = document.getElementById('scrim');

function openPanel(panel){
  panel.classList.add('open');
  scrim.classList.add('show');
}
function closeAllPanels(){
  chatPanel.classList.remove('open');
  settingsPanel.classList.remove('open');
  scrim.classList.remove('show');
}
document.getElementById('settingsBtn').addEventListener('click', () => openPanel(settingsPanel));
document.getElementById('settingsCloseBtn').addEventListener('click', closeAllPanels);
document.getElementById('chatToggleBtn').addEventListener('click', () => {
  openPanel(chatPanel);
  chatDot.classList.add('hidden');
});
document.getElementById('chatCloseBtn').addEventListener('click', closeAllPanels);
scrim.addEventListener('click', closeAllPanels);

document.querySelectorAll('.theme-swatch').forEach(sw => {
  sw.addEventListener('click', () => { settings.theme = sw.dataset.theme; saveSettings(); applySettings(); });
});
document.getElementById('setAurora').addEventListener('change', (e) => { settings.aurora = e.target.checked; saveSettings(); applySettings(); });
document.getElementById('setReduceMotion').addEventListener('change', (e) => { settings.reduceMotion = e.target.checked; saveSettings(); applySettings(); });
document.getElementById('setPrivacy').addEventListener('change', (e) => { settings.privacyRelay = e.target.checked; saveSettings(); });
document.getElementById('setStats').addEventListener('change', (e) => { settings.showStats = e.target.checked; saveSettings(); applySettings(); });
document.getElementById('setChatSound').addEventListener('change', (e) => { settings.chatSound = e.target.checked; saveSettings(); });
document.getElementById('setCountryFilter').addEventListener('change', (e) => { settings.countryFilter = e.target.value; saveSettings(); });

document.getElementById('clearBlocklistBtn').addEventListener('click', () => {
  if(confirm('¿Vaciar la lista de personas bloqueadas en este navegador?')){
    localStorage.removeItem(BLOCKLIST_KEY);
    updateBlockCountNote();
  }
});
document.getElementById('resetAllBtn').addEventListener('click', () => {
  if(confirm('Esto borra tu configuración, tu lista de bloqueados y tu aceptación de términos en este navegador. ¿Continuar?')){
    localStorage.removeItem(BLOCKLIST_KEY);
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(AGE_KEY);
    location.reload();
  }
});

/* =========================================================================
   14. INICIALIZACIÓN
   ========================================================================= */
function populateCountrySelect(){
  const sel = document.getElementById('setCountryFilter');
  sel.innerHTML = '';
  COUNTRIES.forEach(([code, label]) => {
    const opt = document.createElement('option');
    opt.value = code; opt.textContent = label;
    sel.appendChild(opt);
  });
}

populateCountrySelect();
applySettings();
updateBlockCountNote();
initGate();

window.addEventListener('beforeunload', () => {
  if(mqttClient) mqttClient.end();
  if(peer) peer.destroy();
});
})();
