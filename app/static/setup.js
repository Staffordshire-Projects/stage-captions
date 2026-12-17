// Setup page: choose production, play video, send sound to the server, watch status.
// Words in the page's language (French pages have lang="fr"; 15 December: bilingual site).
const T = (en, fr) => (document.documentElement.lang === 'fr' ? fr : en);
const $ = (id) => document.getElementById(id);
let overview = null, live = null, audio = null, previewLang = T('en', 'fr');
// The production this computer runs. Several productions can run at once, each from its own computer.
let PID = new URLSearchParams(location.search).get('p') || '';
const Q = () => '?p=' + encodeURIComponent(PID);

function toast(text) {
  const t = $('toast'); t.textContent = text; t.style.display = 'block';
  clearTimeout(toast.timer); toast.timer = setTimeout(() => (t.style.display = 'none'), 4000);
}

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (r.status === 401) { location.href = '/login?next=/setup'; throw new Error('signed out'); }
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1);
    return u.searchParams.get('v') || (u.pathname.match(/\/(embed|shorts|live)\/([\w-]+)/) || [])[2] || '';
  } catch { return ''; }
}

function langName(code) {
  const p = live && live.production;
  const l = p && p.languages.find((x) => x.code === code);
  return l ? l.name : code;
}

// Staff see each play under its own name, in the language the actors speak (19 November:
// the English names of the Molière plays made the list "unrecognizable").
function staffName(p) {
  return (p.spoken === 'fr' && p.title_fr) ? withAuthor(p.title_fr, p.author_fr || p.author) : withAuthor(p.title, p.author || p.author_fr);
}
// A play's name with its author or speaker in brackets after the title itself, before any
// " – " detail: "Le Médecin malgré lui (Molière) – Dario Fo (6 min)" (19 November).
function withAuthor(name, author) {
  if (!author) return name;
  const i = name.indexOf(' – ');
  return i < 0 ? `${name} (${author})` : `${name.slice(0, i)} (${author})${name.slice(i)}`;
}


