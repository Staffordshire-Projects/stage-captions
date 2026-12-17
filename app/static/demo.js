// Demo page (a copy with DEMO=1): a visitor chooses a scene, presses Start, and the app listens to
// Words in the page's language (French pages have lang="fr"; 15 December: bilingual site).
const T = (en, fr) => (document.documentElement.lang === 'fr' ? fr : en);
// the video live and moves the captions on the phone beside it. Each try is private ("room").
// 15 December 2026: "i want a visitor to play with all the videos and try them out";
// "yes use live AI with limits"; no recorded runs.
const $ = (id) => document.getElementById(id);
$('phone').hidden = true;
let phoneScreen = '', info = null, play = null, room = null, audio = null, live = null, player = null;

function toast(text) {
  const t = $('toast'); t.textContent = text; t.style.display = 'block';
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.style.display = 'none'), 6000);
}

function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1);
    return u.searchParams.get('v') || (u.pathname.match(/\/(embed|shorts|live)\/([\w-]+)/) || [])[2] || '';
  } catch { return ''; }
}

function withAuthor(name, author) {
  if (!author) return name;
  const i = name.indexOf(' – ');
  return i < 0 ? `${name} (${author})` : `${name.slice(0, i)} (${author})${name.slice(i)}`;
}
const frName = (p) => withAuthor(p.title_fr || p.title, p.author_fr || p.author);
const enName = (p) => withAuthor(p.title || p.title_fr, p.author || p.author_fr);
const spokenWord = (p) => (p.spoken === 'fr' ? T('French', 'français') : T('English', 'anglais'));

// Sharing a tab's sound works only in Chrome and Edge on a computer (not Safari, Firefox or phones).
const MOBILE = navigator.userAgentData ? navigator.userAgentData.mobile
  : /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const CHROMIUM = navigator.userAgentData
  ? navigator.userAgentData.brands.some((b) => /Chrom|Edge/.test(b.brand))
  : /Chrome\/|Edg\//.test(navigator.userAgent) && !/Firefox|FxiOS|OPR\//.test(navigator.userAgent);
// Browsers built into other apps (such as the browser inside the Claude app, found in testing on 15 December)
// look like Chrome but refuse to share a tab at once.
const IN_APP = /Electron|Claude\/|wv\)|FBAN|FBAV|Instagram|LinkedInApp/.test(navigator.userAgent);
const CAN_SHARE = !MOBILE && CHROMIUM && !IN_APP && !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
const USE_CHROME = T('This browser can’t share a tab’s sound. Open this page in Google Chrome or Microsoft Edge on a computer: copy the address ' + location.host + ' into Chrome or Edge.',
  'Ce navigateur ne peut pas partager le son d’un onglet. Ouvrez cette page dans Google Chrome ou Microsoft Edge sur un ordinateur : copiez l’adresse ' + location.host + ' dans Chrome ou Edge.');

if (!CAN_SHARE) {
  $('cantShare').hidden = false;
  $('cantShare').textContent = MOBILE
    ? T('To try it, open this page on a computer, in Google Chrome or Microsoft Edge. Then you can use this phone as the guest’s phone.',
      'Pour l’essayer, ouvrez cette page sur un ordinateur, dans Google Chrome ou Microsoft Edge. Ce téléphone pourra alors servir de téléphone du public.')
    : USE_CHROME + T(' You can still look at the scenes and the phone here.', ' Vous pouvez tout de même regarder les scènes et le téléphone ici.');
}

