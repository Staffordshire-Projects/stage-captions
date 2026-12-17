// Sign-in page: where to go afterwards, and why the last try did not work.
// Words in the page's language (French pages have lang="fr"; 15 December: bilingual site).
const T = (en, fr) => (document.documentElement.lang === 'fr' ? fr : en);
const q = new URLSearchParams(location.search);
// Show the address too, so people can see whose captions site this is.
document.getElementById('where').textContent = T('Website: ', 'Site Web : ') + location.host;
document.getElementById('next').value = q.get('next') || '/setup';
if (q.get('wrong')) document.getElementById('wrong').hidden = false;
if (q.get('locked')) document.getElementById('locked').hidden = false;
// A page that needs a higher role sends people here with ?role=manager (or admin).
const role = q.get('role');
if (role === 'manager' || role === 'admin') {
  const note = document.getElementById('needRole');
  note.textContent = role === 'admin' ? T('That page needs the Administrator sign-in.', 'Cette page demande la connexion « Administration ».')
    : T('That page needs the Captions manager sign-in.', 'Cette page demande la connexion « Gestion des sous-titres ».');
  note.hidden = false;
  document.getElementById('username').value = role;
} else {
  // Remember the role chosen last time on this computer (a convenience only).
  try { const last = localStorage.getItem('odc-role'); if (last) document.getElementById('username').value = last; } catch (e) {}
}
document.querySelector('form').addEventListener('submit', () => {
  try { localStorage.setItem('odc-role', document.getElementById('username').value); } catch (e) {}
});