async function load() {
  overview = await api('/api/overview' + (PID ? Q() : ''));
  // Each role sees only what it can use (operator, manager, admin; 10 December).
  const rank = { operator: 0, manager: 1, admin: 2 }[overview.role] || 0;
  $('navCaptions').hidden = $('navPasswords').hidden = rank < 1;
  $('settings').hidden = rank < 2;
  if (!PID || !overview.productions.find((x) => x.id === PID)) PID = overview.settings.active || (overview.productions[0] || {}).id || '';
  history.replaceState(null, '', PID ? '/setup' + Q() : '/setup');
  $('nokey').hidden = overview.speech_ready;
  $('practice').hidden = !overview.practice;
  const sel = $('production');
  sel.innerHTML = '';
  if (!overview.productions.length) {
    sel.innerHTML = '<option value="">' + T('No productions yet. Add one under Productions and captions.', 'Aucune production pour l’instant. Ajoutez-en une sous Productions et sous-titres.') + '</option>';
  }
  for (const p of overview.productions) {
    const o = document.createElement('option');
    o.value = p.id;
    o.textContent = staffName(p) + (p.count ? '' : T(' (no captions yet)', ' (pas encore de sous-titres)')) + ((overview.running || []).includes(p.id) ? T(' · captions running', ' · sous-titres en marche') : '');
    sel.appendChild(o);
  }
  sel.value = PID;
  const base = overview.public_url.replace(/^https?:\/\//, '');
  $('address').textContent = PID ? base + '/p/' + PID : base;
  $('fullAddress').textContent = $('address').textContent;
  $('nextAddress').textContent = base + '/next' + (PID ? Q() : '');
  document.querySelectorAll('img[src^="/qr.svg"]').forEach((img) => { img.src = '/qr.svg' + (PID ? Q() : ''); });
  document.querySelector('a[href^="/setup/sign"]').href = '/setup/sign' + (PID ? Q() : '');
  document.querySelector('a[href^="/next"]').href = '/next' + (PID ? Q() : '');
  $('aiOffered').checked = overview.settings.ai_offered;
  $('humanEnabled').checked = overview.settings.human_enabled;
  $('noiseFilter').checked = !!overview.settings.noise_filter;
  $('theatreName').value = overview.theatre || '';
  $('humanBox').hidden = !overview.settings.human_enabled;
  showTranslation();
  showProduction();
}

function showProduction() {
  const p = overview.productions.find((x) => x.id === PID);
  const facts = $('facts'); facts.innerHTML = '';
  const box = $('videoBox'); box.innerHTML = '';
  if (!p) return;
  const spoken = p.spoken === 'fr' ? T('French', 'français') : T('English', 'anglais');
  const chips = [T('Actors speak: ', 'Les comédiens parlent : ') + spoken,
    T('Phones can show: ', 'Les téléphones peuvent montrer : ') + (p.languages.map((l) => '\u2068' + l.name + '\u2069').join(', ') || T('no captions yet', 'pas encore de sous-titres')),
    p.count + T(' lines', ' répliques')];
  for (const c of chips) { const s = document.createElement('span'); s.className = 'chip'; s.textContent = c; facts.appendChild(s); }
  const id = youtubeId(p.youtube || '');
  if (id) {
    const f = document.createElement('iframe');
    f.className = 'video'; f.title = T('Video: ', 'Vidéo : ') + p.title;
    // cc_load_policy=0 asks for no YouTube captions; captionsOff() also turns them off once it plays,
    // because YouTube can still show them if the viewer's own YouTube setting says so.
    f.id = 'ytVideo';
    f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?rel=0&cc_load_policy=0&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.appendChild(f);
    captionsOff();
  } else {
    box.innerHTML = '<div class="video" style="display:flex;align-items:center;justify-content:center;color:#C9CFD8">' + T('No video link for this production yet.', 'Pas encore de lien vidéo pour cette production.') + '</div>';
  }
  const langs = p.languages.length ? p.languages : [{ code: 'en', name: 'English' }];
  const pl = $('previewLang'); pl.innerHTML = '';
  for (const l of langs) { const o = document.createElement('option'); o.value = l.code; o.lang = l.code; o.textContent = l.name; pl.appendChild(o); }
  if (!langs.find((l) => l.code === previewLang)) previewLang = langs[0].code;
  pl.value = previewLang;
}

// Keeps YouTube's own captions off: they would distract from ours.
function captionsOff() {
  const attach = () => {
    const f = $('ytVideo'); if (!f || f.dataset.yt) return;
    f.dataset.yt = '1';
    const off = (p) => { try { p.unloadModule('captions'); p.unloadModule('cc'); } catch { /* not ready */ } };
    const player = new YT.Player(f, { events: {
      onReady: (e) => off(e.target),
      onStateChange: (e) => { if (e.data === 1) off(e.target); },   // 1: playing
      onApiChange: (e) => off(e.target) } });
  };
  if (window.YT && window.YT.Player) return attach();
  const before = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => { if (before) before(); attach(); };
  if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
    const sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(sc);
  }
}