async function load() {
  const r = await fetch('/api/demo/plays', { cache: 'no-store' });
  info = await r.json();
  $('runMax').textContent = info.run_max_minutes;
  $('noSpeech').hidden = info.speech_ready;
  const box = $('scenes'); box.innerHTML = '';
  if (!info.plays.length) { box.innerHTML = '<p class="muted">' + T('No scenes yet.', 'Aucune scène pour l’instant.') + '</p>'; return; }
  for (const p of info.plays) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'scene'; b.setAttribute('aria-pressed', 'false'); b.dataset.id = p.id;
    const fr = document.createElement('span'); fr.className = 'fr'; fr.lang = 'fr'; fr.textContent = frName(p);
    const en = document.createElement('span'); en.className = 'en'; en.textContent = enName(p);
    const small = document.createElement('span'); small.className = 'small';
    small.textContent = T('Actors speak ', 'Les comédiens parlent ') + spokenWord(p) + T(' · Captions: ', ' · Sous-titres : ') + p.languages.map((l) => l.name).join(', ');
    b.append(fr);
    if (en.textContent !== fr.textContent) b.append(en);
    b.append(small);
    b.onclick = () => choose(p);
    box.appendChild(b);
  }
}

async function choose(p) {
  if (audio) stopSound();
  const r = await fetch('/api/demo/rooms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id }) });
  if (!r.ok) { toast(await r.text()); return; }
  const made = await r.json();
  play = p; room = made.room; live = null;
  document.querySelectorAll('.scene').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === p.id)));
  $('sceneTitle').textContent = frName(p); $('sceneTitle').lang = 'fr';
  $('sceneFacts').textContent = (enName(p) !== frName(p) ? enName(p) + ' · ' : '') + T('Actors speak ', 'Les comédiens parlent ') + spokenWord(p) + '.';
  $('phone').src = '/d/' + encodeURIComponent(room);
  $('phone').hidden = false; $('phoneEmpty').hidden = true; $('ownPhone').hidden = false;
  $('qr').src = '/qr.svg?d=' + encodeURIComponent(room);
  showVideo(p);
  $('startBtn').disabled = !CAN_SHARE || !info.speech_ready;
  connectState();
  phoneScreen = ''; ending = '';
  render();
  $('next').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- video ----------
function showVideo(p) {
  const box = $('videoBox'); box.innerHTML = ''; player = null;
  const id = youtubeId(p.youtube || '');
  const holder = document.createElement('div'); holder.className = 'video'; box.appendChild(holder);
  const make = () => {
    player = new YT.Player(holder, {
      host: 'https://www.youtube-nocookie.com', videoId: id,
      playerVars: { rel: 0, cc_load_policy: 0, origin: location.origin },
      events: {
        onReady: (e) => captionsOff(e.target),
        onStateChange: (e) => {
          if (e.data === 1) captionsOff(e.target);                       // playing: keep YouTube's captions off
          if (e.data === 0 && audio) setTimeout(() => { if (audio) { stopSound(); toast(T('The video ended, so the try ended. Choose a scene to try another.', 'La vidéo est terminée, donc l’essai aussi. Choisissez une scène pour en essayer une autre.')); } }, 4000);
        },
      } });
    const f = box.querySelector('iframe'); if (f) { f.className = 'video'; f.title = T('Video: ', 'Vidéo : ') + enName(p); }
  };
  if (window.YT && window.YT.Player) { make(); return; }
  window.onYouTubeIframeAPIReady = make;
  if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc);
  }
}
// YouTube's own captions would distract from ours.
function captionsOff(p) { try { p.unloadModule('captions'); p.unloadModule('cc'); } catch { /* not ready */ } }

// ---------- what the phones see (public state of this try) ----------
let stateWs = null;
function connectState() {
  if (stateWs) { stateWs.onclose = null; stateWs.close(); }
  const mine = room;
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?d=' + encodeURIComponent(mine));
  stateWs = ws;
  ws.onmessage = (e) => { if (room === mine) { live = JSON.parse(e.data); render(); } };
  ws.onclose = () => { if (stateWs === ws && room === mine) setTimeout(() => { if (room === mine) connectState(); }, 3000); };
}

