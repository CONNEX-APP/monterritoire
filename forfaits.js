/* MonTerritoire — forfaits
   GRATUIT : on voit tout, mais on ne peut pas créer ni modifier; on peut voir ce qu'un ami nous partage
             et se faire guider (ALLER VERS, itinéraires guidés), même hors ligne.
   BASE 20 $/an : toutes les fonctions de base + partager sa terre, ses territoires et ses itinéraires
             avec n'importe qui (même gratuit), par lien d'invitation.
   ANALYSE DE CHASSE : +20 $/an, en plus de la base. */

const PRIX = { base: 20, analyse: 20 };
const URL_APP = 'https://connex-app.github.io/monterritoire/';
function aBase() {
  const a = abonnement || store.get('abonnement'); if (!a) return false;
  return (a.forfait === 'base' && a.statut === 'actif') || (a.statut === 'essai' && new Date(a.fin_essai) > Date.now());
}
function aAnalyse() { const a = abonnement || store.get('abonnement'); return aBase() && !!a && (a.modules || []).includes('analyse'); }
function nomForfait() {
  const a = abonnement || store.get('abonnement');
  if (!a) return 'Gratuit';
  if (a.forfait === 'base' && a.statut === 'actif') return 'Base' + ((a.modules || []).includes('analyse') ? ' + Analyse de chasse' : '');
  if (a.statut === 'essai' && new Date(a.fin_essai) > Date.now()) return 'Essai gratuit (' + Math.ceil((new Date(a.fin_essai) - Date.now()) / 86400000) + ' jours)';
  return 'Gratuit';
}
function exiger(quoi, raison) { // true = permis; sinon on présente les forfaits
  if (quoi === 'analyse' ? aAnalyse() : aBase()) return true;
  ecranForfaits(quoi, raison); return false;
}
function verrouiller(sel, quoi, raison) { // garder les boutons visibles, mais verrouillés
  if (quoi === 'analyse' ? aAnalyse() : aBase()) return;
  $('sheet').querySelectorAll(sel).forEach((b) => { b.classList.add('verrou'); b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); ecranForfaits(quoi, raison); }; });
}

function ecranForfaits(focus, raison) {
  const a = abonnement || store.get('abonnement'), test = !a || a.mode_test !== false;
  const base = aBase(), ana = aAnalyse();
  const ligne = (t, ok) => '<li class="' + (ok ? 'ok' : 'ko') + '">' + t + '</li>';
  sheet('<h2>FORFAITS</h2>' + (raison ? '<p class="small" style="color:#E8893A">🔒 ' + esc(raison) + ' : fonction du forfait ' + (focus === 'analyse' ? 'Analyse de chasse' : 'Base') + '.</p>' : '') +
    '<p class="small">Ton forfait : <b>' + esc(nomForfait()) + '</b></p>' +
    '<div class="forfaits">' +
    '<div class="ff' + (!base ? ' actuel' : '') + '"><h3>GRATUIT</h3><div class="prix">0 $</div><ul>' +
      ligne('Voir la carte, les lots et les essences', true) + ligne('GPS, boussole, ALLER VERS', true) + ligne('Voir les terres et territoires qu\'un ami te partage', true) + ligne('Se faire guider jusqu\'à son chalet (itinéraires partagés), même hors ligne', true) +
      ligne('Ajouter des points, lignes, territoires', false) + ligne('Partager', false) + '</ul></div>' +
    '<div class="ff' + (base ? ' actuel' : '') + (focus === 'base' ? ' focus' : '') + '"><h3>BASE</h3><div class="prix">' + PRIX.base + ' $<span>/an</span></div><ul>' +
      ligne('Tout le forfait gratuit', true) + ligne('Ta terre : lots, points, caches, repères, essences, lignes', true) + ligne('Territoires de chasse et partage entre chasseurs', true) + ligne('Itinéraires guidés (enregistrer ta route)', true) +
      ligne('<b>Partager avec tes amis</b>, même au forfait gratuit, par un simple lien', true) + ligne('Carte hors ligne', true) + '</ul>' +
      (base ? '<p class="small ok-txt">✓ Actif</p>' : '<button class="btn" id="ff-base">' + (test ? 'ACTIVER (MODE TEST)' : 'S\'ABONNER · ' + PRIX.base + ' $/AN') + '</button>') + '</div>' +
    '<div class="ff' + (ana ? ' actuel' : '') + (focus === 'analyse' ? ' focus' : '') + '"><h3>ANALYSE DE CHASSE</h3><div class="prix">+' + PRIX.analyse + ' $<span>/an</span></div><ul>' +
      ligne('Zones chaudes de l\'orignal (essences, coupes, eau, relief)', true) + ligne('Postes sous le vent et trajets', true) + ligne('Tes caches : bon ou mauvais vent', true) + ligne('Promenade de chasse et meilleures heures', true) + '</ul>' +
      '<p class="small muted">En plus du forfait Base.</p>' +
      (ana ? '<p class="small ok-txt">✓ Actif</p>' : '<button class="btn" id="ff-ana">' + (test ? 'ACTIVER (MODE TEST)' : 'AJOUTER · ' + PRIX.analyse + ' $/AN') + '</button>') + '</div>' +
    '</div>' +
    (test ? '<div class="note">Modèle d\'essai : paiement en <b>mode test</b>. Rien n\'est facturé. Le vrai paiement sera branché avant le lancement.</div>' +
      (base ? '<button class="btn ghost" id="ff-gratuit" style="width:100%;margin-top:8px">ESSAYER LA VERSION GRATUITE (TEST)</button>' : '') : ''));
  const activer = async (quoi) => {
    if (besoinReseau('L\'abonnement')) return;
    if (quoi === 'analyse' && !aBase()) await sb.rpc('activer_test', { quoi: 'base' });
    const { error } = await sb.rpc('activer_test', { quoi });
    if (error) { toast('Erreur : ' + error.message, 4000); return; }
    const { data } = await sb.from('abonnements').select('*').eq('user_id', user.id).maybeSingle();
    if (data) { abonnement = data; store.set('abonnement', data); }
    toast(quoi === 'gratuit' ? 'Tu es maintenant au forfait gratuit (test).' : 'Activé (mode test).');
    ecranForfaits(); refreshStatus();
  };
  bind('ff-base', () => activer('base')); bind('ff-ana', () => activer('analyse')); bind('ff-gratuit', () => activer('gratuit'));
}