$('production').addEventListener('change', async (e) => {
  if (audio) { toast(T('Stop captions on this computer before choosing another production.', 'Arrêtez les sous-titres sur cet ordinateur avant de choisir une autre production.')); e.target.value = PID; return; }
  PID = e.target.value;
  try { await api('/api/active', { id: PID }); await load(); connectControl(); }
  catch (err) { toast(err.message); }
});
$('previewLang').addEventListener('change', (e) => { previewLang = e.target.value; render(); });
try { const saved = localStorage.getItem('odc_source'); if (saved === 'tab' || saved === 'mic') $('source').value = saved; } catch { /* optional */ }
// Phones and tablets can't share a page's sound (Chrome on Android refuses at once, with a
// misleading "cancelled" error), so the video choice is turned off there and the microphone is
// used (9 December: on a Pixel 9 the video played but "What phones see" never changed).
const CAN_SHARE_TAB = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia)
  && !(navigator.userAgentData ? navigator.userAgentData.mobile : /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent))
  && !(/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // iPad asking for the desktop site
if (!CAN_SHARE_TAB) {
  const tab = $('source').querySelector('option[value="tab"]');
  tab.disabled = true; tab.textContent = T('The video on this page (computers only)', 'La vidéo de cette page (ordinateurs seulement)');
  $('source').value = 'mic';
  $('phoneNote').hidden = false;
}
// A live show uses a microphone and has no video: hide the video step and say so.
// On a phone the video stays, so the microphone can hear it played out loud.
function showSource() {
  const mic = $('source').value === 'mic';
  $('videoCard').hidden = mic && CAN_SHARE_TAB;
  $('phones-h').textContent = (mic ? '2' : '3') + T('. Guests scan the code', '. Le public scanne le code');
  STATUS.ready[1] = mic ? T('Press Start captions when the play begins.', 'Appuyez sur Démarrer les sous-titres quand la pièce commence.')
    : T('Press Start captions, then play the video.', 'Appuyez sur Démarrer les sous-titres, puis lancez la vidéo.');
  if (!audio && (!live || live.status === 'ready')) $('statusDetail').textContent = STATUS.ready[1];
}
$('source').addEventListener('change', (e) => {
  showSource();
  try { localStorage.setItem('odc_source', e.target.value); } catch { /* optional */ }
  if (audio) toast(T('Stop captions, then start again to use the new sound source.', 'Arrêtez les sous-titres, puis redémarrez-les pour utiliser la nouvelle source du son.'));
});

// Explains the browser's own share box before it opens.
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
$('aiOffered').addEventListener('change', async (e) => { await api('/api/settings', { ai_offered: e.target.checked }); });
$('saveTheatre').addEventListener('click', async () => {
  await api('/api/settings', { theatre_name: $('theatreName').value });
  location.reload();     // every heading shows the new name
});

$('noiseFilter').addEventListener('change', async (e) => {
  await api('/api/settings', { noise_filter: e.target.checked }); });
$('humanEnabled').addEventListener('change', async (e) => {
  await api('/api/settings', { human_enabled: e.target.checked }); $('humanBox').hidden = !e.target.checked; });
// Translation model for AI guesses: choose, try, then use.
function showTranslation() {
  const t = overview.translation || {}, chosen = overview.settings.translate_model || '';
  const sel = $('translateModel');
  const known = [...sel.options].some((o) => o.value === chosen);
  sel.value = known ? chosen : 'other';
  $('otherModel').value = known ? '' : chosen;
  $('otherModelBox').hidden = sel.value !== 'other';
  sel.options[0].textContent = T('Standard (from the server settings: ', 'Standard (selon les réglages du serveur : ') + (t.default || T('none', 'aucun')) + ')';
  const off = t.service !== 'openrouter';
  ['translateModel', 'otherModel', 'tryModel', 'useModel'].forEach((id) => { $(id).disabled = off; });
  $('translateNote').textContent = off
    ? T('Translation needs OPENROUTER_API_KEY in the server settings.', 'La traduction a besoin d’OPENROUTER_API_KEY dans les réglages du serveur.')
    : T('Now using: ', 'Modèle utilisé : ') + t.model + T('. A change takes effect right away, for every production.', '. Un changement s’applique tout de suite, à toutes les productions.');
}
function chosenModel() {
  const v = $('translateModel').value;
  return v === 'other' ? $('otherModel').value.trim() : v;
}
$('translateModel').addEventListener('change', (e) => {
  $('otherModelBox').hidden = e.target.value !== 'other'; $('tryResult').textContent = '';
  if (e.target.value === 'other') $('otherModel').focus();
});
$('tryModel').addEventListener('click', async () => {
  const box = $('tryResult');
  if ($('translateModel').value === 'other' && !chosenModel()) { box.textContent = T('Type a model name first.', 'Tapez d’abord un nom de modèle.'); return; }
  box.textContent = T('Trying…', 'Essai en cours…'); $('tryModel').disabled = true;
  try {
    const r = await api('/api/try-translation', { model: chosenModel() || (overview.translation || {}).default });
    box.innerHTML = '';
    if (!r.ok) { box.textContent = T('That model didn\'t work: ', 'Ce modèle n’a pas fonctionné : ') + r.problem; return; }
    const head = document.createElement('b'); head.textContent = r.model + T(' worked:', ' a fonctionné :'); box.appendChild(head);
    for (const x of r.results) {
      const d = document.createElement('div');
      d.textContent = x.from + ' → ' + x.to;
      box.appendChild(d);
    }
  } catch (err) { box.textContent = err.message; }
  finally { $('tryModel').disabled = false; }
});
$('useModel').addEventListener('click', async () => {
  if ($('translateModel').value === 'other' && !chosenModel()) { $('tryResult').textContent = T('Type a model name first.', 'Tapez d’abord un nom de modèle.'); return; }
  try {
    const s = await api('/api/settings', { translate_model: chosenModel() });
    overview.settings = s; overview = await api('/api/overview' + (PID ? Q() : '')); showTranslation();
    toast(T('Translation model saved.', 'Modèle de traduction enregistré.'));
  } catch (err) { toast(err.message); }
});
$('muteBtn').addEventListener('click', () => api('/api/mute', { p: PID, muted: !(live && live.ai_muted) }));
$('fullBtn').addEventListener('click', () => { $('full').hidden = false; });
$('closeFull').addEventListener('click', () => { $('full').hidden = true; });

const STATUS = {
  ready: [T('Ready', 'Prêt'), T('Press Start captions, then play the video.', 'Appuyez sur Démarrer les sous-titres, puis lancez la vidéo.'), ''],
  starting: [T('Starting…', 'Démarrage…'), T('Connecting to the listening service.', 'Connexion au service d’écoute.'), 'warn'],
  listening: [T('Live', 'En direct'), '', 'live'],
  reconnecting: [T('Reconnecting…', 'Reconnexion…'), T('The listening service connection dropped. Trying again.', 'La connexion au service d’écoute a été coupée. Nouvel essai.'), 'warn'],
  failed: [T('Stopped: listening failed', 'Arrêté : l’écoute a échoué'), T('Check the internet connection, then press Start captions again.', 'Vérifiez la connexion Internet, puis appuyez de nouveau sur Démarrer les sous-titres.'), 'warn'],
  stopped: [T('Stopped', 'Arrêté'), T('Press Start captions to begin again.', 'Appuyez sur Démarrer les sous-titres pour recommencer.'), ''],
};

function render() {
  if (!live) return;
  const running = !!audio;
  const [text, detail, cls] = STATUS[live.status] || [live.status, '', ''];
  $('dot').className = 'dot ' + cls;
  let statusText = text, statusDetail = detail;
  if (live.status === 'listening') {
    const fr = live.production && live.production.spoken === 'fr';
    statusText = T('Live: hearing ' + (fr ? 'French' : 'English'), 'En direct : écoute en ' + (fr ? 'français' : 'anglais'));
    statusDetail = live.manual ? T('A person is cueing (backup Next). Automatic captions are paused.', 'Une personne envoie les répliques (avance manuelle de secours). Les sous-titres automatiques sont en pause.')
      : live.script ? T(`Following the script at line ${live.script.line + 1} of ${live.script.of}.`, `Suit le texte à la réplique ${live.script.line + 1} sur ${live.script.of}.`)
      : T('Listening. Captions begin once the app recognizes a line.', 'Écoute en cours. Les sous-titres commencent dès que l’application reconnaît une réplique.');
    if (live.resting) {   // a long quiet, such as an interval: nothing is charged, nothing to press
      statusText = T('Live: resting during a quiet spell', 'En direct : pause pendant un moment calme');
      statusDetail = T('No words for a few minutes. Listening starts again by itself when there is sound. Nothing to press.', 'Aucun mot depuis quelques minutes. L’écoute reprend toute seule quand il y a du son. Rien à faire.');
    }
  }
  if (live.detail && live.status !== 'listening') statusDetail = live.detail;
  $('hearingBox').hidden = !running;
  const sp = live.production && live.production.spoken, g0 = live.guess;
  const heard = (g0 && g0.heard && (g0.heard[sp] || Object.values(g0.heard)[0])) || live.heard_recent;
  $('hearing').textContent = heard || T('nothing yet', 'rien pour l’instant');
  $('statusText').textContent = statusText;
  $('statusDetail').textContent = statusDetail;
  const btn = $('startBtn');
  btn.className = running ? 'big stop' : 'primary big';
  btn.querySelector('span').textContent = running ? T('Stop captions', 'Arrêter les sous-titres') : T('Start captions', 'Démarrer les sous-titres');
  $('phoneCount').textContent = live.phones + T(live.phones === 1 ? ' phone connected' : ' phones connected', live.phones > 1 ? ' téléphones connectés' : ' téléphone connecté');
  $('previewLangName').textContent = langName(previewLang); $('previewLangName').lang = previewLang;
  const RTL = ['ar', 'he', 'fa', 'ur', 'ps', 'yi'];
  const LATIN = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'pl', 'tl', 'vi', 'tr', 'so', 'ht'];
  for (const id of ['pvWho', 'pvLine', 'pvHeard', 'pvGuess']) { $(id).lang = previewLang; $(id).dir = RTL.includes(previewLang) ? 'rtl' : 'ltr'; }
  $('pvWho').parentElement.classList.toggle('latin', LATIN.includes(previewLang));
  const s = live.script;
  $('pvWho').textContent = s ? ((s.names && s.names[previewLang]) || s.speaker) : '';
  $('pvLine').textContent = s ? (s.text[previewLang] || '') : (live.paused ? T('Captions paused', 'Sous-titres en pause') : T('Waiting for the first line.', 'En attente de la première réplique.'));
  const g = live.guess;
  // Same as the phones: one plain line, no quotation marks or purple guess (18 November).
  $('pvHeard').textContent = live.ai_muted ? T('Muted', 'Coupé') : g ? (g.heard[previewLang] || '') : '';
  $('pvGuess').textContent = '';
  $('muteBtn').textContent = live.ai_muted ? T('Unmute AI guesses', 'Réactiver les suppositions de l’IA') : T('Mute AI guesses', 'Couper les suppositions de l’IA');
}

