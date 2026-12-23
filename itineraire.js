/* MonTerritoire — Itinéraires guidés (comme l'app du Doré Noir)
   1. On enregistre la route une fois, en roulant, avec des repères (« tourne à gauche au KM 16 »).
   2. Ensuite, la route est guidée hors ligne : KM parcouru, distance restante, prochain repère,
      alerte si on sort de la route, et voix. */

const IT = { rec: null, nav: null };
const CONSIGNES = [
  ['gauche', 'Tourne à gauche'], ['droite', 'Tourne à droite'], ['fgauche', 'À la fourche, garde la gauche'], ['fdroite', 'À la fourche, garde la droite'],
  ['droit', 'Continue tout droit'], ['barriere', 'Barrière'], ['pont', 'Pont / ponceau'], ['attention', 'Attention (trou, côte, roches)'], ['arrivee', 'Arrivée'],
];
const estRoute = (l) => l.type === 'route';
const itineraires = () => terre.lignes.filter(estRoute);
function cumul(c) { const out = [0]; for (let i = 1; i < c.length; i++) out.push(out[i - 1] + dist(c[i - 1], c[i])); return out; }
const fmtKm = (m) => (m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',') + ' km';

/* ---------- Enregistrer en roulant ---------- */
function debutEnregistrement() {
  if (IT.rec) return;
  if (!exiger('base', 'Enregistrer un itinéraire guidé')) return;
  startGps(); keepAwake(true);
  IT.rec = { coords: [], reperes: [], t: setInterval(() => {
    if (!pos || (acc && acc > 40)) return;
    const c = IT.rec.coords; if (!c.length || dist(c[c.length - 1], pos) > 12) { c.push(pos.slice()); majEnreg(); }
  }, 1500) };
  const el = document.createElement('section'); el.id = 'enreg'; el.className = 'panel';
  el.innerHTML = '<h3><span class="rec-pt"></span>ENREGISTREMENT DE L\'ITINÉRAIRE</h3><p id="rec-txt" class="small">Roule : ta route s\'enregistre toute seule.</p>' +
    '<div class="row"><button class="btn" id="rec-rep">+ REPÈRE ICI</button><button class="btn ghost" id="rec-fin">TERMINER</button><button class="btn ghost" id="rec-x">ANNULER</button></div>';
  document.body.appendChild(el);
  $('rec-rep').onclick = ajouterRepere;
  $('rec-fin').onclick = finEnregistrement;
  $('rec-x').onclick = () => { if (confirm('Annuler cet enregistrement ?')) arretEnregistrement(); };
  toast('Enregistrement commencé. Ajoute un repère à chaque intersection importante.', 4500);
  majEnreg();
}
function majEnreg() {
  if (!IT.rec) return; const c = IT.rec.coords;
  $('rec-txt').textContent = fmtKm(lenM(c)) + ' enregistrés · ' + IT.rec.reperes.length + ' repère(s)' + (pos ? '' : ' · recherche du GPS…');
  if (map && map.getSource('dessin')) map.getSource('dessin').setData(fc(c.length >= 2 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } }] : []));
  if (pos && follow !== false) map.easeTo({ center: pos, duration: 400 });
}
function ajouterRepere() {
  if (!pos) { toast('Pas encore de GPS…'); return; }
  const ll = pos.slice(), d = lenM(IT.rec.coords.concat([ll]));
  sheet('<h2>REPÈRE · KM ' + (d / 1000).toFixed(1).replace('.', ',') + '</h2><div class="grid2">' +
    CONSIGNES.map(([k, t]) => '<button class="choix" data-k="' + k + '">' + esc(t) + '</button>').join('') + '</div>' +
    '<label class="f">PRÉCISION (FACULTATIF)</label><input id="rep-txt" placeholder="ex. sur le chemin Vers le Barrage, laisse le Manouan à gauche">');
  $('sheet').querySelectorAll('.choix').forEach((b) => { b.onclick = () => {
    const base = CONSIGNES.find((c) => c[0] === b.dataset.k)[1], plus = $('rep-txt').value.trim();
    IT.rec.reperes.push({ d, ll, type: b.dataset.k, consigne: base + (plus ? ' — ' + plus : '') });
    fermerSheet(); majEnreg(); toast('Repère ajouté : ' + base);
  }; });
}
function arretEnregistrement() {
  if (!IT.rec) return; clearInterval(IT.rec.t); IT.rec = null; keepAwake(false);
  const el = $('enreg'); if (el) el.remove(); if (map.getSource('dessin')) map.getSource('dessin').setData(fc([]));
}
function finEnregistrement() {
  const r = IT.rec; if (!r) return;
  if (r.coords.length < 2) { toast('Trop court : roule encore un peu.'); return; }
  const coords = r.coords.slice(), reperes = r.reperes.slice(); arretEnregistrement();
  formItineraire({ id: null, coords, reperes });
}