const STATUS = {
  ready: [T('Ready', 'Prêt'), T('Press Start. The video plays by itself.', 'Appuyez sur Démarrer. La vidéo joue toute seule.'), ''],
  starting: [T('Starting…', 'Démarrage…'), T('Connecting to the listening service.', 'Connexion au service d’écoute.'), 'warn'],
  listening: [T('Listening', 'Écoute'), '', 'live'],
  reconnecting: [T('Reconnecting…', 'Reconnexion…'), T('The listening service connection dropped. Trying again.', 'La connexion au service d’écoute a été coupée. Nouvel essai.'), 'warn'],
  failed: [T('Stopped', 'Arrêté'), T('Listening failed. Press Start to try again.', 'L’écoute a échoué. Appuyez sur Démarrer pour réessayer.'), 'warn'],
  stopped: [T('Stopped', 'Arrêté'), T('Press Start to try again, or choose another scene.', 'Appuyez sur Démarrer pour réessayer, ou choisissez une autre scène.'), ''],
};
let ending = '';     // why the server ended the try, shown until the next Start

function render() {
  const running = !!audio;
  const status = live ? live.status : 'ready';
  let [text, detail, cls] = STATUS[status] || [status, '', ''];
  if (status === 'listening') {
    detail = live.script ? T(`Following the script: line ${live.script.line + 1} of ${live.script.of}.`, `Suit le texte : réplique ${live.script.line + 1} sur ${live.script.of}.`)
      : T('Captions begin once the app recognizes a line. This can take a few lines.', 'Les sous-titres commencent dès que l’application reconnaît une réplique. Cela peut prendre quelques répliques.');
  }
  if (!running && ending) { text = T('Stopped', 'Arrêté'); detail = ending; cls = ''; }
  if (!CAN_SHARE) detail = T('Open this page in Chrome or Edge on a computer to start a try.', 'Ouvrez cette page dans Chrome ou Edge sur un ordinateur pour faire un essai.');
  else if (!room) detail = T('Choose a scene first.', 'Choisissez d’abord une scène.');
  $('dot').className = 'dot ' + cls;
  $('statusText').textContent = text;
  $('statusDetail').textContent = detail;
  $('hearingBox').hidden = !running;
  const btn = $('startBtn');
  btn.className = running ? 'big stop' : 'primary big';
  btn.querySelector('span').textContent = running ? T('Stop', 'Arrêter') : T('Start', 'Démarrer');
  guide(running, status);
}

// The yellow box: one clear next step (15 December: after Start she "didn't know what to do").
function guide(running, status) {
  const phoneReady = phoneScreen === 'read';
  let text, glow = null;
  if (!room) text = T('choose a scene in step 1.', 'choisissez une scène à l’étape 1.');
  else if (!CAN_SHARE) text = T('open this page in Google Chrome or Microsoft Edge on a computer to try it.', 'ouvrez cette page dans Google Chrome ou Microsoft Edge sur un ordinateur pour l’essayer.');
  else if (!running && ending) { text = ending + T(' Then press Start in step 3, or choose another scene.', ' Puis appuyez sur Démarrer à l’étape 3, ou choisissez une autre scène.'); glow = 'startCard'; }
  else if (!running && !phoneReady) { text = T('on the phone in step 2, or on your own phone after scanning the code, tap a language, then a text size, then Start captions. Then press Start in step 3.', 'sur le téléphone de l’étape 2, ou sur votre propre téléphone après avoir scanné le code, touchez une langue, puis une taille de texte, puis Afficher les sous-titres. Puis appuyez sur Démarrer à l’étape 3.'); glow = 'phoneCard'; }
  else if (!running) { text = T('press Start in step 3. Chrome asks to share this tab: click Share.', 'appuyez sur Démarrer à l’étape 3. Chrome demande de partager cet onglet : cliquez sur Partager.'); glow = 'startCard'; }
  else if (!audio.opened) text = T('click Share in the box Chrome shows. The video then starts.', 'cliquez sur Partager dans la fenêtre de Chrome. La vidéo démarre ensuite.');
  else if (!phoneReady) { text = T('set up the phone in step 2 (a language, a text size, then Start captions) to see the captions.', 'préparez le téléphone à l’étape 2 (une langue, une taille de texte, puis Afficher les sous-titres) pour voir les sous-titres.'); glow = 'phoneCard'; }
  else if (status === 'listening' && live && live.script) { text = T('watch the phone. The captions follow the video by themselves. Press Stop when you’ve seen enough.', 'regardez le téléphone. Les sous-titres suivent la vidéo tout seuls. Appuyez sur Arrêter quand vous en avez assez vu.'); glow = 'phoneCard'; }
  else { text = T('watch the phone. The first caption appears once the computer recognizes a line. This can take a few lines.', 'regardez le téléphone. Le premier sous-titre apparaît dès que l’ordinateur reconnaît une réplique. Cela peut prendre quelques répliques.'); glow = 'phoneCard'; }
  $('nextText').textContent = text.charAt(0).toUpperCase() + text.slice(1);
  for (const id of ['phoneCard', 'startCard']) $(id).classList.toggle('glow', id === glow);
}