let control = null;
function connectControl() {
  if (control) { control.onclose = null; control.close(); }
  if (!PID) return;
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/control' + Q());
  control = ws;
  ws.onmessage = (e) => { if (control === ws) { live = JSON.parse(e.data); render(); } };
  ws.onclose = () => { if (control === ws) setTimeout(connectControl, 2000); };
}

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

// Practice mode: no microphone or video sound is needed; send silence to keep the link open.
function silentStream() {
  const c = new AudioContext();
  const dest = c.createMediaStreamDestination(), osc = c.createOscillator(), g = c.createGain();
  g.gain.value = 0; osc.connect(g).connect(dest); osc.start();
  dest.stream.practiceCtx = c;
  return dest.stream;
}

async function getSound(source) {
  if (source === 'tab') {
    const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true, preferCurrentTab: true, selfBrowserSurface: 'include' });
    s.getVideoTracks().forEach((t) => t.stop());
    if (!s.getAudioTracks().length) { s.getTracks().forEach((t) => t.stop()); throw new Error(T('No sound was shared. Press Start captions again and turn on "Also share tab audio".', 'Aucun son n’a été partagé. Appuyez de nouveau sur Démarrer les sous-titres et activez « Partager aussi l’audio de l’onglet ».')); }
    return new MediaStream(s.getAudioTracks());
  }
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1 } });
}