/* ---------- Fiche et formulaire ---------- */
function formItineraire(l) {
  const neuf = !l.id;
  sheet('<h2>' + (neuf ? 'NOUVEL ITINÉRAIRE' : 'MODIFIER L\'ITINÉRAIRE') + '</h2><p class="muted small">' + fmtKm(lenM(l.coords)) + ' · ' + (l.reperes || []).length + ' repère(s)</p>' +
    '<label class="f">NOM</label><input id="f-nom" value="' + esc(l.nom || '') + '" placeholder="ex. Route du chalet">' +
    '<label class="f">DÉPART</label><input id="f-dep" value="' + esc(l.depart || '') + '" placeholder="ex. Esso de Saint-Michel-des-Saints">' +
    '<label class="f">ARRIVÉE</label><input id="f-arr" value="' + esc(l.arrivee || '') + '" placeholder="ex. Chalet du Lac Bouchard">' +
    (l.reperes && l.reperes.length ? '<h4>REPÈRES</h4>' + l.reperes.map((r, k) => '<label class="f">KM ' + (r.d / 1000).toFixed(1).replace('.', ',') + '</label><input class="f-rep" data-k="' + k + '" value="' + esc(r.consigne) + '">').join('') : '') +
    '<div class="row"><button class="btn" id="f-ok">ENREGISTRER</button>' + (neuf ? '' : '<button class="btn danger" id="f-del">SUPPRIMER</button>') + '<button class="btn ghost" id="f-x">ANNULER</button></div>');
  bind('f-x', fermerSheet);
  bind('f-del', () => { if (confirm('Supprimer cet itinéraire ?')) { supprimer('lignes', l.id); saveTerre(); fermerSheet(); fermerFiche(); } });
  bind('f-ok', () => {
    let o = terre.lignes.find((x) => x.id === l.id);
    if (!o) { o = { id: uid(), coords: l.coords, type: 'route' }; terre.lignes.push(o); }
    o.type = 'route'; o.nom = $('f-nom').value.trim() || 'Itinéraire'; o.depart = $('f-dep').value.trim(); o.arrivee = $('f-arr').value.trim();
    o.reperes = (l.reperes || []).map((r, k) => Object.assign({}, r, { consigne: ($('sheet').querySelector('.f-rep[data-k="' + k + '"]') || {}).value || r.consigne }));
    o.maj = nowIso(); o.auteur = o.auteur || moi();
    saveTerre(); fermerSheet(); ficheItineraire(o);
    toast('Itinéraire enregistré. MENU → Télécharger la carte hors ligne pour l\'avoir sans réseau.', 5000);
  });
}
function ficheItineraire(l) {
  const L = lenM(l.coords), act = [['DÉMARRER LE GUIDAGE', () => demarrerGuidage(l, false)], ['SENS INVERSE', () => demarrerGuidage(l, true), 'ghost']];
  if (peutModifier()) act.push(['MODIFIER', () => formItineraire(l), 'ghost']);
  zoomSur(l.coords);
  fiche('<h3><span class="h-ic">' + ICO.ligne + '</span>' + esc(l.nom || 'Itinéraire') + '</h3><p class="muted small">' + fmtKm(L) + (l.depart || l.arrivee ? ' · ' + esc(l.depart || '?') + ' → ' + esc(l.arrivee || '?') : '') + '</p>' +
    ((l.reperes || []).length ? '<ol class="it-reps">' + l.reperes.map((r) => '<li><b>KM ' + (r.d / 1000).toFixed(1).replace('.', ',') + '</b> ' + esc(r.consigne) + '</li>').join('') + '</ol>' : '<p class="small muted">Aucun repère.</p>') +
    '<p class="small muted">' + (store.get('horsLigne') ? 'Carte hors ligne téléchargée le ' + esc(store.get('horsLigne')) + '.' : 'Télécharge la carte hors ligne (MENU) avant de partir.') + ' Le guidage fonctionne sans réseau.</p>', act);
}