/* ---------- Invitation par lien ---------- */
function jeton() { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 18); }
async function lienInvitation(role, portee) {
  if (!exiger('base', 'Inviter des amis')) return;
  if (besoinReseau('L\'invitation')) return;
  const token = jeton();
  if (typeof synchro === 'function') await synchro(); // les secteurs des éléments doivent être à jour sur le serveur
  const { error } = await sb.from('invitations').insert({ token, terre_id: terreId, role, portee: portee || null });
  if (error) { toast('Erreur : ' + error.message, 4000); return; }
  const lien = URL_APP + '?invite=' + token, nomT = portee ? nomsPortee(portee) : (terre.nom || (terreRow && terreRow.nom) || 'ma terre');
  const qui = (user.user_metadata && (user.user_metadata.given_name || user.user_metadata.full_name)) || 'Un ami';
  const txt = qui + ' t\'invite sur MonTerritoire pour voir « ' + nomT + ' »' + (itineraires().length ? ' et te faire guider par GPS jusqu\'à destination, même sans réseau' : '') + '.\n\n' +
    '1. Ouvre ce lien dans Safari (iPhone) ou Chrome (Android) : ' + lien + '\n2. Connecte-toi avec Google.\n3. Ajoute l\'app à ton écran d\'accueil (Partager → « Sur l\'écran d\'accueil »).\n\nC\'est gratuit.';
  sheet('<h2>LIEN D\'INVITATION</h2><p class="small">Envoie ce message par texto, Messenger ou courriel. La personne aura accès à « ' + esc(nomT) + ' » ' + (role === 'editeur' ? '(peut ajouter et modifier)' : '(lecture et guidage)') + '. Le lien est valide 60 jours.</p>' +
    '<textarea id="inv-txt" rows="9" readonly>' + esc(txt) + '</textarea>' +
    '<div class="row"><button class="btn" id="inv-env">ENVOYER…</button><button class="btn ghost" id="inv-cp">COPIER</button></div>');
  bind('inv-env', async () => { if (navigator.share) { try { await navigator.share({ title: 'MonTerritoire', text: txt }); } catch (e) {} } else { $('inv-txt').select(); document.execCommand('copy'); toast('Message copié.'); } });
  bind('inv-cp', async () => { try { await navigator.clipboard.writeText(txt); toast('Message copié.'); } catch (e) { $('inv-txt').select(); document.execCommand('copy'); toast('Message copié.'); } });
}
function noterInvitation() { // au démarrage, avant la connexion (le lien peut passer par la page de Google)
  const p = new URLSearchParams(location.search).get('invite');
  if (p) { localStorage.setItem('mt.invite', p); history.replaceState(null, '', location.pathname); }
}
async function accepterInvitationEnAttente() {
  const t = localStorage.getItem('mt.invite'); if (!t || !navigator.onLine) return null;
  const { data, error } = await sb.rpc('accepter_invitation', { t });
  localStorage.removeItem('mt.invite');
  if (error) { setTimeout(() => toast('Invitation : ' + error.message, 5000), 1500); return null; }
  setTimeout(() => toast('Bienvenue! Tu as maintenant accès à « ' + (data.nom || 'la terre') + ' ». Ajoute l\'app à ton écran d\'accueil.', 6000), 1500);
  return data.terre_id;
}
noterInvitation();