let lastSound = 0;
setInterval(() => {
  if (!audio) { $('soundHint').textContent = ''; return; }
  if (overview && overview.practice) { $('soundHint').textContent = T('Practice mode: no sound needed.', 'Mode d’essai : aucun son nécessaire.'); return; }
  if (audio.lostSince) { $('soundHint').textContent = T('Connection to the server lost. Reconnecting… Keep the video playing.', 'Connexion au serveur perdue. Reconnexion… Laissez la vidéo jouer.'); return; }
  const quiet = Date.now() - Math.max(lastSound, audio.started) > 4000;
  $('soundHint').textContent = !quiet ? T('Sound is coming in.', 'Le son arrive.')
    : $('source').value === 'tab' ? T('No sound yet. Is the video playing, with its volume up?', 'Pas encore de son. La vidéo joue-t-elle, avec le volume monté?')
    : T('No sound yet. Check the microphone is plugged in and the sound is loud enough.', 'Pas encore de son. Vérifiez que le micro est branché et que le son est assez fort.');
}, 1000);

async function start() {
  if (!overview.speech_ready) throw new Error(T('The speech service key is not set on the server yet.', 'La clé du service de reconnaissance vocale n’est pas encore réglée sur le serveur.'));
  if (!PID) throw new Error(T('Choose a production first.', 'Choisissez d’abord une production.'));
  if (!overview.practice && $('source').value === 'tab' && !(await shareNoteOk())) return;
  const stream = overview.practice ? silentStream() : await getSound($('source').value);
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
  let lock = null;
  try { lock = await navigator.wakeLock.request('screen'); } catch { /* optional */ }
  audio = { stream, ctx, lock, started: Date.now(), opened: false, lostSince: null, tries: 0, retry: null };
  openSound(audio);
  render();
}