/* ---------- Guidage ---------- */
function demarrerGuidage(l, inverse) {
  fermerFiche(); fermerSheet();
  const coords = inverse ? l.coords.slice().reverse() : l.coords.slice(), cum = cumul(coords), L = cum[cum.length - 1];
  const reps = (l.reperes || []).map((r) => Object.assign({}, r, { d: inverse ? L - r.d : r.d, consigne: inverse ? inverserConsigne(r) : r.consigne })).sort((a, b) => a.d - b.d);
  reps.push({ d: L, consigne: 'Arrivée' + (inverse ? (l.depart ? ' : ' + l.depart : '') : (l.arrivee ? ' : ' + l.arrivee : '')), type: 'arrivee' });
  IT.nav = { l, coords, xy: coords.map(toXY), cum, L, reps, dits: {}, hors: false, dernier: 0 };
  startGps(); keepAwake(true); follow = true;
  let el = $('guidage'); if (!el) { el = document.createElement('section'); el.id = 'guidage'; el.className = 'panel'; document.body.appendChild(el); }
  el.hidden = false;
  el.innerHTML = '<div class="g-top"><div class="g-fl" id="g-fl"></div><div><div id="g-cons" class="g-cons">Recherche du GPS…</div><div id="g-dans" class="g-dans">—</div></div></div>' +
    '<div class="ln-grid"><div><span class="lbl">KM</span><b id="g-km">—</b></div><div><span class="lbl">RESTE</span><b id="g-reste">' + fmtKm(L) + '</b></div><div><span class="lbl">ARRIVÉE</span><b id="g-eta">—</b></div></div>' +
    '<div id="g-alerte" class="g-alerte" hidden>HORS DE LA ROUTE</div>' +
    '<div class="row"><button class="btn ghost" id="g-voix">' + (store.get('voixOff') ? 'VOIX : NON' : 'VOIX : OUI') + '</button><button class="btn ghost" id="g-stop">ARRÊTER</button></div>';
  $('g-stop').onclick = arreterGuidage;
  $('g-voix').onclick = () => { store.set('voixOff', !store.get('voixOff')); $('g-voix').textContent = store.get('voixOff') ? 'VOIX : NON' : 'VOIX : OUI'; };
  setCible([{ type: 'Feature', properties: { k: 'route' }, geometry: { type: 'LineString', coordinates: coords } }]);
  zoomSur(coords);
  dire('Guidage démarré. ' + fmtKm(L).replace(',', ' virgule ') + ' à faire.');
  IT.nav.t = setInterval(majGuidage, 1000); majGuidage();
}
function inverserConsigne(r) {
  const t = { gauche: 'Tourne à droite', droite: 'Tourne à gauche', fgauche: 'À la fourche, garde la droite', fdroite: 'À la fourche, garde la gauche' }[r.type];
  return t ? t + (r.consigne.includes(' — ') ? ' — ' + r.consigne.split(' — ').slice(1).join(' — ') : '') : r.consigne;
}
function arreterGuidage() {
  if (!IT.nav) return; clearInterval(IT.nav.t); IT.nav = null; keepAwake(false); setCible([]);
  const el = $('guidage'); if (el) el.hidden = true;
}
function majGuidage() {
  const n = IT.nav; if (!n || !pos) return;
  const P = toXY(pos); let best = null;
  // chercher autour de la dernière position connue (évite de sauter sur une autre partie de la route qui passe proche)
  const i0 = Math.max(0, n.dernier - 400), i1 = Math.min(n.xy.length - 1, n.dernier + 400);
  for (let i = i0; i < i1; i++) { const pr = projSeg(P, n.xy[i], n.xy[i + 1]); if (!best || pr.d < best.d) best = Object.assign({ i }, pr); }
  if (!best || best.d > 300) for (let i = 0; i < n.xy.length - 1; i++) { const pr = projSeg(P, n.xy[i], n.xy[i + 1]); if (!best || pr.d < best.d) best = Object.assign({ i }, pr); }
  n.dernier = best.i;
  const fait = n.cum[best.i] + best.t * (n.cum[best.i + 1] - n.cum[best.i]), reste = Math.max(0, n.L - fait);
  const hors = best.d > Math.max(60, (acc || 10) * 1.5);
  $('g-km').textContent = (fait / 1000).toFixed(1).replace('.', ',');
  $('g-reste').textContent = fmtKm(reste);
  const v = gpsVitesse(); $('g-eta').textContent = v > 2 ? new Date(Date.now() + reste / v * 1000).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) : '—';
  $('g-alerte').hidden = !hors;
  if (hors && !n.hors) { dire('Attention, tu es sorti de la route.'); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); }
  n.hors = hors;
  const prochain = n.reps.find((r) => r.d > fait - 15);
  if (prochain) {
    const dans = prochain.d - fait;
    $('g-cons').textContent = prochain.consigne;
    $('g-dans').textContent = dans < 30 ? 'maintenant' : 'dans ' + fmtM(dans);
    $('g-fl').innerHTML = flecheConsigne(prochain.type);
    [1000, 300, 60].forEach((s) => { const k = prochain.d + ':' + s; if (dans <= s && dans > s / 3 && !n.dits[k]) { n.dits[k] = 1; dire((s === 60 ? '' : 'Dans ' + (s >= 1000 ? 'un kilomètre' : s + ' mètres') + ', ') + prochain.consigne.split(' — ')[0]); } });
    if (prochain.type === 'arrivee' && dans < 30 && !n.arrive) { n.arrive = true; dire('Tu es arrivé.'); }
  }
  if (follow) map.easeTo({ center: pos, zoom: Math.max(map.getZoom(), 14), duration: 800 });
}
function flecheConsigne(t) {
  const p = { gauche: '<path d="M16 20v-6a4 4 0 0 0-4-4H6"/><path d="M9 6l-4 4 4 4"/>', droite: '<path d="M8 20v-6a4 4 0 0 1 4-4h6"/><path d="M15 6l4 4-4 4"/>',
    fgauche: '<path d="M12 21v-8"/><path d="M12 13L6 5"/><path d="M6 10V5h5"/><path d="M12 13l5-6" opacity=".4"/>', fdroite: '<path d="M12 21v-8"/><path d="M12 13l6-8"/><path d="M18 10V5h-5"/><path d="M12 13L7 7" opacity=".4"/>',
    arrivee: '<path d="M6 21V4"/><path d="M6 4h11l-3 4 3 4H6"/>', attention: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.4"/>' }[t] || '<path d="M12 21V4"/><path d="M6 10l6-6 6 6"/>';
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
}
function gpsVitesse() { return (window.__vitesse || 0); }
function dire(t) {
  if (store.get('voixOff') || !('speechSynthesis' in window)) return;
  try { const u = new SpeechSynthesisUtterance(typeof tr === 'function' ? tr(t) : t); u.lang = LANGUE === 'en' ? 'en-CA' : 'fr-CA'; u.rate = 1.02; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
}

/* ---------- Hors ligne : ce qui fonctionne ---------- */
function ecranHorsLigne() {
  const hl = store.get('horsLigne');
  sheet('<h2>SANS RÉSEAU</h2><p class="small">' + (navigator.onLine ? 'Tu as du réseau en ce moment.' : '<b>Tu es hors ligne.</b>') + '</p>' +
    '<p class="small">' + (hl ? 'Carte hors ligne téléchargée le <b>' + esc(hl) + '</b>.' : '<b style="color:#E8893A">Carte hors ligne pas encore téléchargée</b> : MENU → Télécharger, avant de partir.') + '</p>' +
    '<h4>FONCTIONNE SANS RÉSEAU</h4><ul class="hl-ok">' +
    ['Ouvrir l\'app et voir ta terre, tes territoires, tes points et tes lignes', 'Carte (satellite, topo, sombre…) dans la zone téléchargée', 'GPS, boussole, CAP et ALLER VERS (lignes, points, caches)', 'Itinéraires guidés (KM, repères, voix, alerte hors route)', 'Ajouter ou modifier des points, lignes, zones : envoyés au retour du réseau', 'Dernière analyse de chasse (zones chaudes, postes, promenade)', 'Territoires partagés déjà chargés'].map((t) => '<li>' + t + '</li>').join('') + '</ul>' +
    '<h4>BESOIN DU RÉSEAU</h4><ul class="hl-ko">' +
    ['Première connexion avec Google', 'Chercher une adresse ou un lac', 'Nouvelle analyse de chasse, vent et meilleures heures', 'Peuplements du gouvernement (nouveaux secteurs)', 'Baux, partage de terre, invitations, avis', 'Carte en dehors de la zone téléchargée'].map((t) => '<li>' + t + '</li>').join('') + '</ul>' +
    (store.get('dirty') ? '<p class="small" style="color:#E8893A">Des changements attendent le réseau : ils partiront tout seuls.</p>' : ''));
}
function besoinReseau(quoi) { if (navigator.onLine) return false; toast((quoi || 'Cette fonction') + ' a besoin du réseau. Touche « HORS LIGNE » en haut pour voir ce qui fonctionne.', 4500); return true; }

/* ---------- Onglet GUIDAGE (bas de l'écran) ---------- */
function menuGuidage() {
  const its = itineraires().slice().sort((a, b) => (pos ? dist(pos, a.coords[0]) - dist(pos, b.coords[0]) : 0));
  const enCours = IT.nav ? '<div class="item g-actif" data-x="stop"><span class="ic">' + ICO.ligne + '</span><div class="t"><b>Guidage en cours : ' + esc(IT.nav.l.nom || 'Itinéraire') + '</b><span>Toucher pour arrêter</span></div></div>' : '';
  const rec = IT.rec ? '<div class="item g-actif" data-x="finrec"><span class="ic">' + ICO.ligne + '</span><div class="t"><b>Enregistrement en cours</b><span>Toucher pour terminer et sauvegarder</span></div></div>' : '';
  const liste = its.map((l) => '<div class="g-it"><div class="t" data-fiche="' + l.id + '"><b>' + esc(l.nom || 'Itinéraire') + '</b><span>' + fmtKm(lenM(l.coords)) + ' · ' + (l.reperes || []).length + ' repère(s)' + (l.depart || l.arrivee ? ' · ' + esc(l.depart || '?') + ' → ' + esc(l.arrivee || '?') : '') + (pos ? ' · départ à ' + fmtM(dist(pos, l.coords[0])) : '') + '</span></div>' +
    '<div class="row"><button class="btn" data-go="' + l.id + '">ALLER ›</button><button class="btn ghost" data-inv="' + l.id + '">‹ RETOUR</button></div></div>').join('');
  sheet('<h2>GUIDAGE</h2>' + enCours + rec +
    '<h4>MES ITINÉRAIRES</h4>' + (liste || '<p class="muted small">Aucun itinéraire. Enregistre la route une première fois en roulant, avec tes repères (« à gauche au KM 16 »). Ensuite, toi et tes invités êtes guidés, même sans réseau.</p>') +
    (IT.rec ? '' : '<button class="btn wide" id="g-rec">+ ENREGISTRER UN ITINÉRAIRE</button>') +
    '<h4>À PIED</h4><div class="item" data-x="pied"><span class="ic">' + ICO.point + '</span><div class="t"><b>Aller vers un point, une ligne, une cache…</b><span>Boussole et flèche · peut suivre tes chemins</span></div></div>' +
    '<p class="small muted">' + (store.get('horsLigne') ? 'Carte hors ligne téléchargée le ' + esc(store.get('horsLigne')) + ' : le guidage fonctionne sans réseau.' : 'Avant de partir : MENU → Télécharger la carte hors ligne.') + '</p>');
  const S = $('sheet');
  if ($('g-rec')) $('g-rec').onclick = () => { fermerSheet(); debutEnregistrement(); };
  const trouve = (id) => terre.lignes.find((x) => x.id === id);
  S.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => demarrerGuidage(trouve(b.dataset.go), false); });
  S.querySelectorAll('[data-inv]').forEach((b) => { b.onclick = () => demarrerGuidage(trouve(b.dataset.inv), true); });
  S.querySelectorAll('[data-fiche]').forEach((t) => { t.onclick = () => { fermerSheet(); ficheItineraire(trouve(t.dataset.fiche)); }; });
  S.querySelectorAll('.item').forEach((it) => { it.onclick = () => {
    const x = it.dataset.x; fermerSheet();
    if (x === 'stop') arreterGuidage();
    if (x === 'finrec') finEnregistrement();
    if (x === 'pied') { ouvrirLigne(); if (!$('ligne').hidden) menuAllerVers(); }
  }; });
}
