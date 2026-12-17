// Backup Next page: Next, Back, Pause and Take over (only when turned on in Settings).
(function () {
// Words in the page's language (French pages have lang="fr"; 15 December: bilingual site).
const T = (en, fr) => (document.documentElement.lang === 'fr' ? fr : en);
const $ = (id) => document.getElementById(id);
let live = null;
const PID = new URLSearchParams(location.search).get('p') || '';
const Q = PID ? '?p=' + encodeURIComponent(PID) : '';
async function cue(action) {
  const r = await fetch('/api/cue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, p: PID || undefined }) });
  if (r.status === 401) location.href = '/login?next=' + encodeURIComponent('/next' + Q);
}
['next', 'back', 'pause'].forEach((a) => $(a).addEventListener('click', () => cue(a)));
$('take').addEventListener('click', () => cue(live && live.manual ? 'handback' : 'take'));
function line(l, lang) {
  if (!l) return '—';
  const name = (l.names && l.names[lang]) || l.speaker;
  return (name ? name + T(': ', ' : ') : '') + (l.text[lang] || '');
}
const RTL = ['ar', 'he', 'fa', 'ur', 'ps', 'yi'];
function render() {
  if (!live) return;
  const spoken = live.production ? live.production.spoken : 'fr';
  $('off').hidden = live.human_enabled;
  ['next', 'back', 'pause', 'take'].forEach((id) => { $(id).disabled = !live.human_enabled; });
  $('badge').textContent = live.manual ? T('You are cueing', 'Vous envoyez les répliques') : T('Automatic', 'Automatique');
  $('badge').style.background = live.manual ? '#FFB547' : '#7FD6A0';
  $('explain').textContent = live.manual ? T('Automatic captions are paused. Phones show the line you send.', 'Les sous-titres automatiques sont en pause. Les téléphones montrent la réplique que vous envoyez.')
    : T('The AI is cueing. Press Take over, or Next, if it goes wrong.', 'L’IA envoie les répliques. Appuyez sur Prendre la main, ou Suivante, en cas de problème.');
  $('take').textContent = live.manual ? T('Hand back to automatic', 'Rendre la main à l’automatique') : T('Take over', 'Prendre la main');
  for (const id of ['nowText', 'nextText']) { $(id).lang = spoken; $(id).dir = RTL.includes(spoken) ? 'rtl' : 'ltr'; }
  const s = live.script;
  $('nowLab').textContent = T('Showing now', 'À l’écran') + (s ? ` · ${s.line + 1} ${T('of', 'sur')} ${s.of}` : '');
  $('nowText').textContent = s ? line(s, spoken) : (live.paused ? T('Paused', 'En pause') : T('Nothing yet', 'Rien pour l’instant'));
  const n = live.next_line;
  $('nextLab').textContent = T('Next', 'Suivante') + (n ? ` · ${n.line + 1}` : '');
  $('nextText').textContent = n ? line(n, spoken) : T('End of script', 'Fin du texte');
}
function connect() {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/control' + Q);
  ws.onmessage = (e) => { live = JSON.parse(e.data); render(); };
  ws.onclose = () => setTimeout(connect, 2000);
}
connect();
})();