// The phone inside this page says which screen it shows (language, size, or captions).
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== $('phone').contentWindow || !e.data) return;
  if (typeof e.data.demoPhone === 'string') { phoneScreen = e.data.demoPhone; render(); }
});

// ---------- sound ----------
const WORKLET = `
class Pcm16 extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(1600); this.n = 0; this.sum = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const v = Math.max(-1, Math.min(1, ch[i]));
      this.buf[this.n++] = v < 0 ? v * 0x8000 : v * 0x7fff;
      this.sum += v * v;
      if (this.n === this.buf.length) {
        this.port.postMessage({ pcm: this.buf.buffer, level: Math.sqrt(this.sum / this.n) }, [this.buf.buffer]);
        this.buf = new Int16Array(1600); this.n = 0; this.sum = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm16', Pcm16);`;

function shareNoteOk() {
  return new Promise((resolve) => {
    const d = $('shareNote');
    const done = (ok) => { d.close(); $('shareGo').onclick = $('shareCancel').onclick = d.oncancel = null; resolve(ok); };
    $('shareGo').onclick = () => done(true);
    $('shareCancel').onclick = () => done(false);
    d.oncancel = () => done(false);
    d.showModal(); $('shareGo').focus();
  });
}

let lastSound = 0, asked = 0;
setInterval(() => {
  if (!audio) return;
  if (audio.lostSince) { $('soundHint').textContent = T('Connection lost. Reconnecting…', 'Connexion perdue. Reconnexion…'); return; }
  const quiet = Date.now() - Math.max(lastSound, audio.started) > 4000;
  $('soundHint').textContent = quiet ? T('No sound yet. Is the video playing, with its volume up?', 'Pas encore de son. La vidéo joue-t-elle, avec le volume monté?') : T('Sound is coming in.', 'Le son arrive.');
}, 1000);

async function start() {
  if (!room) throw new Error(T('Choose a scene first.', 'Choisissez d’abord une scène.'));
  if (!(await shareNoteOk())) return;
  asked = Date.now();
  const shared = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, preferCurrentTab: true, selfBrowserSurface: 'include' });
  shared.getVideoTracks().forEach((t) => t.stop());
  if (!shared.getAudioTracks().length) {
    shared.getTracks().forEach((t) => t.stop());
    throw new Error(T('No sound was shared. Press Start again and turn on "Also share tab audio".', 'Aucun son n’a été partagé. Appuyez de nouveau sur Démarrer et activez « Partager aussi l’audio de l’onglet ».'));
  }
  const stream = new MediaStream(shared.getAudioTracks());
  // "Stop sharing" in the browser's bar ends the try.
  stream.getAudioTracks()[0].addEventListener('ended', () => { if (audio && audio.stream === stream) stopSound(); });
  const ctx = new AudioContext({ sampleRate: 16000 });
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
  await ctx.audioWorklet.addModule(url);
  const node = new AudioWorkletNode(ctx, 'pcm16');
  ctx.createMediaStreamSource(stream).connect(node);
  const bars = [...$('meter').children];
  node.port.onmessage = (e) => {
    const ws = audio && audio.ws;
    if (ws && ws.readyState === 1) ws.send(e.data.pcm);
    if (e.data.level > 0.01) lastSound = Date.now();
    const lit = Math.min(bars.length, Math.round(e.data.level * 40));
    bars.forEach((b, i) => b.classList.toggle('on', i < lit));
  };
  ending = '';
  audio = { stream, ctx, room, started: Date.now(), opened: false, lostSince: null, tries: 0, retry: null };
  openSound(audio);
  render();
}