// The link that carries the sound to the server. If it drops after working, it is opened
// again by itself (for up to 2 minutes), so a short internet blink does not stop captions.
const GIVE_UP_MS = 120000;
function openSound(a) {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/audio' + Q());
  ws.binaryType = 'arraybuffer';
  a.ws = ws;
  ws.onopen = () => {
    if (audio !== a || a.ws !== ws) return;
    if (a.lostSince) toast(T('Connected again. Captions continue.', 'Reconnecté. Les sous-titres continuent.'));
    a.opened = true; a.lostSince = null; a.tries = 0;
    render();
  };
  ws.onclose = (e) => {
    if (audio !== a || a.ws !== ws) return;
    if (e.reason || !a.opened) {          // the server said why, or it never connected
      stopSound();
      toast(e.reason || T('Could not connect to the server. Check the internet, then press Start captions again.', 'Impossible de joindre le serveur. Vérifiez Internet, puis appuyez de nouveau sur Démarrer les sous-titres.'));
      return;
    }
    a.lostSince = a.lostSince || Date.now();
    if (Date.now() - a.lostSince > GIVE_UP_MS) {
      stopSound();
      toast(T('Captions stopped: no connection to the server for 2 minutes. Press Start captions to try again.', 'Sous-titres arrêtés : aucune connexion au serveur depuis 2 minutes. Appuyez sur Démarrer les sous-titres pour réessayer.'));
      return;
    }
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
  if (a.stream.practiceCtx) a.stream.practiceCtx.close();
  a.ctx.close();
  if (a.ws && a.ws.readyState <= 1) a.ws.close(1000, 'stop');   // 1000: Stop pressed, captions end now
  if (a.lock) a.lock.release().catch(() => {});
  [...$('meter').children].forEach((b) => b.classList.remove('on'));
  render();
}

$('startBtn').addEventListener('click', async () => {
  if (audio) { stopSound(); return; }
  try { await start(); }
  catch (err) {
    stopSound();
    toast(err.name === 'NotAllowedError'
      ? ($('source').value === 'tab' ? T('Sharing was cancelled. Press Start captions to try again.', 'Le partage a été annulé. Appuyez sur Démarrer les sous-titres pour réessayer.')
        : T('Please allow the microphone, then press Start captions again.', 'Veuillez autoriser le micro, puis appuyez de nouveau sur Démarrer les sous-titres.'))
      : (err.message || T('Could not start.', 'Impossible de démarrer.')));
  }
});

// Français / English reloads the page, which would cut the sound: not while captions run.
// Otherwise it comes back to the same play.
document.querySelectorAll('a[href^="/lang/"]').forEach((a) => a.addEventListener('click', (e) => {
  if (audio) { e.preventDefault(); toast(T('Stop captions before changing the language.', 'Arrêtez les sous-titres avant de changer de langue.')); return; }
  a.href = a.href.split('?')[0] + '?next=' + encodeURIComponent(location.pathname + location.search);
}));

showSource();
load().then(connectControl).catch((e) => toast(e.message));