// The sound link. If it drops after working, it is opened again by itself for up to a minute.
function openSound(a) {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/demo-audio?d=' + encodeURIComponent(a.room));
  ws.binaryType = 'arraybuffer';
  a.ws = ws;
  ws.onopen = () => {
    if (audio !== a || a.ws !== ws) return;
    a.opened = true; a.lostSince = null; a.tries = 0;
    if (player && player.playVideo) { try { player.playVideo(); } catch { /* the visitor can press play */ } }
    render();
  };
  ws.onclose = (e) => {
    if (audio !== a || a.ws !== ws) return;
    if (e.reason || !a.opened) {          // a limit was reached, or it never connected
      ending = e.reason || T('Could not connect. Check the internet, then press Start again.', 'Connexion impossible. Vérifiez Internet, puis appuyez de nouveau sur Démarrer.');
      stopSound();
      if (player && player.pauseVideo) { try { player.pauseVideo(); } catch { /* fine */ } }
      return;
    }
    a.lostSince = a.lostSince || Date.now();
    if (Date.now() - a.lostSince > 60000) { ending = T('The connection was lost. Press Start to try again.', 'La connexion a été perdue. Appuyez sur Démarrer pour réessayer.'); stopSound(); return; }
    a.tries++;
    a.retry = setTimeout(() => { if (audio === a) openSound(a); }, Math.min(1000 * a.tries, 5000));
    render();
  };
}

function stopSound() {
  if (!audio) return;
  const a = audio; audio = null;
  clearTimeout(a.retry);
  a.stream.getTracks().forEach((t) => t.stop());
  a.ctx.close();
  if (a.ws && a.ws.readyState <= 1) a.ws.close(1000, 'stop');   // 1000: Stop pressed, the try ends now
  [...$('meter').children].forEach((b) => b.classList.remove('on'));
  render();
}

$('startBtn').addEventListener('click', async () => {
  if (audio) { stopSound(); if (player && player.pauseVideo) { try { player.pauseVideo(); } catch { /* fine */ } } return; }
  try { await start(); }
  catch (err) {
    stopSound();
    // A refusal within a second means the browser said no by itself (no share box was shown).
    const refusedAtOnce = err.name === 'NotAllowedError' && Date.now() - asked < 1000;
    ending = err.name === 'NotSupportedError' || refusedAtOnce ? USE_CHROME
      : err.name === 'NotAllowedError' ? T('Sharing was cancelled. Press Start and click Share to try again.', 'Le partage a été annulé. Appuyez sur Démarrer et cliquez sur Partager pour réessayer.')
      : (err.message || T('Could not start.', 'Impossible de démarrer.'));
    render();
  }
});

// Français / English reloads the page: not in the middle of a try.
document.querySelectorAll('a[href^="/lang/"]').forEach((a) => a.addEventListener('click', (e) => {
  if (audio) { e.preventDefault(); toast(T('Press Stop before changing the language.', 'Appuyez sur Arrêter avant de changer de langue.')); }
}));
load().catch(() => { $('scenes').innerHTML = '<p class="muted">' + T('The scenes could not be loaded. Please reload the page.', 'Les scènes n’ont pas pu être chargées. Veuillez recharger la page.') + '</p>'; });
render();
