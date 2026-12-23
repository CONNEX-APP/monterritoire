/* MonTerritoire — modèle d'essai (Connex)
   Carte hors ligne des lots du cadastre, boussole « trouver la ligne », essences, points et lignes.
   Comptes Google, plusieurs terres par compte, invités par courriel, synchro Supabase.
   Basée sur « La Terre à bois » (CONNEX-APP). */
'use strict';
const APP_VERSION = '0.9.3-essai';

/* Serveur : Supabase (projet « monterritoire », Canada). La clé « publishable » est faite pour être publique :
   la sécurité vient des règles par ligne (RLS) côté serveur. */
const SUPA_URL = 'https://jrjjtoysguiffalahudq.supabase.co';
const SUPA_KEY = 'sb_publishable_uD1VXafLURrCVzeSnk9k_g_GxfkF7Qh';
const sb = window.supabase.createClient(SUPA_URL, SUPA_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
const API = true; // synchro serveur active
const QC_BOUNDS = [-79.8, 44.9, -57.0, 52.5];

const TILEJSON = 'https://tiles.openfreemap.org/planet';
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
const FONT = 'Noto Sans Regular';
const SAT_TILES = 'https://servicesmatriciels.mern.gouv.qc.ca/erdas-iws/ogc/wmts/Imagerie_Continue/Imagerie_GQ/default/GoogleMapsCompatibleExt2:epsg:3857/{z}/{y}/{x}.jpg';
const TOPO_TILES = 'https://servicesmatriciels.mern.gouv.qc.ca/erdas-iws/ogc/wmts/Cartes_Images/BDTQ-20K/default/GoogleMapsCompatibleExt2:epsg:3857/{z}/{y}/{x}.jpg';
const DEM_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const CADASTRE_URL = 'https://geo.environnement.gouv.qc.ca/donnees/rest/services/Reference/Cadastre_allege/MapServer/0/query';
const TILE_CACHE = 'tuiles-v1', SAT_CACHE = 'satellite-v1', DATA_CACHE = 'donnees-v1';

/* ---------- Listes ---------- */
const ESSENCES = {
  erabliere: { nom: 'Érablière', c: '#E8833A' },
  feuillus: { nom: 'Feuillus mélangés', c: '#C9A23A' },
  bouleaux: { nom: 'Bouleaux', c: '#EDE6C9' },
  trembles: { nom: 'Trembles / peupliers', c: '#D8D35A' },
  sapiniere: { nom: 'Sapinière', c: '#2E8B57' },
  epinettes: { nom: 'Épinettes (pessière)', c: '#1F6F6A' },
  pins: { nom: 'Pins', c: '#7BB661' },
  cedres: { nom: 'Cèdres (cédrière)', c: '#8FD18A' },
  mixte: { nom: 'Mixte (résineux + feuillus)', c: '#A3863E' },
  plantation: { nom: 'Plantation', c: '#6FB0E0' },
  coupe: { nom: 'Coupe / régénération', c: '#B8937A' },
  humide: { nom: 'Milieu humide / aulnaie', c: '#5A8FA8' },
  autre: { nom: 'Autre', c: '#9A9A9A' },
};
/* Icônes tactiques (traits), couleur = currentColor */
const SVG = (d, w = 1.7) => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
const ICO = {
  cache: SVG('<path d="M8 21V10M16 21V10M8 14h8M8 18h8"/><path d="M5 10h14l-2.5-5h-9z"/>'),
  saline: SVG('<path d="M4 14l8-4 8 4-8 4z"/><path d="M4 14v3l8 4 8-4v-3"/><path d="M10 7c0-1.5 1-2.5 2-3 1 .5 2 1.5 2 3"/>'),
  camera: SVG('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13.5" r="3.5"/>'),
  repere: SVG('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  ruban: SVG('<path d="M6 21V3.5"/><path d="M6 4h11l-3 4 3 4H6"/>'),
  arbre: SVG('<path d="M12 3l5 7h-3l4 6H6l4-6H7z"/><path d="M12 16v5"/>'),
  danger: SVG('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.4"/>'),
  stationnement: SVG('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M10 17V8h3a3 3 0 0 1 0 6h-3"/>'),
  abri: SVG('<path d="M2 20L12 5l10 15z"/><path d="M12 20l-3.5-6h7z"/>'),
  eau: SVG('<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>'),
  autre: SVG('<circle cx="12" cy="12" r="4" fill="currentColor"/>'),
  point: SVG('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  zone: SVG('<path d="M12 3l8 5v8l-8 5-8-5V8z"/><path d="M8 13l3-3 2 2 3-3" opacity=".7"/>'),
  ligne: SVG('<path d="M3 15c3-5 5 3 9-2s6-2 9-4"/>'),
  trace: SVG('<path d="M8 3.5c1.8 0 2.8 1.8 2.8 4.3S9.8 11.5 8 11.5 5.2 9.9 5.2 7.4 6.2 3.5 8 3.5zM6 14h4M16 9.5c1.8 0 2.8 1.8 2.8 4.3s-1 3.7-2.8 3.7-2.8-1.6-2.8-4.1 1-3.9 2.8-3.9zM14 20h4"/>'),
  lots: SVG('<path d="M4 4h16v16H4z"/><path d="M4 11h7v9M11 4v7h9"/>'),
  terr: SVG('<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z" stroke-dasharray="3 2"/><path d="M12 9.5v5M9.5 12h5"/><circle cx="12" cy="12" r="3.4"/>'),
  bail: SVG('<path d="M3 20h18"/><path d="M5 20V11l7-6 7 6v9"/><path d="M10 20v-5h4v5"/>'),
};
const IMG = (n) => '<img class="pt-img" src="icons/pts/' + n + '.png?v=1" alt="">';
const POINTS = {
  // Chasse
  mirador: { nom: 'Mirador (tree stand)', i: IMG('mirador'), g: 'chasse' },
  cache: { nom: 'Cache surélevée', i: IMG('cache'), g: 'chasse' },
  tente: { nom: 'Cache au sol', i: IMG('tente'), g: 'chasse' },
  saline: { nom: 'Saline', i: IMG('saline'), g: 'chasse' },
  appat: { nom: 'Appâtage', i: IMG('appat'), g: 'chasse' },
  camera: { nom: 'Caméra', i: IMG('camera'), g: 'chasse' },
  tir: { nom: 'Poste de tir', i: IMG('tir'), g: 'chasse' },
  frotture: { nom: 'Frotture', i: IMG('frotture'), g: 'signes' },
  grattage: { nom: 'Grattage', i: IMG('grattage'), g: 'signes' },
  pistes: { nom: 'Pistes', i: IMG('pistes'), g: 'signes' },
  coulee: { nom: 'Coulée / passage', i: IMG('coulee'), g: 'signes' },
  ravage: { nom: 'Ravage / couche', i: IMG('ravage'), g: 'signes' },
  crottes: { nom: 'Crottes / excréments', i: IMG('crottes'), g: 'signes' },
  broutage: { nom: 'Broutage / ébranchement', i: IMG('broutage'), g: 'signes' },
  sang: { nom: 'Piste de sang', i: IMG('sang'), g: 'signes' },
  abattage: { nom: "Site d'abattage", i: IMG('abattage'), g: 'signes' },
  chevreuil: { nom: 'Chevreuil vu', i: IMG('chevreuil'), g: 'gibier' },
  orignal: { nom: 'Orignal vu', i: IMG('orignal'), g: 'gibier' },
  ours: { nom: 'Ours vu', i: IMG('ours'), g: 'gibier' },
  dindon: { nom: 'Dindon vu', i: IMG('dindon'), g: 'gibier' },
  // Arpentage
  repere: { nom: "Repère d'arpentage trouvé", i: IMG('borne'), g: 'arpentage' },
  tuyau: { nom: 'Tuyau de fer', i: IMG('tuyau'), g: 'arpentage' },
  piquet: { nom: 'Piquet / jalon', i: IMG('piquet'), g: 'arpentage' },
  arbre: { nom: 'Arbre marqué (griffé)', i: IMG('arbre'), g: 'arpentage' },
  ruban: { nom: 'Ruban posé', i: IMG('ruban'), g: 'arpentage' },
  coin: { nom: 'Coin de terrain', i: IMG('coin'), g: 'arpentage' },
  // Terrain
  stationnement: { nom: 'Stationnement / VTT', i: IMG('vtt'), g: 'terrain' },
  abri: { nom: 'Camp / chalet', i: IMG('camp'), g: 'terrain' },
  eau: { nom: 'Source / eau', i: IMG('eau'), g: 'terrain' },
  ponceau: { nom: 'Ponceau / pont', i: IMG('ponceau'), g: 'terrain' },
  barriere: { nom: 'Barrière', i: IMG('barriere'), g: 'terrain' },
  danger: { nom: 'Danger', i: IMG('danger'), g: 'terrain' },
  autre: { nom: 'Autre', i: ICO.autre, g: 'terrain' },
};
const GROUPES_PTS = { chasse: 'CHASSE', signes: 'SIGNES DE GIBIER', gibier: 'GIBIER OBSERVÉ', arpentage: 'ARPENTAGE', terrain: 'TERRAIN' };
const TYPES_GIBIER = ['mirador', 'cache', 'tente', 'tir', 'appat', 'saline', 'camera'];
const ESPECES = {
  cerf: { nom: 'Cerf de Virginie', i: IMG('chevreuil') }, orignal: { nom: 'Orignal', i: IMG('orignal') }, ours: { nom: 'Ours noir', i: IMG('ours') },
  dindon: { nom: 'Dindon sauvage', i: IMG('dindon') }, lievre: { nom: 'Lièvre' }, gelinotte: { nom: 'Gélinotte / tétras' }, becasse: { nom: 'Bécasse' },
  sauvagine: { nom: 'Sauvagine (canards, oies)' }, coyote: { nom: 'Coyote / renard' }, loup: { nom: 'Loup' }, autre: { nom: 'Autre' },
};
const estObs = (p) => { const t = POINTS[p.type || p]; return !!t && (t.g === 'signes' || t.g === 'gibier'); };
function menuTypePoint(cur, cb, obs) { // obs : seulement les observations de chasse (menu de l'analyse); sinon on les cache du menu MARQUER
  const grp = Object.entries(GROUPES_PTS).filter(([g]) => (obs || (cur && estObs(cur)) ? g === 'signes' || g === 'gibier' : g !== 'signes' && g !== 'gibier'));
  sheet('<h2>' + (obs ? 'NOTER UNE OBSERVATION' : 'QUEL POINT?') + '</h2>' + grp.map(([g, titre]) => '<h4>' + titre + '</h4><div class="ptgrid">' +
    Object.entries(POINTS).filter(([, t]) => t.g === g).map(([k, t]) => '<button class="ptc' + (k === cur ? ' sel' : '') + '" data-k="' + k + '">' + t.i + '<span>' + esc(t.nom) + '</span></button>').join('') + '</div>').join(''));
  $('sheet').querySelectorAll('.ptc').forEach((b) => { b.onclick = () => { fermerSheet(); cb(b.dataset.k); }; });
}
const LIGNES = { // couleurs bien distinctes des lignes de lots (or) et des territoires (orange)
  ruisseau: { nom: 'Ruisseau', c: '#38B6FF', w: 3.5 },
  chemin: { nom: 'Chemin', c: '#FFFFFF', w: 4.5 },
  sentier: { nom: 'Sentier', c: '#C77DFF', w: 3.5, d: [2, 1.2] },
  ruban: { nom: 'Ligne marquée au ruban', c: '#FF3DA5', w: 3.5, d: [1, 1] },
  cloture: { nom: 'Clôture', c: '#BDBDBD', w: 2.5, d: [3, 1] },
  autre: { nom: 'Autre', c: '#4FE3B5', w: 3 },
  route: { nom: 'Itinéraire guidé', c: '#FFC83D', w: 4.5, d: [3, 1] },
};

/* ---------- Outils ---------- */
const $ = (id) => document.getElementById(id);
// clés par terre (cadastre, données, file d'envoi) : 'mt.<terre>.<clé>'
const PAR_TERRE = ['terre', 'cadastre', 'baux', 'dirty', 'envoye', 'metaEnvoye', 'horsLigne', 'tileTemplate', 'depart'];
const K = (k) => 'mt.' + (PAR_TERRE.includes(k) && terreId ? terreId + '.' : '') + k;
const store = {
  get: (k, d = null) => { try { const v = localStorage.getItem(K(k)); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(K(k), JSON.stringify(v)); return true; } catch (e) { return false; } },
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(t, ms = 2600) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, ms); }

/* ---------- Géométrie (mètres locaux) ---------- */
const R = 6371000, rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
let LAT0 = 46.40;
const KX = () => 111320 * Math.cos(rad(LAT0)), KY = 110946;
const toXY = (p) => [p[0] * KX(), p[1] * KY];
const toLL = (xy) => [xy[0] / KX(), xy[1] / KY];
function dist(a, b) {
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearing(a, b) {
  const y = Math.sin(rad(b[0] - a[0])) * Math.cos(rad(b[1]));
  const x = Math.cos(rad(a[1])) * Math.sin(rad(b[1])) - Math.sin(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(b[0] - a[0]));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const DIRS_L = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
const dirCourt = (b) => DIRS[Math.round(b / 45) % 8];
const dirLong = (b) => DIRS_L[Math.round(b / 45) % 8];
const fmtCap = (b) => String(Math.round(b) % 360).padStart(3, '0') + '° ' + dirCourt(b);
function fmtM(m) { if (m >= 1000) return (m / 1000).toFixed(2).replace('.', ',') + ' km'; return (m < 10 ? m.toFixed(1).replace('.', ',') : Math.round(m)) + ' m'; }
function fmtHa(m2) { const ha = m2 / 10000; return ha.toFixed(ha < 10 ? 2 : 1).replace('.', ',') + ' ha (' + (m2 / 4046.86).toFixed(1).replace('.', ',') + ' acres)'; }
function areaM2(ring) {
  let s = 0; const p = ring.map(toXY);
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]);
  return Math.abs(s / 2);
}
function lenM(c) { let s = 0; for (let i = 1; i < c.length; i++) s += dist(c[i - 1], c[i]); return s; }
function pointInRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (((yi > p[1]) !== (yj > p[1])) && (p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
/* ---------- Partage par secteur ----------
   PORTEE (invité) : secteurs reçus, null = toute la terre. Le secteur « lots de la terre » a l'id de la terre.
   Chaque élément garde la liste des secteurs où il se trouve (o.sec → colonne secteurs) : le serveur ne montre
   à un invité que les éléments de ses secteurs (RLS). */
let PORTEE = null;
const lotsPermis = (l) => (!PORTEE || PORTEE.includes(terreId) ? (l || []) : []);
function secteursDispo() {
  const out = [];
  if (terre.lots.length) out.push({ id: terreId, nom: 'Mes lots (' + (terre.nom || 'ma terre') + ')', type: 'lots' });
  terre.zones.filter(estTerr).forEach((z) => out.push({ id: z.id, nom: z.nom || 'Territoire de chasse', type: 'terr', z }));
  terre.lignes.filter((l) => l.type === 'route').forEach((l) => out.push({ id: l.id, nom: l.nom || 'Itinéraire', type: 'route', l }));
  return out;
}
function secteursDe(o, coll) {
  const pts = coll === 'points' ? [o.coord] : (o.coords || []);
  if (!pts.length) return [];
  const sec = [];
  const lo = pts.map((p) => p[0]), la = pts.map((p) => p[1]), bb = [Math.min(...lo), Math.min(...la), Math.max(...lo), Math.max(...la)];
  if (rings.length && pts.some((p) => rings.some((r) => inPoly(p, r.geom)))) sec.push(terreId);
  if (coll === 'zones' && estTerr(o)) return sec; // un territoire n'est partagé que s'il est coché lui-même (ou avec les lots)
  terre.zones.filter(estTerr).forEach((z) => { if (z.id !== o.id && pts.some((p) => inPoly(p, { type: 'Polygon', coordinates: [ferme(z.coords)] }))) sec.push(z.id); });
  terre.lignes.filter((l) => l.type === 'route' && l.id !== o.id).forEach((l) => {
    const rb = l._bb || (l._bb = bboxBuf(l.coords, 150));
    if (bb[2] < rb[0] || bb[0] > rb[2] || bb[3] < rb[1] || bb[1] > rb[3]) return;
    const step = pts.length > 60 ? Math.ceil(pts.length / 60) : 1;
    if (pts.some((p, k) => k % step === 0 && l.coords.some((q) => Math.abs(q[1] - p[1]) < 0.002 && dist(p, q) < 150))) sec.push(l.id);
  });
  return sec.sort();
}
function majSecteurs() { // propriétaire / éditeur : garde la colonne secteurs à jour
  if (!peutModifier()) return;
  terre.lignes.forEach((l) => { delete l._bb; });
  Object.keys(KINDS).forEach((coll) => terre[coll].forEach((o) => {
    const s2 = secteursDe(o, coll);
    if (JSON.stringify(s2) !== JSON.stringify(o.sec || [])) { o.sec = s2; o.maj = nowIso(); }
  }));
  terre.lignes.forEach((l) => { delete l._bb; });
}
const nomsPortee = (p) => !p ? 'Toute la terre' : secteursDispo().filter((x) => p.includes(x.id)).map((x) => x.nom).join(' · ') || 'Aucun secteur';
function choixPortee(p) { // cases à cocher
  const ds = secteursDispo();
  return '<label class="chk"><input type="checkbox" id="pt-tout"' + (!p ? ' checked' : '') + '> <b>Toute la terre</b> (tout ce qu\'il y a dedans)</label>' +
    '<div id="pt-liste"' + (!p ? ' hidden' : '') + '>' + ds.map((x) => '<label class="chk"><input type="checkbox" data-pt="' + x.id + '"' + (p && p.includes(x.id) ? ' checked' : '') + '> ' + esc(x.nom) +
      ' <span class="muted small">' + ({ lots: 'lots + ce qu\'il y a dessus', terr: 'territoire + caches, chemins, points dedans', route: 'itinéraire guidé + points le long' })[x.type] + '</span></label>').join('') + '</div>';
}
function lirePortee() {
  if ($('pt-tout').checked) return null;
  const l = [...$('sheet').querySelectorAll('[data-pt]:checked')].map((c) => c.dataset.pt);
  return l;
}
function brancherPortee() { $('pt-tout').onchange = () => { $('pt-liste').hidden = $('pt-tout').checked; }; }
function inPoly(p, geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.some((poly) => pointInRing(p, poly[0]) && !poly.slice(1).some((h) => pointInRing(p, h)));
}
const ferme = (c) => (c.length && (c[0][0] !== c[c.length - 1][0] || c[0][1] !== c[c.length - 1][1]) ? c.concat([c[0]]) : c);
// projection d'un point sur un segment (en mètres locaux)
function projSeg(P, A, B) {
  const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy;
  let t = L2 ? ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
  const F = [A[0] + t * dx, A[1] + t * dy];
  const cross = (dx * (P[1] - A[1]) - dy * (P[0] - A[0])) / (Math.sqrt(L2) || 1); // >0 : à gauche de A→B
  return { t, F, d: Math.hypot(P[0] - F[0], P[1] - F[1]), cross };
}

/* ---------- État ---------- */
let zone = null;          // contour approximatif de la terre (terres.contour)
let cadastre = null;      // FeatureCollection des lots (coordonnées officielles)
let terre = null;         // données de la terre (lots choisis, points, lignes, zones)
let rings = [];           // contours des lots ciblés (décalés), avec coins
let map, meMarker = null, markers = [];
let pos = null, acc = null, heading = null, gpsSpeedCourse = null;
let fixes = [];           // pour la moyenne quand on reste immobile
let user = null;          // compte connecté (Supabase)
let terreId = null;       // terre ouverte
let terreRow = null;      // ligne « terres » (propriétaire, nom…)
let role = null;          // 'proprio' | 'editeur' | 'lecteur'
let mesTerres = [];
let abonnement = null;
let fond = (() => { try { return JSON.parse(localStorage.getItem('mt.fond')) || 'sat'; } catch (e) { return 'sat'; } })();
if (!['sat', 'otm', 'nuit', 'dark', 'positron', 'liberty'].includes(fond)) fond = 'sat';
let owner = false, satOn = true, lotsOn = true, essOn = true, follow = false;
const AFF_DEF = { lots: true, voisins: true, baux: true, ess: true, gouv: false, terr: true, partages: true, points: true, obs: false, lignes: true, analyse: true };
let AFF = Object.assign({}, AFF_DEF, JSON.parse(localStorage.getItem('mt.aff') || '{}'));
lotsOn = AFF.lots; essOn = AFF.ess;
let suivi = null;         // { ri, dir } : ligne suivie
let outil = null;         // dessin en cours
let pickLots = false;     // mode choix des lots

const VIDE = () => ({ version: 1, nom: '', maj: null, metaMaj: '', lots: [], voisins: [], baux: [], decalage: [0, 0], points: [], lignes: [], zones: [], supprimes: {} });
const nowIso = () => new Date().toISOString();
const moi = () => (user ? user.id : 'hors-ligne');
const visible = (p) => p.vis !== 'moi' || p.auteur === moi();
const peutModifier = () => role === 'proprio' || role === 'editeur';
function supprimer(coll, id) { terre[coll] = terre[coll].filter((x) => x.id !== id); terre.supprimes[id] = nowIso(); }
function toucherMeta() { terre.metaMaj = nowIso(); }

/* ---------- Données de la terre (partagées par Supabase) ---------- */
function saveTerre(push = true) {
  terre.maj = nowIso();
  store.set('terre', terre); store.set('dirty', true);
  buildRings(); renderData(); refreshStatus();
  if (push) synchro();
}
function loadTerre() {
  terre = Object.assign(VIDE(), store.get('terre') || {});
  if (terreRow) { if (!terre.lots.length && terreRow.lots) terre.lots = lotsPermis(terreRow.lots); if (!terre.nom) terre.nom = terreRow.nom;
    if (!terre.voisins.length && terreRow.reglages && terreRow.reglages.voisins) terre.voisins = terreRow.reglages.voisins;
    if (!(terre.baux || []).length && terreRow.reglages && terreRow.reglages.baux) terre.baux = terreRow.reglages.baux; }
  if (PORTEE && !PORTEE.includes(terreId)) { terre.lots = []; terre.voisins = []; } // invité : seulement ses secteurs
  store.set('terre', terre);
}
// élément local → ligne « elements »
function versLigne(kind, o) {
  const props = { note: o.note || '' };
  if (kind === 'point') { props.vis = o.vis || 'tous'; if (o.coin) props.coin = o.coin; props.recaler = !!o.recaler; if (o.especes && o.especes.length) props.especes = o.especes; }
  if (kind === 'ligne' && o.type === 'route') { props.reperes = o.reperes || []; props.depart = o.depart || ''; props.arrivee = o.arrivee || ''; }
  if (kind === 'zone' && o.essence === 'territoire') { props.partage = !!o.partage; if (o.contact) props.contact = o.contact; props.especes = o.especes || []; if (o.lot) props.lot = o.lot; }
  return { id: o.id, terre_id: terreId, type: kind, nom: o.nom || null, secteurs: o.sec || [],
    categorie: kind === 'zone' ? o.essence : o.type, geom: kind === 'point' ? o.coord : o.coords, props, supprime: false };
}
// ligne « elements » → élément local
function deLigne(r) {
  const p = r.props || {}, base = { id: r.id, nom: r.nom || '', note: p.note || '', maj: r.updated_at, cree: r.created_at, auteur: r.cree_par, sec: r.secteurs || [] };
  if (r.type === 'point') return ['points', Object.assign(base, { type: r.categorie, coord: r.geom, vis: p.vis || 'tous', coin: p.coin, recaler: !!p.recaler, especes: p.especes || undefined })];
  if (r.type === 'zone') return ['zones', Object.assign(base, { essence: r.categorie, coords: r.geom }, r.categorie === 'territoire' ? { partage: !!p.partage, contact: p.contact || null, especes: p.especes || [], lot: p.lot || undefined } : {})];
  return ['lignes', Object.assign(base, { type: r.categorie, coords: r.geom }, r.categorie === 'route' ? { reperes: p.reperes || [], depart: p.depart || '', arrivee: p.arrivee || '' } : {})];
}
const KINDS = { points: 'point', zones: 'zone', lignes: 'ligne' };
/* Synchro : 1) on envoie ce qui a changé sur l'appareil (ajouts, modifs, suppressions),
   2) on relit la terre au complet sur le serveur. Hors ligne, les changements attendent le retour du réseau. */
let syncEnCours = false, derniereSync = 0;
function nettoyerDoublons(envoye) {
  let change = false;
  Object.keys(KINDS).forEach((coll) => {
    const vus = new Map(), garde = [];
    terre[coll].forEach((o) => {
      if (vus.has(o.id)) { change = true; return; } // même identifiant deux fois
      // même objet enregistré deux fois (même nom, même type, même forme) : on garde celui déjà envoyé
      const sig = JSON.stringify([o.nom || '', o.essence || o.type || '', o.coords || o.coord]);
      const autre = garde.find((x) => x._sig === sig);
      if (autre) {
        const aGarder = envoye[o.id] && !envoye[autre.id] ? o : autre, aJeter = aGarder === o ? autre : o;
        if (envoye[aJeter.id]) terre.supprimes[aJeter.id] = nowIso();
        garde.splice(garde.indexOf(autre), 1, aGarder); aGarder._sig = sig; change = true; return;
      }
      o._sig = sig; vus.set(o.id, 1); garde.push(o);
    });
    garde.forEach((o) => delete o._sig);
    terre[coll] = garde;
  });
  if (change) saveTerre(false);
}
async function synchro(silencieux = true) {
  if (!user || !terreId || !navigator.onLine || syncEnCours) { refreshStatus(); return; }
  syncEnCours = true;
  try {
    const envoye = store.get('envoye', {});
    nettoyerDoublons(envoye);
    majSecteurs();
    // 1. envoi
    if (peutModifier()) {
      const rows = [];
      Object.entries(KINDS).forEach(([coll, kind]) => terre[coll].forEach((o) => { if (o.maj && envoye[o.id] !== o.maj) rows.push([o, versLigne(kind, o)]); }));
      if (rows.length) {
        const { error } = await sb.from('elements').upsert(rows.map((x) => x[1]));
        if (error) throw error;
        rows.forEach(([o]) => { envoye[o.id] = o.maj; });
      }
      const dels = Object.keys(terre.supprimes).filter((id) => envoye[id] !== 'supprime');
      if (dels.length) {
        const { error } = await sb.from('elements').update({ supprime: true }).in('id', dels);
        if (error) throw error;
        dels.forEach((id) => { envoye[id] = 'supprime'; });
      }
      if (owner && terre.metaMaj && store.get('metaEnvoye') !== terre.metaMaj) {
        const { error } = await sb.from('terres').update({ nom: terre.nom || terreRow.nom, lots: terre.lots, contour: zone,
          reglages: Object.assign({}, terreRow.reglages || {}, { voisins: terre.voisins, baux: terre.baux || [] }) }).eq('id', terreId);
        if (error) throw error;
        store.set('metaEnvoye', terre.metaMaj);
      }
      store.set('envoye', envoye);
    }
    // 2. lecture
    const [{ data: t, error: e1 }, { data: els, error: e2 }] = await Promise.all([
      sb.from('terres').select('*').eq('id', terreId).single(),
      sb.from('elements').select('*').eq('terre_id', terreId).eq('supprime', false)]);
    if (e1) throw e1; if (e2) throw e2;
    terreRow = t;
    const avant = JSON.stringify([terre.lots, terre.voisins, terre.points, terre.lignes, terre.zones]);
    const neuf = { points: [], zones: [], lignes: [] };
    const enAttente = (o) => o.maj && envoye[o.id] !== o.maj; // modifié ici, pas encore envoyé
    els.forEach((r) => {
      if (r.id in terre.supprimes) return;
      const [coll, o] = deLigne(r), loc = terre[coll].find((x) => x.id === r.id);
      if (loc && enAttente(loc)) neuf[coll].push(loc);
      else if (loc) { // mise à jour SUR PLACE : une fiche ou un tracé ouvert garde le bon objet (bogue 23 déc. : tracé perdu après une synchro)
        Object.keys(loc).forEach((k) => { if (!(k in o)) delete loc[k]; }); Object.assign(loc, o); neuf[coll].push(loc); envoye[r.id] = o.maj;
      } else { neuf[coll].push(o); envoye[r.id] = o.maj; }
    });
    Object.keys(neuf).forEach((coll) => terre[coll].forEach((o) => { if (enAttente(o) && !neuf[coll].some((x) => x.id === o.id)) neuf[coll].push(o); })); // même id déjà relu : pas de doublon
    Object.assign(terre, neuf);
    if (!terre.metaMaj || store.get('metaEnvoye') === terre.metaMaj) {
      terre.lots = lotsPermis(t.lots); terre.voisins = PORTEE ? [] : ((t.reglages && t.reglages.voisins) || []); terre.baux = (t.reglages && t.reglages.baux) || []; terre.nom = t.nom;
      if (t.contour) zone = t.contour;
    }
    store.set('envoye', envoye); store.set('terre', terre); store.set('dirty', false); derniereSync = Date.now();
    if (JSON.stringify([terre.lots, terre.voisins, terre.points, terre.lignes, terre.zones]) !== avant) { buildRings(); renderData(); if (!silencieux) toast('Données mises à jour'); }
    majTitre();
  } catch (e) { console.warn('[MT] synchro', e); if (!silencieux) toast('Synchro impossible : ' + (e.message || e)); }
  syncEnCours = false; refreshStatus();
}

/* ---------- Cadastre ---------- */
function vueBbox() { if (!map) return QC_BOUNDS; const b = map.getBounds(); return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]; }
const bboxPoly = (b) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] } });
function zoneBbox(bufM = 250, zoneSeule = false) {
  if (!(rings.length && terre.lots.length) && !zone) return vueBbox();
  const c = !zoneSeule && rings.length && terre.lots.length ? rings.flatMap((r) => r.ll) : zone.geometry.coordinates[0];
  const lons = c.map((p) => p[0]), lats = c.map((p) => p[1]);
  const dLat = bufM / 111132, dLon = bufM / (111320 * Math.cos(rad(LAT0)));
  return [Math.min(...lons) - dLon, Math.min(...lats) - dLat, Math.max(...lons) + dLon, Math.max(...lats) + dLat];
}
function cadastreQueryUrl(b) {
  b = b || zoneBbox(250, true);
  const q = new URLSearchParams({ geometry: b.join(','), geometryType: 'esriGeometryEnvelope', inSR: '4326', spatialRel: 'esriSpatialRelIntersects',
    outFields: 'NO_LOT', returnGeometry: 'true', outSR: '4326', f: 'geojson' });
  return CADASTRE_URL + '?' + q.toString();
}
async function loadCadastre(force = false, bbox = null) {
  if (!force) {
    cadastre = store.get('cadastre');
    if (cadastre) return true;
    if (!zone) return false; // nouvelle terre : on charge les lots depuis la vue de la carte
  }
  if (!navigator.onLine) return false;
  try {
    const res = await fetch(cadastreQueryUrl(bbox), { mode: 'cors' });
    const j = await res.json();
    if (!j.features) throw new Error(j.error ? j.error.message : 'réponse vide');
    normaliser(j);
    j.recu = new Date().toISOString();
    cadastre = j; store.set('cadastre', j);
    return true;
  } catch (e) { console.warn('[TAB] cadastre', e); return false; }
}
function normaliser(j) { j.features = (j.features || []).filter((f) => f.geometry); j.features.forEach((f) => { const p = f.properties || {}; f.properties = { lot: String(p.lot != null ? p.lot : (p.NO_LOT || '')).replace(/\s/g, '') }; }); return j; }
function calculDecalage() {
  const reps = terre.points.filter((p) => p.type === 'repere' && p.coin && p.recaler);
  if (!reps.length) return [0, 0];
  return [reps.reduce((s, p) => s + p.coord[0] - p.coin[0], 0) / reps.length, reps.reduce((s, p) => s + p.coord[1] - p.coin[1], 0) / reps.length];
}
const shift = (p) => [p[0] + terre.decalage[0], p[1] + terre.decalage[1]];
function lotFeatures(shifted = true) {
  if (!cadastre) return [];
  const nos = terre.lots.length && !pickLots;
  return cadastre.features.filter((f) => !nos || terre.lots.includes(f.properties.lot) || terre.voisins.includes(f.properties.lot)).map((f) => {
    const g = JSON.parse(JSON.stringify(f.geometry));
    if (shifted) { const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; polys.forEach((poly) => poly.forEach((r) => r.forEach((p, i) => { r[i] = shift(p); }))); }
    return { type: 'Feature', properties: { lot: f.properties.lot, choisi: terre.lots.includes(f.properties.lot), voisin: terre.voisins.includes(f.properties.lot) }, geometry: g };
  });
}
// coins : sommets où la ligne tourne de plus de 12°
function coins(ring) {
  const out = [], n = ring.length - 1; // dernier = premier
  for (let i = 0; i < n; i++) {
    const a = toXY(ring[(i - 1 + n) % n]), b = toXY(ring[i]), c = toXY(ring[(i + 1) % n]);
    const b1 = Math.atan2(b[0] - a[0], b[1] - a[1]), b2 = Math.atan2(c[0] - b[0], c[1] - b[1]);
    let d = Math.abs(deg(b2 - b1)) % 360; if (d > 180) d = 360 - d;
    if (d > 12) out.push(i);
  }
  return out;
}
/* Baux de villégiature choisis : ajoutés au cadastre comme des « lots » (id BAIL-…) */
function injecterBaux() {
  if (!terre.baux || !terre.baux.length) return;
  if (!cadastre) cadastre = { type: 'FeatureCollection', features: [] };
  terre.baux.forEach((b) => { cadastre.features = cadastre.features.filter((f) => f.properties.lot !== b.lot);
    cadastre.features.push({ type: 'Feature', properties: { lot: b.lot }, geometry: b.geom }); });
}
const estBail = (lot) => String(lot).startsWith('BAIL-');
const nomLot = (lot) => (estBail(lot) ? 'Bail' : 'Lot ' + lot);
function buildRings() {
  injecterBaux();
  rings = []; terre.decalage = calculDecalage();
  const feats = lotFeatures(true);
  const cibles = terre.lots.length ? feats.filter((f) => f.properties.choisi) : feats;
  cibles.forEach((f) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    polys.forEach((poly) => {
      const r = poly[0].filter((p, i, a) => i === 0 || dist(p, a[i - 1]) > 0.3);
      if (r.length < 4) return;
      const xy = r.map(toXY), cum = [0];
      for (let i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
      rings.push({ lot: f.properties.lot, ll: r, xy, cum, coins: coins(r), geom: f.geometry });
    });
  });
}

/* ---------- Carte ---------- */
function fc(features) { return { type: 'FeatureCollection', features }; }
function dataLots() { return fc(lotFeatures(true)); }
function dataCoins() {
  const f = [];
  rings.forEach((r) => r.coins.forEach((i) => f.push({ type: 'Feature', properties: { lot: r.lot }, geometry: { type: 'Point', coordinates: r.ll[i] } })));
  return fc(f);
}
// étiquettes à part : si la police ne charge pas (hors ligne), les lignes restent visibles
function centre(ring) { const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]); let c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  if (!pointInRing(c, ring)) c = ring[Math.floor(ring.length / 2)]; return c; }
function dataEtiq() {
  const f = [];
  lotFeatures(true).forEach((x) => { const polys = x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates;
    const big = polys.reduce((a, b) => (areaM2(b[0]) > areaM2(a[0]) ? b : a));
    f.push({ type: 'Feature', properties: { k: 'lot', t: estBail(x.properties.lot) ? 'Bail' : x.properties.voisin ? x.properties.lot + '\nvoisin' : x.properties.lot, choisi: x.properties.choisi, voisin: x.properties.voisin }, geometry: { type: 'Point', coordinates: centre(big[0]) } }); });
  terre.zones.forEach((z) => { if (estTerr(z)) return; const e = ESSENCES[z.essence] || ESSENCES.autre;
    f.push({ type: 'Feature', properties: { k: 'ess', t: z.nom || e.nom, c: e.c }, geometry: { type: 'Point', coordinates: centre(ferme(z.coords)) } }); });
  return fc(f);
}
const estTerr = (z) => z.essence === 'territoire';
let partages = [];
function dataTerr() {
  const mes = (AFF.terr ? terre.zones.filter(estTerr) : []).map((z) => ({ type: 'Feature', properties: { id: z.id, nom: z.nom || 'Territoire de chasse', autre: false }, geometry: { type: 'Polygon', coordinates: [ferme(z.coords)] } }));
  const ids = new Set(terre.zones.map((z) => z.id));
  const aut = (AFF.partages ? partages : []).filter((p) => !ids.has(p.id)).map((p) => ({ type: 'Feature', properties: { id: p.id, nom: p.nom || 'Territoire partagé', autre: true }, geometry: { type: 'Polygon', coordinates: [ferme(p.geom)] } }));
  return fc(mes.concat(aut));
}
function dataEss() {
  return fc(terre.zones.filter((z) => !estTerr(z)).map((z) => ({ type: 'Feature', properties: { id: z.id, c: (ESSENCES[z.essence] || ESSENCES.autre).c, nom: z.nom || (ESSENCES[z.essence] || ESSENCES.autre).nom },
    geometry: { type: 'Polygon', coordinates: [ferme(z.coords)] } })));
}
function dataLignes() {
  return fc(terre.lignes.map((l) => { const t = LIGNES[l.type] || LIGNES.autre;
    return { type: 'Feature', properties: { id: l.id, type: l.type, c: t.c, w: t.w }, geometry: { type: 'LineString', coordinates: l.coords } }; }));
}
function buildStyle() {
  const tpl = store.get('tileTemplate');
  const sources = {
    sat: { type: 'raster', tiles: [SAT_TILES], tileSize: 256, maxzoom: 19, attribution: 'Imagerie © Gouvernement du Québec' },
    zone: { type: 'geojson', data: zone || fc([]) },
    lots: { type: 'geojson', data: dataLots() },
    coins: { type: 'geojson', data: dataCoins() },
    ess: { type: 'geojson', data: dataEss() },
    terr: { type: 'geojson', data: dataTerr() },
    gouv: { type: 'geojson', data: dataGouv() },
    etiq: { type: 'geojson', data: dataEtiq() },
    lignes: { type: 'geojson', data: dataLignes() },
    cible: { type: 'geojson', data: fc([]) },
    dessin: { type: 'geojson', data: fc([]) },
    baux: { type: 'raster', tiles: [BAUX_WMS + '?service=WMS&version=1.3.0&request=GetMap&layers=0,1&styles=&crs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/png&transparent=true'], tileSize: 256, minzoom: 10, attribution: 'Baux © MRNF (CC-BY 4.0)' },
  };
  const layers = [{ id: 'fond', type: 'background', paint: { 'background-color': '#15180F' } }];
  // Fonds de carte : SAT (imagerie), TOPO (carte topo 1/20 000 du Québec, tactique ou couleur), NUIT (vecteur sombre + relief)
  sources.dem = { type: 'raster-dem', tiles: [DEM_TILES], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Relief : AWS Terrain Tiles' };
  if (tpl) {
    sources.omt = { type: 'vector', tiles: [tpl], minzoom: 0, maxzoom: 14,
      attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' };
    layers.push(
      { id: 'foret', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['wood', 'forest']]], paint: { 'fill-color': '#1A2216' } },
      { id: 'champs', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'farmland', 'scrub']]], paint: { 'fill-color': '#23271A' } },
      { id: 'humide', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: ['==', ['get', 'class'], 'wetland'], paint: { 'fill-color': '#1A2621' } },
      { id: 'parcs', type: 'line', source: 'omt', 'source-layer': 'park', paint: { 'line-color': '#5C7A3A', 'line-width': 1, 'line-dasharray': [3, 2] } },
      { id: 'eau', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#14303D' } },
      { id: 'cours-eau', type: 'line', source: 'omt', 'source-layer': 'waterway', paint: { 'line-color': '#3F7E9C', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 16, 2.5] } },
      { id: 'batiments', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': '#3A372E' } },
      { id: 'limites', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['<=', ['get', 'admin_level'], 8], paint: { 'line-color': '#5F5670', 'line-width': 1, 'line-dasharray': [4, 2] } },
      { id: 'chemins', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'track'], minzoom: 11, paint: { 'line-color': '#6B5E45', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 17, 2.5], 'line-dasharray': [2, 1] } },
      { id: 'routes', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['!', ['in', ['get', 'class'], ['literal', ['path', 'track']]]],
        paint: { 'line-color': ['match', ['get', 'class'], 'motorway', '#8A7448', 'trunk', '#8A7448', 'primary', '#77705A', 'secondary', '#6E6A58', '#5E5A4A'],
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, ['match', ['get', 'class'], 'motorway', 1.2, 'trunk', 1.2, 'primary', 0.9, 0.3], 17, ['match', ['get', 'class'], 'motorway', 5, 'trunk', 4.5, 'primary', 4, 'secondary', 3.5, 3]] } },
      { id: 'sentiers', type: 'line', source: 'omt', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'path'], minzoom: 12, paint: { 'line-color': '#7A6A52', 'line-width': 1.1, 'line-dasharray': [2, 2] } },
    );
  }
  const fv = (f) => ({ visibility: fond === f ? 'visible' : 'none' });
  layers.push({ id: 'relief', type: 'hillshade', source: 'dem', layout: fv('nuit'), paint: { 'hillshade-shadow-color': '#000', 'hillshade-highlight-color': '#6B6A55', 'hillshade-accent-color': '#000', 'hillshade-exaggeration': 0.6 } });
  layers.push({ id: 'satellite', type: 'raster', source: 'sat', layout: fv('sat'), paint: { 'raster-brightness-max': 0.85, 'raster-saturation': -0.15, 'raster-contrast': 0.05 } });
  if (tpl) layers.push({ id: 'noms-routes', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13,
    layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': [FONT], 'text-size': 11 },
    paint: { 'text-color': '#ECE6D6', 'text-halo-color': '#14170F', 'text-halo-width': 1.4 } });
  const vis = (on) => ({ visibility: on ? 'visible' : 'none' });
  layers.push(
    { id: 'ess-fill', type: 'fill', source: 'ess', layout: vis(essOn), paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.32 } },
    { id: 'ess-ligne', type: 'line', source: 'ess', layout: vis(essOn), paint: { 'line-color': ['get', 'c'], 'line-width': 1.6 } },
    { id: 'gouv-fill', type: 'fill', source: 'gouv', layout: vis(AFF.gouv), paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.38 } },
    { id: 'gouv-ligne', type: 'line', source: 'gouv', layout: vis(AFF.gouv), paint: { 'line-color': ['get', 'c'], 'line-width': 1.2, 'line-opacity': 0.9 } },
    { id: 'gouv-nom', type: 'symbol', source: 'gouv', minzoom: 15, layout: Object.assign(vis(AFF.gouv), { 'text-field': ['get', 't'], 'text-font': [FONT], 'text-size': 10 }), paint: { 'text-color': '#F2EBC8', 'text-halo-color': '#000', 'text-halo-width': 1.4 } },
    { id: 'terr-fill', type: 'fill', source: 'terr', paint: { 'fill-color': ['case', ['get', 'autre'], '#A8B67E', '#E8893A'], 'fill-opacity': 0.08 } },
    { id: 'terr-ligne', type: 'line', source: 'terr', paint: { 'line-color': ['case', ['get', 'autre'], '#A8B67E', '#E8893A'], 'line-width': 2.6, 'line-dasharray': [3, 2] } },
    { id: 'terr-nom', type: 'symbol', source: 'terr', minzoom: 12, layout: { 'text-field': ['upcase', ['get', 'nom']], 'text-font': [FONT], 'text-size': 11, 'text-letter-spacing': 0.1, 'symbol-placement': 'line', 'text-offset': [0, -0.8] },
      paint: { 'text-color': ['case', ['get', 'autre'], '#C9D69A', '#F2A65E'], 'text-halo-color': '#000', 'text-halo-width': 1.6 } },
    { id: 'zone-ligne', type: 'line', source: 'zone', layout: vis(!terre.lots.length), paint: { 'line-color': '#F7DBA7', 'line-width': 1.2, 'line-opacity': 0.5, 'line-dasharray': [4, 3] } },
    { id: 'lots-fill', type: 'fill', source: 'lots', layout: vis(lotsOn), paint: { 'fill-color': '#B8B06A', 'fill-opacity': ['case', ['==', ['get', 'choisi'], true], 0.16, 0.0] } },
    { id: 'lots-halo', type: 'line', source: 'lots', filter: ['!=', ['get', 'voisin'], true], layout: vis(lotsOn), paint: { 'line-color': '#000', 'line-opacity': 0.6, 'line-width': ['case', ['==', ['get', 'choisi'], true], 6, 3] } },
    { id: 'voisins-fill', type: 'fill', source: 'lots', filter: ['==', ['get', 'voisin'], true], layout: vis(lotsOn), paint: { 'fill-color': '#FF9A4D', 'fill-opacity': 0.08 } },
    { id: 'voisins-halo', type: 'line', source: 'lots', filter: ['==', ['get', 'voisin'], true], layout: vis(lotsOn), paint: { 'line-color': '#000', 'line-opacity': 0.6, 'line-width': 4 } },
    { id: 'voisins-ligne', type: 'line', source: 'lots', filter: ['==', ['get', 'voisin'], true], layout: vis(lotsOn), paint: { 'line-color': '#FF9A4D', 'line-width': 2, 'line-dasharray': [3, 2] } },
    { id: 'lots-ligne', type: 'line', source: 'lots', filter: ['!=', ['get', 'voisin'], true], layout: vis(lotsOn), paint: { 'line-color': ['case', ['==', ['get', 'choisi'], true], '#E6D69C', '#D8D4C4'], 'line-width': ['case', ['==', ['get', 'choisi'], true], 3.5, 1.1], 'line-opacity': ['case', ['==', ['get', 'choisi'], true], 1, 0.6] } },
    { id: 'lignes-halo', type: 'line', source: 'lignes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#000', 'line-opacity': 0.5, 'line-width': ['+', ['get', 'w'], 2] } },
    ...Object.entries(LIGNES).map(([k, t]) => ({ id: 'ligne-' + k, type: 'line', source: 'lignes', filter: ['==', ['get', 'type'], k],
      layout: { 'line-cap': t.d ? 'butt' : 'round', 'line-join': 'round' }, paint: Object.assign({ 'line-color': t.c, 'line-width': t.w }, t.d ? { 'line-dasharray': t.d } : {}) })),
    { id: 'cible', type: 'line', source: 'cible', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#E8893A', 'line-width': 7, 'line-opacity': 0.9 } },
    { id: 'cible-pied', type: 'line', source: 'cible', filter: ['==', ['get', 'k'], 'pied'], paint: { 'line-color': '#FFFFFF', 'line-width': 2, 'line-dasharray': [1, 1] } },
    { id: 'coins', type: 'circle', source: 'coins', layout: vis(lotsOn), minzoom: 13.5, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14, 4, 18, 9], 'circle-color': '#15160F', 'circle-stroke-color': '#E6D69C', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 14, 1.5, 18, 3] } },
    { id: 'coins-c', type: 'circle', source: 'coins', layout: vis(lotsOn), minzoom: 15, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 1.5, 18, 3.5], 'circle-color': '#E6D69C' } },
    { id: 'lots-num', type: 'symbol', source: 'etiq', filter: ['==', ['get', 'k'], 'lot'], layout: Object.assign(vis(lotsOn), { 'text-field': ['get', 't'], 'text-font': [FONT], 'text-size': ['case', ['==', ['get', 'choisi'], true], 14, 11], 'text-allow-overlap': false }),
      paint: { 'text-color': ['case', ['==', ['get', 'choisi'], true], '#F2E3B0', ['==', ['get', 'voisin'], true], '#E8893A', '#E8E6DA'], 'text-halo-color': '#000', 'text-halo-width': 1.8 } },
    { id: 'ess-nom', type: 'symbol', source: 'etiq', filter: ['==', ['get', 'k'], 'ess'], minzoom: 15, layout: Object.assign(vis(essOn), { 'text-field': ['get', 't'], 'text-font': [FONT], 'text-size': 11 }),
      paint: { 'text-color': ['get', 'c'], 'text-halo-color': '#000', 'text-halo-width': 1.4 } },
    { id: 'baux', type: 'raster', source: 'baux', minzoom: 12, layout: vis(lotsOn), paint: { 'raster-opacity': 0.95 } },
    { id: 'dessin-fill', type: 'fill', source: 'dessin', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#FF7A2E', 'fill-opacity': 0.2 } },
    { id: 'dessin-ligne', type: 'line', source: 'dessin', paint: { 'line-color': '#FF7A2E', 'line-width': 3, 'line-dasharray': [2, 1] } },
    { id: 'dessin-pts', type: 'circle', source: 'dessin', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#FF7A2E', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } },
  );
  if (tpl) layers.push({ id: 'lieux', type: 'symbol', source: 'omt', 'source-layer': 'place', layout: { 'text-field': ['get', 'name'], 'text-font': [FONT], 'text-size': 12 },
    paint: { 'text-color': '#ECE6D6', 'text-halo-color': '#14170F', 'text-halo-width': 1.4 } },
    { id: 'noms-eau', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 11, layout: { 'text-field': ['get', 'name'], 'text-font': [FONT], 'text-size': 11 },
    paint: { 'text-color': '#8FC7E0', 'text-halo-color': '#14170F', 'text-halo-width': 1.2 } });
  // Styles OpenFreeMap (Sombre, Clair, Liberty) : on prend leur fond et on met nos couches par-dessus
  const ofm = STYLES_OFM[fond] && stylesOfm[fond];
  if (ofm) {
    const base = JSON.parse(JSON.stringify(ofm));
    Object.values(base.sources).forEach((src) => { if (src.type === 'vector' && tpl) { delete src.url; src.tiles = [tpl]; src.minzoom = 0; src.maxzoom = 14; } });
    const i = layers.findIndex((l) => l.id === 'relief');
    const nos = layers.slice(i).filter((l) => !['noms-routes', 'lieux', 'noms-eau'].includes(l.id) && l.source !== 'omt');
    const src = Object.assign({}, sources); delete src.omt;
    return { version: 8, glyphs: base.glyphs || GLYPHS, sprite: base.sprite, sources: Object.assign(base.sources, src), layers: base.layers.concat(nos) };
  }
  if (fond === 'otm') { sources.otm = { type: 'raster', tiles: ['https://a.tile.opentopomap.org/{z}/{x}/{y}.png', 'https://b.tile.opentopomap.org/{z}/{x}/{y}.png', 'https://c.tile.opentopomap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 17, attribution: 'Style © OpenTopoMap (CC-BY-SA) · © OpenStreetMap' };
    layers.splice(layers.findIndex((l) => l.id === 'satellite'), 0, { id: 'otm', type: 'raster', source: 'otm', paint: { 'raster-brightness-max': 0.95 } }); }
  return { version: 8, glyphs: GLYPHS, sources, layers };
}
/* Styles OpenFreeMap : téléchargés une fois et gardés pour le hors ligne */
const STYLES_OFM = { dark: 'https://tiles.openfreemap.org/styles/dark', positron: 'https://tiles.openfreemap.org/styles/positron', liberty: 'https://tiles.openfreemap.org/styles/liberty' };
const stylesOfm = {};
async function chargerStyleOfm(f) {
  if (stylesOfm[f]) return true;
  try { const c = localStorage.getItem('mt.style.' + f); if (c) { stylesOfm[f] = JSON.parse(c); return true; } } catch (e) {}
  if (!navigator.onLine) return false;
  try { const j = await (await fetch(STYLES_OFM[f])).json(); stylesOfm[f] = j; try { localStorage.setItem('mt.style.' + f, JSON.stringify(j)); } catch (e) {} return true; } catch (e) { return false; }
}
function reloadStyle() { if (map) { map.setStyle(buildStyle()); } }
function renderData() {
  if (!map || !map.getSource('lots')) return;
  setLayerVis(['zone-ligne'], !terre.lots.length || pickLots);
  if (map.getSource('zone')) map.getSource('zone').setData(zone || fc([]));
  map.getSource('lots').setData(dataLots());
  map.getSource('coins').setData(dataCoins());
  map.getSource('ess').setData(dataEss());
  if (map.getSource('terr')) map.getSource('terr').setData(dataTerr());
  if (map.getSource('gouv')) map.getSource('gouv').setData(dataGouv());
  appliquerAffichage();
  map.getSource('lignes').setData(dataLignes());
  map.getSource('etiq').setData(dataEtiq());
  renderMarkers();
}
/* ---------- Affichage (couches à cocher) ---------- */
const COUCHES_AFF = {
  lots: ['lots-fill', 'lots-halo', 'lots-ligne', 'lots-num', 'coins', 'coins-c'],
  voisins: ['voisins-fill', 'voisins-halo', 'voisins-ligne'],
  baux: ['baux'], ess: ['ess-fill', 'ess-ligne', 'ess-nom'], gouv: ['gouv-fill', 'gouv-ligne', 'gouv-nom'],
  lignes: ['lignes-halo'].concat(Object.keys(LIGNES).map((k) => 'ligne-' + k)),
  analyse: ['ana-img', 'ana-tr', 'ana-pts', 'ana-pts-t', 'ana-sel', 'ana-sel-f', 'ana-sel-d', 'ana-sel-dt'],
};
function appliquerAffichage() {
  if (!map) return;
  Object.entries(COUCHES_AFF).forEach(([k, ls]) => setLayerVis(ls.filter((l) => map.getLayer(l)), !!AFF[k]));
  if (pickLots) setLayerVis(COUCHES_AFF.lots.filter((l) => !/coins/.test(l)), true);
}
function menuAffichage() {
  const L = [
    ['lots', 'Lignes de lots et coins', ICO.lots], ['voisins', 'Terres voisines', ICO.lots], ['baux', 'Baux (terres publiques)', ICO.bail],
    ['terr', 'Mes territoires de chasse', ICO.terr], ['partages', 'Territoires partagés par d\'autres', ICO.terr],
    ['points', 'Points (caches, salines…)', ICO.point], ['obs', 'Observations de chasse (signes, gibier vu)', ICO.point], ['lignes', 'Chemins, sentiers, ruisseaux tracés', ICO.ligne],
    ['ess', 'Mes zones d\'essences', ICO.arbre], ['gouv', 'Peuplements forestiers du gouvernement', ICO.arbre], ['analyse', 'Analyse de chasse (zones chaudes)', ICO.terr]];
  sheet('<h2>AFFICHAGE</h2><p class="muted small">Coche ce que tu veux voir sur la carte.</p><div class="aff-liste">' +
    L.map(([k, t, i]) => '<label class="aff"><span class="ic">' + i + '</span><span class="t">' + esc(t) + (k === 'gouv' ? '<em>Carte écoforestière du MRNF. <b style="color:#2E7D4F">■</b> résineux <b style="color:#7FA650">■</b> mélangé <b style="color:#C9D84A">■</b> feuillus <b style="color:#E8893A">■</b> coupe ou brûlis de moins de 20 ans <b style="color:#6FB0E0">■</b> plantation. Zoome sur ton secteur; touche un peuplement pour le détail.</em>' : '') + '</span><input type="checkbox" data-k="' + k + '"' + (AFF[k] ? ' checked' : '') + '></label>').join('') + '</div>');
  $('sheet').querySelectorAll('input[data-k]').forEach((c) => { c.onchange = () => {
    AFF[c.dataset.k] = c.checked; localStorage.setItem('mt.aff', JSON.stringify(AFF)); lotsOn = AFF.lots; essOn = AFF.ess;
    if (c.dataset.k === 'gouv' && c.checked) { if (map.getZoom() < 13) toast('Zoome sur ton secteur pour voir les peuplements.'); chargerGouv(); }
    renderData();
  }; });
}

/* ---------- Aller à ---------- */
function menuAllerA() { menuListe(); }

/* ---------- Peuplements du gouvernement (carte écoforestière, par le relais ecofor) ---------- */
const GOUV = { cases: {}, feats: new Map() };
const ESS_CODES = { SB: 'sapin', EN: 'épinette noire', EB: 'épinette blanche', ER: 'érable rouge', ES: 'érable à sucre', BB: 'bouleau blanc', BJ: 'bouleau jaune', PE: 'peupliers', PT: 'peuplier faux-tremble', FI: 'feuillus intolérants', FT: 'feuillus tolérants', FX: 'feuillus', RX: 'résineux', PB: 'pin blanc', PG: 'pin gris', PR: 'pin rouge', TO: 'thuya (cèdre)', PU: 'pruche', ML: 'mélèze', EP: 'épinettes', CH: 'chêne', FR: 'frêne', OR: 'orme', HG: 'feuillus humides' };
const ORIG_TXT = { CT: 'coupe totale', CPR: 'coupe avec protection de la régénération', CPRS: 'coupe avec protection de la régénération et des sols', BR: 'brûlis', FR: 'friche', P: 'plantation', CHT: 'chablis total', ES: 'épidémie sévère' };
function couleurGouv(p) {
  const an = +p.an_origine || 0;
  if (p.origine && /^(CT|CPR|CPRS|CRS|BR|CHT|ES)/.test(p.origine) && an && new Date().getFullYear() - an <= 20) return '#E8893A';
  if (p.origine === 'P') return '#6FB0E0'; if (p.origine === 'FR') return '#D4B483';
  return ({ F: '#C9D84A', M: '#7FA650', R: '#2E7D4F' })[p.type_couv] || null;
}
function dataGouv() {
  if (!AFF.gouv) return fc([]);
  return fc([...GOUV.feats.values()].map((f) => { const c = couleurGouv(f.properties); return c ? { type: 'Feature', properties: Object.assign({}, f.properties, { c, t: (f.properties.gr_ess || f.properties.origine || '') + (f.properties.cl_age ? ' ' + f.properties.cl_age : '') }), geometry: f.geometry } : null; }).filter(Boolean));
}
async function chargerGouv() {
  if (!AFF.gouv || !map || map.getZoom() < 13 || !navigator.onLine) return;
  const b = map.getBounds(), P = 0.04, Q = 0.03, cases = [];
  for (let x = Math.floor(b.getWest() / P); x <= Math.floor(b.getEast() / P); x++) for (let y = Math.floor(b.getSouth() / Q); y <= Math.floor(b.getNorth() / Q); y++) if (!GOUV.cases[x + ',' + y]) cases.push([x, y]);
  if (cases.length > 12) return;
  await Promise.all(cases.map(async ([x, y]) => {
    GOUV.cases[x + ',' + y] = 1;
    try {
      const { data } = await sb.functions.invoke('ecofor', { body: { bbox: [x * P, y * Q, (x + 1) * P, (y + 1) * Q] } });
      (data && data.peuplements ? data.peuplements.features : []).forEach((f) => { const k = JSON.stringify(f.geometry.coordinates[0] && f.geometry.coordinates[0][0]) + (f.properties.gr_ess || '') + (f.properties.cl_age || ''); GOUV.feats.set(k, f); });
    } catch (e) { delete GOUV.cases[x + ',' + y]; }
  }));
  if (map.getSource('gouv')) map.getSource('gouv').setData(dataGouv());
}
function ficheGouv(p) {
  const ess = (p.gr_ess || '').match(/.{1,2}/g) || [], age = p.cl_age || '';
  const txtAge = /^\d+$/.test(age) ? 'environ ' + age + ' ans' : age.startsWith('J') ? 'jeune, âges mélangés' : age.startsWith('V') ? 'vieux, âges mélangés' : '—';
  fiche('<h3><span class="h-ic">' + ICO.arbre + '</span>Peuplement (gouv.)</h3>' +
    '<p class="small"><b>Type :</b> ' + ({ F: 'feuillus', M: 'mélangé', R: 'résineux' }[p.type_couv] || '—') + '<br><b>Essences :</b> ' + (ess.length ? ess.map((c) => ESS_CODES[c] || c).join(', ') : '—') + '<br><b>Âge :</b> ' + txtAge +
    (p.origine ? '<br><b>Origine :</b> ' + (ORIG_TXT[p.origine] || p.origine) + (p.an_origine ? ' (' + p.an_origine + ')' : '') : '') + (p.perturb ? '<br><b>Perturbation :</b> ' + p.perturb + (p.an_perturb ? ' (' + p.an_perturb + ')' : '') : '') + '</p>' +
    '<p class="small muted">Carte écoforestière du MRNF (CC-BY 4.0). Peut ne pas montrer les coupes très récentes.</p>', []);
}
function renderMarkers() {
  markers.forEach((m) => m.remove()); markers = [];
  terre.points.forEach((p) => {
    if (!visible(p) || !AFF.points) return;
    if (estObs(p) && !AFF.obs) return; // observations de chasse : cachées sauf si cochées (AFFICHAGE ou analyse)
    const t = POINTS[p.type] || POINTS.autre;
    const el = document.createElement('div'); el.className = 'pin' + (p.vis === 'moi' ? ' moi' : ''); el.innerHTML = t.i;
    el.addEventListener('click', (e) => { e.stopPropagation(); if (!$('ligne').hidden) { const t = POINTS[p.type] || POINTS.autre; allerVersPoint(p.coord, p.nom || t.nom, t.nom); return; } fichePoint(p); });
    markers.push(new maplibregl.Marker({ element: el }).setLngLat(p.coord).addTo(map));
  });
}
function setLayerVis(ids, on) { ids.forEach((l) => { if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none'); }); }
function fitZone() {
  if (!(terre.lots.length && rings.length) && !zone) { map.fitBounds([[QC_BOUNDS[0], QC_BOUNDS[1]], [QC_BOUNDS[2], QC_BOUNDS[3]]], { padding: 20 }); return; }
  const src = terre.lots.length && rings.length ? rings.flatMap((r) => r.ll) : zone.geometry.coordinates[0];
  const lons = src.map((p) => p[0]), lats = src.map((p) => p[1]);
  map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 40, duration: 600 });
}
function initMap() {
  map = new maplibregl.Map({ container: 'map', style: buildStyle(), bounds: zone || terre.lots.length ? zoneBbox(50) : QC_BOUNDS, fitBoundsOptions: { padding: 30 },
    attributionControl: { compact: true }, maxZoom: 20, dragRotate: false, pitchWithRotate: false });
  map.touchZoomRotate.disableRotation();
  map.on('click', onMapClick);
  map.on('dragstart', () => { if (follow) { follow = false; $('b-aller').classList.remove('on'); } });
  map.on('moveend', () => { if (AFF.gouv) chargerGouv(); });
  map.on('styledata', () => { if (map.isStyleLoaded()) renderMarkers(); });
  map.once('load', renderMarkers);
}
function onMapClick(e) {
  const ll = [e.lngLat.lng, e.lngLat.lat];
  if (outil) { ajoutSommet(ll); return; }
  if (EDIT) { EDIT.sel = null; majEdit(); return; }
  if (typeof ANA !== 'undefined' && ANA.choixDepart) { departChoisi(ll); return; }
  if ($('ligne') && !$('ligne').hidden) { choisirCibleCarte(e.point, ll); return; }
  if (pickLots) { const f = map.queryRenderedFeatures(e.point, { layers: ['lots-fill', 'lots-ligne'] })[0]; if (f) toggleLot(f.properties.lot); else identifierBail(e.point, ll); return; }
  const lg = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: Object.keys(LIGNES).map((k) => 'ligne-' + k) })[0];
  if (lg) { const l = terre.lignes.find((x) => x.id === lg.properties.id); if (l) return ficheLigne(l); }
  const tz = map.queryRenderedFeatures([[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]], { layers: ['terr-ligne'] })[0];
  if (tz) { const z = terre.zones.find((x) => x.id === tz.properties.id); if (z) return ficheTerr(z); const p = partages.find((x) => x.id === tz.properties.id); if (p) return ficheTerrPartage(p); }
  const ez = map.queryRenderedFeatures(e.point, { layers: ['ess-fill'] })[0];
  const lot = map.queryRenderedFeatures(e.point, { layers: ['lots-fill'] })[0] || lotAt(ll);
  if (ez) { const z = terre.zones.find((x) => x.id === ez.properties.id); if (z) return ficheZone(z, lot); }
  if (lot) return ficheLot(lot.properties ? lot.properties.lot : lot.lot, ll);
  const gv = AFF.gouv && map.getLayer('gouv-fill') ? map.queryRenderedFeatures(e.point, { layers: ['gouv-fill'] })[0] : null;
  if (gv) return ficheGouv(gv.properties);
  fermerFiche(); identifierBail(e.point, ll);
}
function lotAt(ll) {
  const f = lotFeatures(true).find((x) => inPoly(ll, x.geometry));
  return f ? { lot: f.properties.lot } : null;
}

/* ---------- GPS, moyenne et boussole ---------- */
function startGps() {
  if (!('geolocation' in navigator)) { toast('GPS non disponible sur cet appareil.'); return; }
  if (startGps.on) return; startGps.on = true;
  navigator.geolocation.watchPosition(onPos, (err) => {
    startGps.on = false;
    toast(err.code === 1 ? 'Localisation refusée : active-la dans Réglages → Confidentialité → Service de localisation.' : 'GPS indisponible pour le moment.', 4500);
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
}
function onPos(p) {
  window.__vitesse = p.coords.speed || 0;
  const raw = [p.coords.longitude, p.coords.latitude], a = p.coords.accuracy || 30;
  if (typeof p.coords.heading === 'number' && !isNaN(p.coords.heading) && (p.coords.speed || 0) > 0.6) gpsSpeedCourse = p.coords.heading;
  // Moyenne : tant qu'on reste dans un rayon de ~5 m, on fait la moyenne pondérée des positions
  if (fixes.length) {
    const m = moyenne(fixes);
    if (dist(m.p, raw) > Math.max(6, a * 0.8)) fixes = [];
  }
  fixes.push({ p: raw, a, t: Date.now() }); if (fixes.length > 60) fixes.shift();
  const m = moyenne(fixes);
  pos = fixes.length >= 4 ? m.p : raw;
  acc = fixes.length >= 4 ? m.a : a;
  if (!meMarker) { const el = document.createElement('div'); el.className = 'me'; meMarker = new maplibregl.Marker({ element: el }).setLngLat(raw).addTo(map); }
  else meMarker.setLngLat(raw);
  const box = $('gps-box'); box.hidden = false;
  box.innerHTML = 'GPS ±' + Math.round(a) + ' m' + (fixes.length >= 4 ? '<br><span style="color:#9BC26B">moyenne ' + fixes.length + ' pos. ±' + acc.toFixed(1).replace('.', ',') + ' m</span>' : '');
  if (follow) map.easeTo({ center: raw, duration: 500 });
  majHud();
  if (!$('ligne').hidden) majLigne();
}
function moyenne(list) {
  let sw = 0, x = 0, y = 0;
  list.forEach((f) => { const w = 1 / (f.a * f.a); sw += w; x += f.p[0] * w; y += f.p[1] * w; });
  const best = Math.min(...list.map((f) => f.a));
  // précision estimée : meilleure précision divisée par √n (plafonnée)
  return { p: [x / sw, y / sw], a: Math.max(best / Math.sqrt(list.length), 1.5) };
}
async function enableCompass() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      if ((await DeviceOrientationEvent.requestPermission()) !== 'granted') { toast('Boussole refusée.'); return; }
    }
    if (enableCompass.on) return; enableCompass.on = true;
    window.addEventListener('deviceorientation', (e) => {
      let h = null;
      if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
      else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
      if (h === null) return;
      const o = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      heading = (h + o + 360) % 360;
      if (!$('ligne').hidden) majFleche();
    });
    $('ln-compass').classList.add('on'); toast('Boussole activée : tiens le téléphone à plat.');
  } catch (e) { toast('Boussole indisponible.'); }
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    if (!on && wakeLock) { wakeLock.release(); wakeLock = null; }
  } catch (e) {}
}

/* ---------- Trouver la ligne ---------- */
let cibleBearing = null, derniereD = null, ptCible = null;
function plusProche(P) {
  let best = null;
  rings.forEach((r, ri) => {
    for (let i = 0; i < r.xy.length - 1; i++) {
      const pr = projSeg(P, r.xy[i], r.xy[i + 1]);
      if (!best || pr.d < best.d) best = Object.assign(pr, { ri, i });
    }
  });
  return best;
}
function sectionsTerre() { // lignes entre deux coins, sans doublon (ligne commune à deux lots)
  const out = [];
  rings.forEach((r, ri) => {
    const n = r.xy.length - 1, cs = [...new Set(r.coins.map((c) => c % n))].sort((a, b) => a - b);
    const tranches = [];
    if (cs.length < 2) tranches.push([...Array(n).keys()]);
    else cs.forEach((c, j) => { const fin = cs[(j + 1) % cs.length], segs = []; let i = c; do { segs.push(i); i = (i + 1) % n; } while (i !== fin); tranches.push(segs); });
    const cx = r.xy.slice(0, n).reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
    tranches.forEach((segs) => {
      const L = segs.reduce((t, i) => t + (r.cum[i + 1] - r.cum[i]), 0);
      if (L < 15) return;
      let rest = L / 2, mid = r.xy[segs[0]];
      for (const i of segs) { const l = r.cum[i + 1] - r.cum[i]; if (rest <= l) { const t = l ? rest / l : 0; mid = [r.xy[i][0] + t * (r.xy[i + 1][0] - r.xy[i][0]), r.xy[i][1] + t * (r.xy[i + 1][1] - r.xy[i][1])]; break; } rest -= l; }
      const dbl = out.find((o) => Math.hypot(o.mid[0] - mid[0], o.mid[1] - mid[1]) < 15 && Math.abs(o.L - L) < Math.max(15, L * 0.1));
      if (dbl) { if (dbl.lots.indexOf(r.lot) < 0) dbl.lots.push(r.lot); return; }
      out.push({ ri, segs, L, mid, lots: [r.lot], cote: ['nord', 'est', 'sud', 'ouest'][Math.round(bearing(toLL(cx), toLL(mid)) / 90) % 4] });
    });
  });
  return out;
}
function prochSurRing(P, ri, segs) {
  const r = rings[ri]; let best = null;
  for (let i = 0; i < r.xy.length - 1; i++) {
    if (segs && segs.indexOf(i) < 0) continue; const pr = projSeg(P, r.xy[i], r.xy[i + 1]); if (!best || pr.d < best.d) best = Object.assign(pr, { ri, i }); }
  return best;
}
function ouvrirLigne() {
  if (!cadastre && !terre.points.length) { toast('Les lignes de lots ne sont pas encore chargées : MENU → Télécharger.'); return; }
  fermerFiche(); fermerSheet();
  $('ligne').hidden = false; startGps(); keepAwake(true);
  if (!enableCompass.on && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission !== 'function') enableCompass();
  majLigne();
}
function resetCible() {
  suivi = null; ptCible = null;
  $('ln-follow').textContent = 'ALLER VERS…'; $('ln-follow').classList.remove('on'); $('ln-follow').onclick = menuAllerVers;
  $('ln-close').textContent = 'FERMER'; $('ln-suivi').hidden = true;
}
function fermerLigne() { $('ligne').hidden = true; resetCible(); setCible([]); keepAwake(false); }
function setCible(f) { if (map && map.getSource('cible')) map.getSource('cible').setData(fc(f)); }
function ancreLot(P) { // dans quel lot suis-je ?
  const feats = lotFeatures(true);
  const ici = feats.find((f) => inPoly(toLL(P), f.geometry));
  return ici ? ici.properties : null;
}
function majLigne() {
  $('ln-acc').textContent = acc ? '±' + acc.toFixed(acc < 10 ? 1 : 0).replace('.', ',') + ' m' : '—';
  if (!pos) { $('ln-dir').textContent = 'Recherche du GPS…'; return; }
  if (ptCible) { majPoint(); return; }
  $('ln-cap-l').textContent = 'CAP DE LA LIGNE'; $('ln-coin-l').textContent = 'PROCHAIN COIN';
  if (!rings.length) { $('ln-dir').textContent = 'Aucune ligne de lot chargée.'; return; }
  const P = toXY(pos);
  const best = suivi ? prochSurRing(P, suivi.ri, suivi.segs) : plusProche(P);
  const r = rings[best.ri];
  const A = r.xy[best.i], B = r.xy[best.i + 1];
  const Fll = toLL(best.F);
  cibleBearing = bearing(pos, Fll);
  // côté
  const ici = ancreLot(P), side = $('ln-side');
  if (terre.lots.length) {
    const dedans = ici && ici.choisi;
    side.textContent = dedans ? 'DANS VOTRE TERRE · ' + nomLot(ici.lot).toLowerCase() : (ici && ici.voisin ? 'TERRE VOISINE · lot ' + ici.lot : 'HORS DE VOTRE TERRE' + (ici ? ' · lot ' + ici.lot : ''));
    side.className = 'side ' + (dedans ? 'in' : 'out');
  } else { side.textContent = ici ? 'Lot ' + ici.lot : 'Hors des lots chargés'; side.className = 'side'; }
  $('ln-dist').textContent = fmtM(best.d); derniereD = best.d;
  // sens de la ligne : celui le plus proche de la direction où je regarde/marche
  let segB = bearing(toLL(A), toLL(B));
  let dir = suivi ? suivi.dir : 1;
  if (!suivi) { const h = heading != null ? heading : gpsSpeedCourse; if (h != null && Math.abs(((segB - h + 540) % 360) - 180) > 90) dir = -1; }
  if (dir < 0) segB = (segB + 180) % 360;
  $('ln-cap').textContent = fmtCap(segB);
  // prochain coin dans ce sens
  const s = r.cum[best.i] + best.t * (r.cum[best.i + 1] - r.cum[best.i]), tot = r.cum[r.cum.length - 1];
  let dCoin = null;
  if (r.coins.length) {
    const ds = r.coins.map((ci) => { let d = (r.cum[ci] - s) * dir; if (d < 0.5) d += tot; return d; });
    dCoin = Math.min(...ds);
  }
  $('ln-coin').textContent = dCoin == null ? '—' : fmtM(dCoin);
  if (suivi) {
    // dérive : >0 = je suis à gauche de la ligne (en regardant dans le sens suivi)
    const off = best.cross * dir;
    const cote = off > 0 ? 'gauche' : 'droite', retour = off > 0 ? 'droite' : 'gauche';
    $('ln-derive').innerHTML = best.d < Math.max(2, (acc || 5) * 0.5) ? '<b style="color:#9BC26B">SUR LA LIGNE</b> · cap ' + fmtCap(segB)
      : 'Tu dérives de <b>' + fmtM(best.d) + '</b> à ' + cote + ' → reviens vers la <b>' + retour + '</b>';
    const pct = Math.max(-50, Math.min(50, -off * 2.5)); // 20 m = bord
    const bar = $('ln-bar'); bar.style.left = (pct < 0 ? 50 + pct : 50) + '%'; bar.style.width = Math.abs(pct) + '%';
    $('ln-dir').textContent = nomLot(r.lot) + ' · cap à suivre ' + fmtCap(segB);
  } else {
    $('ln-dir').textContent = best.d < 3 ? 'Tu es sur la ligne · ' + nomLot(r.lot) : 'Ligne · ' + nomLot(r.lot) + ' vers le ' + dirLong(cibleBearing);
  }
  const secF = suivi && suivi.segs ? [{ type: 'Feature', properties: { k: 'seg' }, geometry: { type: 'LineString', coordinates: suivi.segs.map((i) => r.ll[i]).concat([r.ll[suivi.segs[suivi.segs.length - 1] + 1]]) } }] : [];
  setCible(secF.concat([{ type: 'Feature', properties: { k: 'seg' }, geometry: { type: 'LineString', coordinates: [toLL(A), toLL(B)] } },
    { type: 'Feature', properties: { k: 'pied' }, geometry: { type: 'LineString', coordinates: [pos, Fll] } }]));
  suivi && (suivi.segB = segB);
  majFleche();
}
/* ---------- Choisir la cible sur la carte ---------- */
function choisirCibleCarte(px, ll) {
  const mpp = 156543.03 * Math.cos(ll[1] * Math.PI / 180) / Math.pow(2, map.getZoom()), tol = Math.max(8, 28 * mpp);
  const P = toXY(ll);
  // 1. une ligne tracée (chemin, sentier, ruisseau…)
  const lg = map.queryRenderedFeatures([[px.x - 12, px.y - 12], [px.x + 12, px.y + 12]], { layers: Object.keys(LIGNES).map((k) => 'ligne-' + k).filter((l) => map.getLayer(l)) })[0];
  if (lg) { const l = terre.lignes.find((x) => x.id === lg.properties.id); if (l) { const t = LIGNES[l.type] || LIGNES.autre; allerVersPoint(plusProcheSur(l.coords, ll), l.nom || t.nom, t.nom); return; } }
  // 2. une ligne de lot de ma terre
  let best = null;
  sectionsTerre().forEach((sec) => { const b = prochSurRing(P, sec.ri, sec.segs); if (!best || b.d < best.d) best = Object.assign({ sec }, b); });
  if (best && best.d < tol) { resetCible(); toggleSuivi(best.sec); toast('Ligne choisie : la flèche te mène à la ligne, puis la suit.'); return; }
  toast('Touche une ligne de lot, un point ou un chemin (ou ALLER VERS… pour la liste).');
}
function plusProcheSur(coords, ll) {
  const P = toXY(ll); let best = null;
  for (let i = 0; i < coords.length - 1; i++) { const pr = projSeg(P, toXY(coords[i]), toXY(coords[i + 1])); if (!best || pr.d < best.d) best = pr; }
  return best ? toLL(best.F) : coords[0];
}

/* ---------- Itinéraire par les chemins ---------- */
const TYPES_CHEMIN = ['chemin', 'sentier', 'ruban'];
const BOIS = 2.5; // marcher en forêt « coûte » 2,5 fois plus que sur un chemin
const cheminsDispo = () => terre.lignes.filter((l) => TYPES_CHEMIN.includes(l.type) && l.coords.length >= 2);
function calculRoute(A, B) {
  const ls = cheminsDispo(); if (!ls.length) return null;
  const nodes = [toXY(A), toXY(B)], adj = [[], []], add = (i, j, c) => { adj[i].push([j, c]); adj[j].push([i, c]); };
  const neu = (xy) => { nodes.push(xy); adj.push([]); return nodes.length - 1; };
  const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const vtx = [];
  ls.forEach((l) => {
    const xy = l.coords.map(toXY), ids = xy.map(neu);
    for (let i = 1; i < ids.length; i++) add(ids[i - 1], ids[i], d2(xy[i - 1], xy[i]));
    // entrée/sortie du chemin au point le plus proche de A et de B
    [0, 1].forEach((k) => { let b = null;
      for (let i = 0; i < xy.length - 1; i++) { const pr = projSeg(nodes[k], xy[i], xy[i + 1]); if (!b || pr.d < b.d) b = Object.assign({ i }, pr); }
      const n = neu(b.F); add(n, ids[b.i], d2(b.F, xy[b.i])); add(n, ids[b.i + 1], d2(b.F, xy[b.i + 1])); add(k, n, b.d * BOIS); vtx.push(n); });
    ids.forEach((n) => vtx.push(n));
  });
  add(0, 1, d2(nodes[0], nodes[1]) * BOIS);
  // jonctions entre chemins (moins de 30 m)
  for (let a = 0; a < vtx.length; a++) for (let b = a + 1; b < vtx.length; b++) { const d = d2(nodes[vtx[a]], nodes[vtx[b]]); if (d > 0 && d < 30) add(vtx[a], vtx[b], d * BOIS); }
  // Dijkstra
  const n = nodes.length, dist0 = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), vu = new Uint8Array(n);
  dist0[0] = 0;
  for (let it = 0; it < n; it++) {
    let u = -1; for (let i = 0; i < n; i++) if (!vu[i] && (u < 0 || dist0[i] < dist0[u])) u = i;
    if (u < 0 || dist0[u] === Infinity || u === 1) break; vu[u] = 1;
    adj[u].forEach(([v, c]) => { if (dist0[u] + c < dist0[v]) { dist0[v] = dist0[u] + c; prev[v] = u; } });
  }
  const chemin = []; for (let u = 1; u >= 0; u = prev[u]) chemin.unshift(u);
  if (chemin.length <= 2) return null; // tout droit est plus court
  return chemin.map((i) => toLL(nodes[i]));
}
function guideRoute() { // point à viser ~25 m devant sur l'itinéraire, et distance restante
  const r = ptCible.route, P = toXY(pos); let best = null;
  for (let i = 0; i < r.length - 1; i++) { const pr = projSeg(P, toXY(r[i]), toXY(r[i + 1])); if (!best || pr.d < best.d) best = Object.assign({ i }, pr); }
  if (best.d > Math.max(40, (acc || 5) * 2)) return null; // trop loin de l'itinéraire : recalcul
  let reste = 0, vise = null, cumul = 0, cur = best.F;
  for (let i = best.i; i < r.length - 1; i++) {
    const a = i === best.i ? cur : toXY(r[i]), b = toXY(r[i + 1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!vise && cumul + l >= 25) { const t = (25 - cumul) / (l || 1); vise = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; }
    cumul += l; reste += l;
  }
  return { vise: toLL(vise || toXY(r[r.length - 1])), reste, ecart: best.d, etape: best.i === 0 ? 'entree' : best.i >= r.length - 2 ? 'sortie' : 'chemin' };
}
function majPoint() {
  const ll = ptCible.ll; let d = dist(pos, ll), vise = ll, g = null;
  if (ptCible.routeFixe && d > 30) { ptCible.route = ptCible.routeFixe; g = guideRoute(); if (g) { vise = g.vise; d = g.reste; } }
  else if (ptCible.via && d > 30) {
    if (!ptCible.route || !(g = guideRoute())) { ptCible.route = calculRoute(pos, ll); g = ptCible.route ? guideRoute() : null; }
    if (g) { vise = g.vise; d = g.reste; }
  }
  cibleBearing = bearing(pos, vise); derniereD = d;
  $('ln-cap-l').textContent = 'CAP À SUIVRE'; $('ln-coin-l').textContent = 'À PIED';
  $('ln-dist').textContent = fmtM(d);
  const arrive = d < Math.max(5, (acc || 5) * 0.8);
  $('ln-dir').textContent = (arrive ? 'Tu es rendu · ' : 'Vers : ') + ptCible.nom + (arrive ? '' : g ? ({ entree: ' · coupe dans le bois jusqu\'au chemin', chemin: ' · suis le chemin', sortie: ' · quitte le chemin, coupe vers la cible' })[g.etape] : ' · ' + dirLong(cibleBearing));
  const side = $('ln-side'); side.textContent = arrive ? 'ARRIVÉ' : 'CIBLE · ' + (ptCible.type || 'point').toUpperCase(); side.className = 'side ' + (arrive ? 'in' : '');
  $('ln-cap').textContent = fmtCap(cibleBearing);
  const min = Math.round(d / 1.1 / 60); // ~4 km/h en forêt
  $('ln-coin').textContent = min < 1 ? '< 1 min' : min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0');
  setCible(g ? [{ type: 'Feature', properties: { k: 'route' }, geometry: { type: 'LineString', coordinates: ptCible.route } }, { type: 'Feature', properties: { k: 'pied' }, geometry: { type: 'LineString', coordinates: [pos, vise] } }]
    : [{ type: 'Feature', properties: { k: 'pied' }, geometry: { type: 'LineString', coordinates: [pos, ll] } }]);
  majFleche();
}
function allerVersPoint(ll, nom, type) {
  fermerFiche(); fermerSheet();
  resetCible(); ptCible = { ll, nom, type, via: !!store.get('viaChemins') && cheminsDispo().length > 0 };
  $('ligne').hidden = false; startGps(); keepAwake(true);
  if (!enableCompass.on && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission !== 'function') enableCompass();
  $('ln-follow').textContent = 'CHANGER DE CIBLE'; $('ln-follow').classList.add('on'); $('ln-close').textContent = 'ARRÊTER';
  majLigne();
}
function menuAllerVers() {
  depart = store.get('depart');
  const pts = terre.points.filter(visible).map((p) => ({ p, d: pos ? dist(pos, p.coord) : 0 })).sort((a, b) => a.d - b.d);
  const items = pts.map(({ p, d }) => { const t = POINTS[p.type] || POINTS.autre;
    return '<div class="item" data-p="' + p.id + '"><span class="ic">' + t.i + '</span><div class="t"><b>' + esc(p.nom || t.nom) + '</b><span>' + esc(t.nom) + (pos ? ' · ' + fmtM(d) + ' ' + dirLong(bearing(pos, p.coord)) : '') + '</span></div></div>'; }).join('');
  const nbCh = cheminsDispo().length;
  sheet('<h2>ALLER VERS</h2>' +
    '<p class="muted small">Ou touche directement une ligne de lot, un point ou un chemin sur la carte.</p>' +
    (nbCh ? '<label class="chk"><input type="checkbox" id="av-via"' + (store.get('viaChemins') ? ' checked' : '') + '> Utiliser mes chemins et sentiers (' + nbCh + ') : coupe dans le bois jusqu\'au chemin, suis-le, puis quitte-le au besoin</label>' : '') +
    (rings.length ? '<div class="item" data-x="ligne"><span class="ic">' + ICO.lots + '</span><div class="t"><b>Ligne de ma terre</b><span>La plus proche · la flèche suit ensuite la ligne</span></div></div>' : '') +
    (itineraires().length ? '<h4>ITINÉRAIRES GUIDÉS</h4>' + itineraires().map((l) => '<div class="item" data-it="' + l.id + '"><span class="ic">' + ICO.ligne + '</span><div class="t"><b>' + esc(l.nom || 'Itinéraire') + '</b><span>' + fmtKm(lenM(l.coords)) + (l.arrivee ? ' · vers ' + esc(l.arrivee) : '') + '</span></div></div>').join('') + '<h4>AUTRES</h4>' : '') +
    (pos ? '<div class="item" data-x="depart"><span class="ic">' + ICO.point + '</span><div class="t"><b>Point de départ (ici, maintenant)</b><span>Garde ta position pour revenir ici plus tard</span></div></div>' : '') +
    (depart ? '<div class="item" data-x="retour"><span class="ic">' + ICO.point + '</span><div class="t"><b>Retour au point de départ</b><span>Gardé à ' + depart.h + (pos ? ' · ' + fmtM(dist(pos, depart.ll)) : '') + '</span></div></div>' : '') +
    '<h4>POINTS</h4>' + (items || '<p class="muted small">Aucun point. Utilise MARQUER pour ajouter tes caches, salines, caméras…</p>'));
  if ($('av-via')) $('av-via').onchange = () => store.set('viaChemins', $('av-via').checked);
  $('sheet').querySelectorAll('.item').forEach((it) => {
    it.onclick = () => {
      const d = it.dataset; fermerSheet();
      if (d.x === 'ligne') { menuLignes(); return; }
      if (d.it) { const l = terre.lignes.find((x) => x.id === d.it); if (l) { fermerLigne(); ficheItineraire(l); } return; }
      if (d.x === 'depart') { depart = { ll: pos.slice(), h: new Date().toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) }; store.set('depart', depart); toast('Point de départ gardé. ALLER VERS → Retour pour revenir.'); return; }
      if (d.x === 'retour') { allerVersPoint(depart.ll, 'Point de départ', 'départ'); return; }
      if (d.p) { const p = terre.points.find((x) => x.id === d.p); const t = POINTS[p.type] || POINTS.autre; allerVersPoint(p.coord, p.nom || t.nom, t.nom); }
    };
  });
}
let depart = null;
function menuLignes() {
  const secs = sectionsTerre();
  const P = pos ? toXY(pos) : null;
  secs.forEach((s) => { s.d = P ? prochSurRing(P, s.ri, s.segs).d : 0; });
  if (P) secs.sort((a, b) => a.d - b.d);
  const nom = (s) => s.lots.length > 1 ? 'Ligne entre ' + s.lots.map(nomLot).join(' et ') : 'Ligne ' + s.cote + ' · ' + nomLot(s.lots[0]);
  sheet('<h2>QUELLE LIGNE?</h2><p class="muted small">La ligne choisie s\'allume en orange sur la carte. La flèche te mène à la ligne, puis la suit.</p>' +
    (P ? '<div class="item" data-k="proche"><span class="ic">' + ICO.lots + '</span><div class="t"><b>La plus proche</b><span>Automatique</span></div></div>' : '') +
    secs.map((s, k) => '<div class="item" data-k="' + k + '"><span class="ic">' + ICO.ligne + '</span><div class="t"><b>' + esc(nom(s)) + '</b><span>' + fmtM(s.L) + ' de long' + (P ? ' · à ' + fmtM(s.d) : '') + '</span></div></div>').join(''));
  $('sheet').querySelectorAll('.item').forEach((it) => {
    const s = secs[+it.dataset.k];
    if (s) it.onpointerenter = it.ontouchstart = () => { const r = rings[s.ri]; setCible([{ type: 'Feature', properties: { k: 'seg' }, geometry: { type: 'LineString', coordinates: s.segs.map((i) => r.ll[i]).concat([r.ll[s.segs[s.segs.length - 1] + 1]]) } }]); };
    it.onclick = () => { fermerSheet(); resetCible(); if (s) toggleSuivi(s); else toggleSuivi(); };
  });
}
function majFleche() {
  // en mode suivi, près de la ligne : la flèche montre le sens de la ligne; sinon elle pointe vers la ligne
  const target = suivi && suivi.segB != null && derniereD != null && derniereD < Math.max(4, (acc || 5) * 0.6) ? suivi.segB : cibleBearing;
  if (target == null) return;
  const rot = heading == null ? target : target - heading;
  $('ln-arrow').style.transform = 'rotate(' + rot + 'deg)';
  $('ln-n').style.transform = 'translateX(-50%) rotate(' + (heading == null ? 0 : -heading) + 'deg)';
}
function toggleSuivi(sec) {
  if (suivi) { resetCible(); majLigne(); return; }
  if (!pos || !rings.length) { toast('Attends d\'avoir le GPS.'); return; }
  const P = toXY(pos), best = sec ? prochSurRing(P, sec.ri, sec.segs) : plusProche(P), r = rings[best.ri];
  let segB = bearing(toLL(r.xy[best.i]), toLL(r.xy[best.i + 1])), dir = 1;
  const h = heading != null ? heading : gpsSpeedCourse;
  if (h != null && Math.abs(((segB - h + 540) % 360) - 180) > 90) dir = -1;
  suivi = { ri: best.ri, dir, segs: sec ? sec.segs : null };
  $('ln-follow').textContent = 'INVERSER LE SENS'; $('ln-follow').classList.add('on'); $('ln-suivi').hidden = false;
  $('ln-follow').onclick = () => { if (suivi) { suivi.dir *= -1; majLigne(); toast('Sens inversé'); } };
  $('ln-close').textContent = 'ARRÊTER';
  majLigne();
}

/* ---------- Fiches ---------- */
function fermerFiche() { $('fiche').hidden = true; }
function fiche(html, actions) {
  const el = $('fiche'); el.innerHTML = html + '<div class="row" id="fiche-act"></div>'; el.hidden = false;
  // au-dessus de la barre d'outils (choix des lots, dessin) si elle est affichée
  const ob = $('outil'); el.style.bottom = ob.hidden ? '' : 'calc(var(--safe-b) + ' + (66 + ob.offsetHeight + 8) + 'px)';
  const row = el.querySelector('#fiche-act');
  (actions || []).concat([['FERMER', fermerFiche, 'ghost']]).forEach(([t, fn, cls]) => {
    const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = t; b.onclick = fn; row.appendChild(b);
  });
}
function distIci(ll) { return pos ? ' · à ' + fmtM(dist(pos, ll)) + ' (' + dirLong(bearing(pos, ll)) + ')' : ''; }
function menuAnalyseTerre(lot) {
  const n = new Set(rings.map((r) => r.lot)).size;
  if (n <= 1 || !lot) return analyserTerritoire(lot ? territoireDuLot(lot) : terreCommeTerritoire());
  sheet('<h2>ANALYSER LA CHASSE</h2><div class="item" data-x="terre"><span class="ic">' + ICO.lots + '</span><div class="t"><b>Toute ma terre</b><span>' + n + ' lots · ' + fmtHa(rings.reduce((s, r) => s + areaM2(r.ll), 0)) + '</span></div></div>' +
    '<div class="item" data-x="lot"><span class="ic">' + ICO.lots + '</span><div class="t"><b>Seulement le lot ' + esc(lot) + '</b></div></div>');
  $('sheet').querySelectorAll('.item').forEach((it) => { it.onclick = () => { fermerSheet(); analyserTerritoire(it.dataset.x === 'terre' ? terreCommeTerritoire() : territoireDuLot(lot)); }; });
}
function ficheTerre() { // la terre (tous les lots) vue comme un territoire de chasse
  const n = new Set(rings.map((r) => r.lot)).size, act = [[(aAnalyse() ? '' : '🔒 ') + 'ANALYSER LA CHASSE', () => analyserTerritoire(terreCommeTerritoire())]];
  const der = store.get('analyse.terre-' + terreId); if (der) act.push(['DERNIÈRE ANALYSE', () => afficherAnalyse(der), 'ghost']);
  fiche('<h3><span class="h-ic">' + ICO.lots + '</span>' + esc(terre.nom || 'Ma terre') + '</h3><p class="muted small">' + n + ' lot(s) · ' + fmtHa(rings.reduce((s, r) => s + areaM2(r.ll), 0)) + '</p><p class="small">Ta terre sert aussi de territoire de chasse : analyse, postes, caches et promenade. Pour y inscrire les espèces chassées ou la partager entre chasseurs, touche un lot → TERRITOIRE DE CHASSE.</p>', act);
}
function lotEnTerritoire(lot) { // un lot devient aussi un territoire de chasse (espèces, partage entre chasseurs)
  if (!exiger('base', 'Faire de ton lot un territoire de chasse')) return;
  const deja = terre.zones.find((z) => estTerr(z) && z.lot === lot); if (deja) return ficheTerr(deja);
  const r = rings.filter((x) => x.lot === lot).sort((a, b) => areaM2(b.ll) - areaM2(a.ll))[0]; if (!r) return;
  formTerr({ id: null, essence: 'territoire', coords: r.ll.slice(0, -1), nom: 'Lot ' + lot, lot });
}
function ficheLot(lot, ll) {
  const f = lotFeatures(true).filter((x) => x.properties.lot === lot);
  const a = f.reduce((s, x) => s + (x.geometry.type === 'Polygon' ? [x.geometry.coordinates] : x.geometry.coordinates).reduce((t, p) => t + areaM2(p[0]), 0), 0);
  const choisi = terre.lots.includes(lot), voisin = terre.voisins.includes(lot);
  const act = [];
  if (owner) act.push([choisi ? 'RETIRER DE NOTRE TERRE' : 'AJOUTER À NOTRE TERRE', () => { toggleLot(lot); ficheLot(lot, ll); }, choisi ? 'ghost' : '']);
  if (owner && !choisi) act.push([voisin ? 'RETIRER DES VOISINS' : 'MARQUER VOISIN', () => { const i = terre.voisins.indexOf(lot); if (i >= 0) terre.voisins.splice(i, 1); else terre.voisins.push(lot); toucherMeta(); saveTerre(); ficheLot(lot, ll); }, 'ghost']);
  if (choisi && rings.length) {
    act.push([(aAnalyse() ? '' : '🔒 ') + 'ANALYSER LA CHASSE', () => menuAnalyseTerre(lot)]);
    if (peutModifier()) act.push(['TERRITOIRE DE CHASSE', () => lotEnTerritoire(lot), 'ghost']);
  }
  const bail = (terre.baux || []).find((b) => b.lot === lot);
  fiche('<h3>' + (bail ? '<span class="h-ic">' + ICO.bail + '</span>' + esc(bail.desc || 'Bail') : 'Lot ' + esc(lot)) + '</h3><p class="muted">' + (choisi ? 'Fait partie de la terre' : voisin ? 'Terre voisine' : 'Lot voisin') + ' · ' + fmtHa(a) + '</p>' +
    (bail ? '<p class="small muted">' + (bail.trace ? 'Limites tracées par toi à partir du plan du bail.' : 'Contour publié par le gouvernement.') + ' Seul un arpenteur-géomètre fixe la limite.</p>'
      : '<p class="small muted">Superficie calculée sur le plan du cadastre (illustratif). Seul un arpenteur-géomètre fixe la limite.</p>'), act);
}
function fichePoint(p) {
  const t = POINTS[p.type] || POINTS.autre;
  const act = [['TROUVER', () => { naviguerVers(p.coord, p.nom || t.nom); }]];
  if (peutModifier()) act.push(['MODIFIER', () => formPoint(p)]);
  fiche('<h3><span class="h-ic">' + t.i + '</span>' + esc(p.nom || t.nom) + '</h3><p class="muted small">' + esc(t.nom) + (p.vis === 'moi' ? ' · visible pour moi seulement' : '') + distIci(p.coord) + '</p>' +
    (p.note ? '<p>' + esc(p.note) + '</p>' : '') + (p.type === 'repere' && p.coin ? '<p class="small muted">Associé au coin du cadastre à ' + fmtM(dist(p.coin, p.coord)) + (p.recaler ? ' · sert au recalage' : '') + '</p>' : ''), act);
}
function ficheZone(z, lot) {
  if (estTerr(z)) return ficheTerr(z);
  const e = ESSENCES[z.essence] || ESSENCES.autre;
  const act = [];
  if (peutModifier()) act.push(['MODIFIER', () => formZone(z)]);
  if (lot) act.push(['LOT ' + (lot.properties ? lot.properties.lot : lot.lot), () => ficheLot(lot.properties ? lot.properties.lot : lot.lot)]);
  fiche('<h3><span class="sw" style="display:inline-block;background:' + e.c + '"></span> ' + esc(z.nom || e.nom) + '</h3><p class="muted small">' + esc(e.nom) + ' · ' + fmtHa(areaM2(ferme(z.coords))) + '</p>' + (z.note ? '<p>' + esc(z.note) + '</p>' : ''), act);
}
const txtEsp = (l) => (l || []).map((k) => (ESPECES[k] || { nom: k }).nom).join(' · ');
function ficheTerr(z) {
  const act = [[(aAnalyse() ? '' : '🔒 ') + 'ANALYSER (ORIGNAL)', () => choisirModeChasse(z)], [(aAnalyse() ? '' : '🔒 ') + '+ OBSERVATION', () => noterObservation(), 'ghost']];
  if (store.get('analyse.' + z.id)) act.push(['DERNIÈRE ANALYSE', () => afficherAnalyse(store.get('analyse.' + z.id)), 'ghost']);
  if (peutModifier()) act.push(['MODIFIER', () => formTerr(z), 'ghost']);
  fiche('<h3><span class="h-ic">' + ICO.terr + '</span>' + esc(z.nom || 'Territoire de chasse') + '</h3><p class="muted small">Territoire de chasse · ' + fmtHa(areaM2(ferme(z.coords))) + (z.partage ? ' · <b style="color:#A8B67E">PARTAGÉ</b>' : ' · privé') + '</p>' + (z.especes && z.especes.length ? '<p class="small"><b>Espèces :</b> ' + esc(txtEsp(z.especes)) + '</p>' : '') + (z.note ? '<p>' + esc(z.note) + '</p>' : ''), act);
}
function ficheTerrPartage(p) {
  const c = p.contact || {};
  const lien = (v, pre) => v ? '<a href="' + pre + esc(v) + '" style="color:#E2D29B">' + esc(v) + '</a>' : '';
  fiche('<h3><span class="h-ic">' + ICO.terr + '</span>' + esc(p.nom || 'Territoire partagé') + '</h3><p class="muted small">Territoire partagé par un autre chasseur · ' + fmtHa(areaM2(ferme(p.geom))) + '</p>' + (p.especes && p.especes.length ? '<p class="small"><b>Espèces :</b> ' + esc(txtEsp(p.especes)) + '</p>' : '') +
    (p.note ? '<p>' + esc(p.note) + '</p>' : '') +
    '<p class="small">' + [c.nom ? '<b>' + esc(c.nom) + '</b>' : '', lien(c.tel, 'tel:'), lien(c.courriel, 'mailto:')].filter(Boolean).join('<br>') + '</p>', []);
}
function formTerr(z) {
  const neuf = !z.id, c = z.contact || {};
  sheet('<h2>' + (neuf ? 'TERRITOIRE DE CHASSE' : 'MODIFIER LE TERRITOIRE') + '</h2><p class="muted small">' + fmtHa(areaM2(ferme(z.coords))) + '</p>' +
    '<label class="f">NOM</label><input id="f-nom" value="' + esc(z.nom || '') + '" placeholder="ex. Territoire du lac à la Truite">' +
    '<label class="f">ESPÈCES CHASSÉES</label><div class="chips" id="f-esp">' + Object.entries(ESPECES).map(([k, e]) => '<button type="button" class="chip' + ((z.especes || []).includes(k) ? ' on' : '') + '" data-k="' + k + '">' + (e.i || '') + esc(e.nom) + '</button>').join('') + '</div>' +
    '<label class="f">NOTE</label><textarea id="f-note" placeholder="règles, saison, accès…">' + esc(z.note || '') + '</textarea>' +
    (neuf ? '' : '<button class="btn ghost wide" id="f-trace">✎ MODIFIER LE TRACÉ (déplacer les coins)</button>') +
    '<label class="chk"><input type="checkbox" id="f-part"' + (z.partage ? ' checked' : '') + '> Partager ce territoire avec les autres utilisateurs de MonTerritoire</label>' +
    '<div id="f-contact"' + (z.partage ? '' : ' hidden') + '><div class="note">Les autres utilisateurs verront le contour de ce territoire, son nom, ta note et les coordonnées ci-dessous. Laisse vide ce que tu ne veux pas montrer. Tu peux arrêter le partage en tout temps.</div>' +
    '<label class="f">NOM À AFFICHER</label><input id="f-cnom" value="' + esc(c.nom || (user && user.user_metadata && user.user_metadata.full_name) || '') + '">' +
    '<label class="f">TÉLÉPHONE</label><input id="f-ctel" type="tel" value="' + esc(c.tel || '') + '">' +
    '<label class="f">COURRIEL</label><input id="f-cmail" type="email" value="' + esc(c.courriel || (user && user.email) || '') + '"></div>' +
    '<div class="row"><button class="btn" id="f-ok">ENREGISTRER</button>' + (neuf ? '' : '<button class="btn danger" id="f-del">SUPPRIMER</button>') + '<button class="btn ghost" id="f-x">ANNULER</button></div>');
  $('f-part').onchange = () => { $('f-contact').hidden = !$('f-part').checked; };
  $('f-esp').querySelectorAll('.chip').forEach((b) => { b.onclick = () => b.classList.toggle('on'); });
  bind('f-x', fermerSheet);
  bind('f-trace', () => editerTrace(terre.zones.find((x) => x.id === z.id), 'zone', (o) => { if (o.partage) partagerTerr(o); ficheTerr(o); }));
  bind('f-del', () => { if (confirm('Supprimer ce territoire ?')) { supprimer('zones', z.id); partagerTerr({ id: z.id, partage: false }); saveTerre(); fermerSheet(); fermerFiche(); } });
  bind('f-ok', () => {
    const o = neuf ? Object.assign({ id: uid(), coords: z.coords, essence: 'territoire' }, z.lot ? { lot: z.lot } : {}) : terre.zones.find((x) => x.id === z.id);
    o.nom = $('f-nom').value.trim(); o.note = $('f-note').value.trim(); o.partage = $('f-part').checked;
    o.especes = [...$('f-esp').querySelectorAll('.chip.on')].map((b) => b.dataset.k);
    o.contact = o.partage ? { nom: $('f-cnom').value.trim(), tel: $('f-ctel').value.trim(), courriel: $('f-cmail').value.trim() } : null;
    o.maj = nowIso(); o.auteur = o.auteur || moi();
    if (neuf) terre.zones.push(o); saveTerre(); partagerTerr(o); fermerSheet(); ficheTerr(o);
  });
}
async function partagerTerr(z) {
  if (!navigator.onLine) { if (z.partage) toast('Hors ligne : le partage se fera au retour du réseau (modifie-le à nouveau).'); return; }
  try {
    if (z.partage) {
      const { error } = await sb.from('territoires_partages').upsert({ id: z.id, owner_id: user.id, terre_id: terreId, nom: z.nom || null, note: z.note || null, especes: z.especes || [], geom: z.coords, contact: z.contact || {}, updated_at: nowIso() });
      toast(error ? 'Partage impossible : ' + error.message : 'Territoire partagé avec les autres utilisateurs.');
    } else await sb.from('territoires_partages').delete().eq('id', z.id);
  } catch (e) {}
}
async function chargerPartages() {
  partages = store.get('partages', []);
  if (navigator.onLine) { try { const { data, error } = await sb.from('territoires_partages').select('id, nom, note, especes, geom, contact').neq('owner_id', user.id).limit(500); if (!error) { partages = data || []; store.set('partages', partages); } } catch (e) {} }
  if (map && map.getSource('terr')) map.getSource('terr').setData(dataTerr());
}
function ficheLigne(l) {
  if (l.type === 'route' && typeof ficheItineraire === 'function') return ficheItineraire(l);
  const t = LIGNES[l.type] || LIGNES.autre;
  const act = peutModifier() ? [['MODIFIER', () => formLigne(l)]] : [];
  fiche('<h3>' + esc(l.nom || t.nom) + '</h3><p class="muted small">' + esc(t.nom) + ' · ' + fmtM(lenM(l.coords)) + '</p>' + (l.note ? '<p>' + esc(l.note) + '</p>' : ''), act);
}
let navCible = null;
function naviguerVers(ll, nom) {
  if (typeof allerVersPoint === 'function') { allerVersPoint(ll, nom); return; }
  navCible = { ll, nom }; startGps();
  const maj = () => { if (!navCible || $('fiche').hidden) { navCible = null; return; }
    const el = $('nav-dist'); if (el && pos) el.textContent = fmtM(dist(pos, navCible.ll)) + ' · cap ' + fmtCap(bearing(pos, navCible.ll)); };
  fiche('<h3>Vers : ' + esc(nom) + '</h3><p id="nav-dist" class="big" style="font-size:30px">—</p><p class="muted small">Cap vrai (géographique). Pour une boussole à aiguille, ajoute la déclinaison magnétique de ta région (environ 13° à 20° ouest au Québec).</p>', []);
  maj(); clearInterval(naviguerVers.t); naviguerVers.t = setInterval(maj, 1000);
  map.easeTo({ center: ll, zoom: Math.max(map.getZoom(), 16) });
}

/* ---------- Feuilles (menus) ---------- */
function sheet(html) { $('sheet').innerHTML = html; $('sheet').hidden = false; $('sheet-bg').hidden = false; $('sheet').scrollTop = 0; }
function fermerSheet() { $('sheet').hidden = true; $('sheet-bg').hidden = true; }
function bind(id, fn) { const el = $(id); if (el) el.onclick = fn; }

function menuAjout() {
  if (!peutModifier()) { toast('Tu as accès à cette terre en lecture seulement.'); return; }
  sheet('<h2>AJOUTER</h2><div class="grid2">' +
    '<button class="choix" id="a-point"><i>' + ICO.point + '</i>Point</button>' +
    '<button class="choix" id="a-repere"><i>' + ICO.repere + '</i>Repère d\'arpentage</button>' +
    '<button class="choix" id="a-terr"><i>' + ICO.terr + '</i>Territoire de chasse</button>' +
    '<button class="choix" id="a-zone"><i>' + ICO.zone + '</i>Zone d\'essence</button>' +
    '<button class="choix" id="a-ligne"><i>' + ICO.ligne + '</i>Ligne (ruisseau, chemin…)</button>' +
    '<button class="choix" id="a-trace"><i>' + ICO.trace + '</i>Ligne en marchant</button>' +
    '<button class="choix" id="a-route"><i>' + ICO.ligne + '</i>Itinéraire guidé (enregistrer en roulant)</button>' +
    (owner ? '<button class="choix" id="a-lots"><i>' + ICO.lots + '</i>Choisir nos lots</button>' : '') +
    '</div><div class="note">Touche la carte pour placer les sommets, ou utilise « ICI (GPS) » pour ajouter ta position (moyenne si tu restes immobile).</div>');
  bind('a-point', () => menuTypePoint(null, (k) => { debutOutil('point'); outil.type = k; $('outil-txt').textContent = POINTS[k].nom + ' : touche la carte (ou ICI) pour le placer.'; }));
  bind('a-repere', () => debutOutil('repere'));
  bind('a-zone', () => debutOutil('zone'));
  bind('a-terr', () => debutOutil('terr'));
  bind('a-route', () => { fermerSheet(); debutEnregistrement(); });
  verrouiller('.choix', 'base', 'Ajouter des points, lignes, territoires et itinéraires');
  bind('a-ligne', () => debutOutil('ligne'));
  bind('a-trace', () => debutOutil('trace'));
  bind('a-lots', debutChoixLots);
}
function menuListe() {
  const lots = terre.voisins.map((l) => '<div class="item" data-lot="' + esc(l) + '"><span class="sw" style="background:#FF9A4D"></span><div class="t"><b>Lot ' + esc(l) + '</b><span>Terre voisine</span></div></div>').join('') + terre.lots.map((l) => '<div class="item" data-lot="' + esc(l) + '"><span class="sw" style="background:#FFE14D"></span><div class="t"><b>' + esc(nomLot(l)) + '</b></div></div>').join('');
  const terrs = terre.zones.filter(estTerr).map((z) => '<div class="item" data-z="' + z.id + '"><span class="ic">' + ICO.terr + '</span><div class="t"><b>' + esc(z.nom || 'Territoire de chasse') + '</b><span>' + fmtHa(areaM2(ferme(z.coords))) + (z.partage ? ' · partagé' : '') + '</span></div></div>').join('');
  const zones = terre.zones.filter((z) => !estTerr(z)).map((z) => { const e = ESSENCES[z.essence] || ESSENCES.autre;
    return '<div class="item" data-z="' + z.id + '"><span class="sw" style="background:' + e.c + '"></span><div class="t"><b>' + esc(z.nom || e.nom) + '</b><span>' + esc(e.nom) + ' · ' + fmtHa(areaM2(ferme(z.coords))) + '</span></div></div>'; }).join('');
  const pts = terre.points.filter(visible).map((p) => { const t = POINTS[p.type] || POINTS.autre;
    return '<div class="item" data-p="' + p.id + '"><span class="ic">' + t.i + '</span><div class="t"><b>' + esc(p.nom || t.nom) + '</b><span>' + esc(t.nom) + (pos ? ' · ' + fmtM(dist(pos, p.coord)) : '') + '</span></div></div>'; }).join('');
  const lg = terre.lignes.filter((l) => l.type !== 'route').map((l) => { const t = LIGNES[l.type] || LIGNES.autre;
    return '<div class="item" data-l="' + l.id + '"><span class="sw" style="background:' + t.c + '"></span><div class="t"><b>' + esc(l.nom || t.nom) + '</b><span>' + esc(t.nom) + ' · ' + fmtM(lenM(l.coords)) + '</span></div></div>'; }).join('');
  // superficie par essence
  const parEss = {}; terre.zones.filter((z) => !estTerr(z)).forEach((z) => { parEss[z.essence] = (parEss[z.essence] || 0) + areaM2(ferme(z.coords)); });
  const totLots = rings.length && terre.lots.length ? rings.reduce((s, r) => s + areaM2(r.ll), 0) : 0;
  const grp = (id, titre, n, html, ouvert) => '<details class="grp" data-g="' + id + '"' + ((store.get('grp.' + id) ?? ouvert) ? ' open' : '') + '><summary>' + titre + (n != null ? ' <span class="n">' + n + '</span>' : '') + '</summary>' + html + '</details>';
  const nT = terre.zones.filter(estTerr).length + (rings.length ? 1 : 0);
  sheet('<h2>ALLER À</h2>' +
    '<div class="item" data-x="gps"><span class="ic">' + ICO.repere + '</span><div class="t"><b>Ma position (GPS)</b><span>' + (follow ? 'Suivi actif · toucher pour arrêter' : 'La carte me suit') + '</span></div></div>' +
    (typeof ANA !== 'undefined' && ANA.actif ? '<div class="item" data-x="ana"><span class="ic">' + ICO.terr + '</span><div class="t"><b>Analyse en cours</b><span>' + esc(ANA.actif.nom) + '</span></div></div>' : '') +
    grp('terr', 'TERRE ET TERRITOIRES', nT, (rings.length ? '<div class="item" data-terre="1"><span class="ic">' + ICO.lots + '</span><div class="t"><b>' + esc(terre.nom || 'Ma terre') + '</b><span>Tes lots · ' + fmtHa(rings.reduce((s, r) => s + areaM2(r.ll), 0)) + ' · analyse de chasse possible</span></div></div>' : '') + (terrs || (rings.length ? '' : '<p class="muted small">Aucun.</p>')), true) +
    grp('lots', 'LOTS', terre.lots.length + terre.voisins.length, (totLots ? '<p class="muted small">Superficie des lots choisis : <b style="color:#FFE14D">' + fmtHa(totLots) + '</b></p>' : '') + (lots || '<p class="muted small">Aucun lot choisi' + (owner ? ' — MARQUER → Choisir nos lots.' : '.') + '</p>'), false) +
    grp('zones', 'ZONES ET ESSENCES', terre.zones.filter((z) => !estTerr(z)).length, (Object.keys(parEss).length ? '<p class="small">' + Object.entries(parEss).map(([k, a]) => '<span class="sw" style="display:inline-block;vertical-align:middle;background:' + (ESSENCES[k] || ESSENCES.autre).c + '"></span> ' + esc((ESSENCES[k] || ESSENCES.autre).nom) + ' : ' + fmtHa(a)).join('<br>') + '</p>' : '') + (zones || '<p class="muted small">Aucune zone.</p>'), false) +
    grp('pts', 'POINTS', terre.points.length, pts || '<p class="muted small">Aucun point.</p>', false) +
    grp('lg', 'LIGNES ET CHEMINS', terre.lignes.filter((l) => l.type !== 'route').length, lg || '<p class="muted small">Aucune ligne.</p>', false));
  $('sheet').querySelectorAll('details.grp').forEach((d) => { d.ontoggle = () => store.set('grp.' + d.dataset.g, d.open); });
  $('sheet').querySelectorAll('.item').forEach((it) => {
    it.onclick = () => {
      fermerSheet();
      const d = it.dataset;
      if (d.x === 'gps') { follow = !follow; $('b-aller').classList.toggle('on', follow); startGps(); if (follow && pos) map.easeTo({ center: pos, zoom: Math.max(map.getZoom(), 16.5) }); else if (follow) toast('Recherche du GPS…'); }
      if (d.x === 'ana') afficherAnalyse(ANA.actif);
      if (d.lot) { const r = rings.find((x) => x.lot === d.lot); if (r) zoomSur(r.ll); ficheLot(d.lot); }
      if (d.terre) { fitZone(); ficheTerre(); }
      if (d.z) { const z = terre.zones.find((x) => x.id === d.z); zoomSur(z.coords); ficheZone(z); }
      if (d.p) { const p = terre.points.find((x) => x.id === d.p); map.easeTo({ center: p.coord, zoom: 17 }); fichePoint(p); }
      if (d.l) { const l = terre.lignes.find((x) => x.id === d.l); zoomSur(l.coords); ficheLigne(l); }
    };
  });
}
function zoomSur(c) { const lons = c.map((p) => p[0]), lats = c.map((p) => p[1]); map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 60, maxZoom: 18, duration: 500 }); }

function menu() {
  const hl = store.get('horsLigne');
  const nbRep = terre.points.filter((p) => p.type === 'repere' && p.coin && p.recaler).length;
  const dec = dist([0, LAT0], [terre.decalage[0], LAT0 + terre.decalage[1]]);
  const syncTxt = !navigator.onLine ? 'Hors ligne : les changements partiront au retour du réseau.' : (store.get('dirty') ? 'Modifications à envoyer' : 'À jour' + (derniereSync ? ' · ' + new Date(derniereSync).toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) : ''));
  const roleTxt = { proprio: 'Propriétaire', editeur: 'Invité · peut ajouter et modifier', lecteur: 'Invité · lecture seulement' }[role] || '';
  sheet('<h2>MENU</h2>' +
    '<button class="btn avis-btn" id="m-avis">💡 DEMANDER UNE FONCTION / DONNER MON AVIS</button>' +
    '<h4>TERRE</h4><p class="small"><b>' + esc(terre.nom || (terreRow && terreRow.nom) || '') + '</b> · ' + roleTxt + '<br>' + syncTxt + '</p>' +
    '<div class="row"><button class="btn ghost" id="m-terres">MES TERRES</button>' + (owner ? '<button class="btn ghost" id="m-part">PARTAGER</button>' : '') + '<button class="btn ghost" id="m-sync">SYNCHRONISER</button></div>' +
    (owner ? '<div class="row"><button class="btn ghost" id="m-lots">CHOISIR LES LOTS</button><button class="btn ghost" id="m-nom">RENOMMER</button></div>' : '') +
    '<h4>HORS LIGNE <button class="lien" id="m-hl">ce qui fonctionne sans réseau</button></h4><p class="small">' + (hl ? 'Carte prête hors ligne · ' + esc(hl) : 'Pas encore téléchargée. Fais-le avec le Wi-Fi avant d\'aller en forêt.') + '</p>' +
    '<button class="btn" id="m-dl">TÉLÉCHARGER POUR HORS LIGNE</button><p class="small muted">Terre, territoires de chasse et itinéraires guidés.</p><div class="prog"><div id="m-bar"></div></div><p id="m-txt" class="small muted"></p>' +
    '<h4>CADASTRE</h4><p class="small">' + (cadastre ? (cadastre.features.length + ' lots chargés' + (cadastre.recu ? ' le ' + new Date(cadastre.recu).toLocaleDateString('fr-CA') : '')) : 'Non chargé') +
    (nbRep ? '<br>Recalé sur ' + nbRep + ' repère(s) : décalage de ' + fmtM(dec) : '') + '</p>' +
    (owner ? '<div class="row"><button class="btn ghost" id="m-cad">RECHARGER LE CADASTRE</button>' + (nbRep || dec > 0.05 ? '<button class="btn ghost" id="m-recal0">ANNULER LE RECALAGE</button>' : '') + '</div>' : '') +
    '<div class="note">' + AVIS + ' Le GPS d\'un téléphone en forêt est précis à quelques mètres (parfois plus). Pour mieux coller au terrain : ajoute les repères d\'arpentage trouvés (AJOUTER → Repère d\'arpentage) — l\'app recale les lignes dessus.</div>' +
    '<h4>MON COMPTE</h4><p class="small">' + esc(user.email || '') + '<br>' + texteAbonnement() + '</p>' +
    '<div class="row"><button class="btn ghost" id="m-abo">MON FORFAIT · ' + esc(nomForfait().toUpperCase()) + '</button><button class="btn ghost" id="m-mod">MODULES À VENIR</button></div>' +
    (owner ? '<div class="row"><button class="btn ghost" id="m-exp">EXPORTER LES DONNÉES</button><button class="btn ghost" id="m-imp">IMPORTER</button></div>' : '') +
    '<h4>LANGUE</h4><div class="row"><button class="btn' + (LANGUE === 'fr' ? '' : ' ghost') + '" id="m-fr">FRANÇAIS</button><button class="btn' + (LANGUE === 'en' ? '' : ' ghost') + '" id="m-en">ENGLISH</button></div>' +
    '<div class="row"><button class="btn danger" id="m-out">SE DÉCONNECTER</button></div>' +
    '<p class="small muted" style="margin-top:16px">MonTerritoire · modèle d\'essai · version ' + APP_VERSION + ' · Imagerie © Gouvernement du Québec · Cadastre © Gouvernement du Québec · Fond © OpenFreeMap / OpenStreetMap</p>');
  bind('m-dl', telecharger);
  bind('m-hl', ecranHorsLigne);
  bind('m-terres', menuTerres);
  bind('m-part', menuPartage);
  bind('m-lots', debutChoixLots);
  bind('m-nom', () => { const n = prompt('Nom de la terre :', terre.nom || ''); if (n && n.trim()) { terre.nom = n.trim(); toucherMeta(); saveTerre(); majTitre(); menu(); } });
  bind('m-sync', async () => { await synchro(false); menu(); });
  bind('m-cad', async () => { toast('Chargement du cadastre…'); if (await loadCadastre(true)) { buildRings(); renderData(); toast(cadastre.features.length + ' lots chargés'); menu(); } else toast('Échec : le service du gouvernement ne répond pas. Réessaie plus tard.', 4000); });
  bind('m-recal0', () => { if (confirm('Remettre les lignes à leur position du cadastre ?')) { terre.points.forEach((p) => { if (p.recaler) { p.recaler = false; p.maj = nowIso(); } }); saveTerre(); menu(); } });
  bind('m-exp', () => telechargerFichier('terre.json', JSON.stringify(terre, null, 1)));
  bind('m-imp', importer);
  bind('m-abo', () => ecranForfaits());
  bind('m-mod', () => sheet('<h2>MODULES À VENIR</h2><p class="small muted">Offerts en option, en plus de l\'abonnement de base.</p>' +
    ['🌳 Inventaire des essences et volumes de bois', '🦌 Plan de chasse : postes, observations, récoltes', '📷 Caméras de chasse : photos sur la carte', '🪓 Travaux forestiers : coupes, plantations, entretien de chemins', '👨‍👩‍👧 Partage famille et chasseurs invités avancé'].map((t) => '<div class="item"><div class="t"><b>' + t + '</b></div></div>').join('') +
    '<div class="row"><button class="btn ghost" id="ab-x">RETOUR</button></div>'));
  bind('m-out', deconnexion);
  bind('m-fr', () => { if (LANGUE !== 'fr') changerLangue('fr'); });
  bind('m-en', () => { if (LANGUE !== 'en') changerLangue('en'); });
  bind('m-avis', () => formAvis());
}
const TYPES_AVIS = { nouvelle: '✨ Demander une nouvelle fonction', modifier: '🔧 Modifier une fonction existante', probleme: '🐞 Signaler un problème', commentaire: '💬 Commentaire général' };
const FONCTIONS = ['Carte / satellite', 'Lignes de lots / cadastre', 'Trouver la ligne / boussole', 'Points (caches, salines, caméras…)', 'Zones d\'essences', 'Lignes (sentiers, ruisseaux…)', 'Hors ligne', 'Partage / invités', 'Mes terres', 'Connexion / compte', 'Abonnement', 'Autre'];
function formAvis(type = 'nouvelle') {
  sheet('<h2>TON AVIS</h2><p class="small muted">Tu testes MonTerritoire avant tout le monde : dis-nous ce qui manque ou ce qui devrait marcher autrement. On lit tout.</p>' +
    '<label class="f">QUOI ?</label><select id="v-type">' + Object.entries(TYPES_AVIS).map(([k, t]) => '<option value="' + k + '"' + (k === type ? ' selected' : '') + '>' + t + '</option>').join('') + '</select>' +
    '<div id="v-fwrap"><label class="f">QUELLE FONCTION ?</label><select id="v-fonc">' + FONCTIONS.map((f) => '<option>' + esc(f) + '</option>').join('') + '</select></div>' +
    '<label class="f" id="v-lbl">DÉCRIS TON IDÉE</label><textarea id="v-txt" rows="5" placeholder=""></textarea>' +
    '<div class="row"><button class="btn" id="v-ok">ENVOYER</button><button class="btn ghost" id="v-x">ANNULER</button></div><div id="v-mes"></div>');
  const maj = () => { const t = $('v-type').value;
    $('v-fwrap').hidden = t === 'nouvelle' || t === 'commentaire';
    $('v-lbl').textContent = { nouvelle: 'DÉCRIS LA FONCTION QUE TU VOUDRAIS', modifier: 'QU\'EST-CE QUI DEVRAIT CHANGER ?', probleme: 'QU\'EST-CE QUI S\'EST PASSÉ ?', commentaire: 'TON COMMENTAIRE' }[t];
    $('v-txt').placeholder = { nouvelle: 'ex. Pouvoir noter mes observations de chevreuils avec la date et l\'heure', modifier: 'ex. La flèche de la boussole devrait être plus grosse', probleme: 'ex. Quand je touche ENREGISTRER, rien ne se passe', commentaire: '' }[t]; };
  $('v-type').onchange = maj; maj();
  bind('v-x', menu);
  bind('v-ok', async () => {
    const texte = $('v-txt').value.trim(); if (texte.length < 5) { toast('Écris quelques mots.'); return; }
    if (!navigator.onLine) { toast('Pas de réseau : réessaie quand tu auras du signal.'); return; }
    const t = $('v-type').value;
    const { error } = await sb.from('avis').insert({ user_id: user.id, terre_id: terreId, type: t, fonction: $('v-fwrap').hidden ? null : $('v-fonc').value,
      texte, appareil: navigator.userAgent.slice(0, 200), version: APP_VERSION });
    if (error) { toast('Envoi impossible : ' + error.message, 4000); return; }
    sheet('<h2>MERCI ! 🙌</h2><p>Ton message est bien reçu. Il nous aide à bâtir MonTerritoire.</p><div class="row"><button class="btn" id="v-encore">EN ENVOYER UN AUTRE</button><button class="btn ghost" id="ab-x">FERMER</button></div>');
    bind('v-encore', () => formAvis());
  });
}
function telechargerFichier(nom, txt) {
  const blob = new Blob([txt], { type: 'application/json' });
  const f = typeof File === 'function' ? new File([blob], nom, { type: 'application/json' }) : null;
  if (f && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: nom }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nom; document.body.appendChild(a); a.click(); a.remove();
}
function importer() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,.geojson,.gpx,.kml,application/json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; const txt = await f.text();
    try {
      if (/\.gpx$|\.kml$/i.test(f.name)) return importerTrace(txt, f.name);
      const j = JSON.parse(txt);
      if (j.type === 'FeatureCollection' && j.features && j.features[0] && j.features[0].properties && ('NO_LOT' in j.features[0].properties || 'lot' in j.features[0].properties)) {
        normaliser(j);
        cadastre = j; store.set('cadastre', j); buildRings(); renderData(); toast('Cadastre importé : ' + j.features.length + ' lots'); return;
      }
      if (j.points && j.zones) {
        if (!confirm('Ajouter les points, zones et lignes de ce fichier à la terre ?')) return;
        const t = nowIso(), ok = (id) => /^[0-9a-f-]{36}$/.test(id || '');
        ['points', 'zones', 'lignes'].forEach((c) => (j[c] || []).forEach((o) => { if (!ok(o.id)) o.id = uid(); o.maj = t; o.auteur = moi(); if (!terre[c].some((x) => x.id === o.id)) terre[c].push(o); }));
        if (owner && j.lots && j.lots.length && !terre.lots.length) { terre.lots = j.lots; terre.voisins = j.voisins || []; toucherMeta(); }
        saveTerre(); toast('Données importées'); return;
      }
      toast('Fichier non reconnu.');
    } catch (e) { toast('Fichier illisible.'); }
  };
  inp.click();
}
function importerTrace(txt, nom) {
  const doc = new DOMParser().parseFromString(txt, 'application/xml');
  let c = [...doc.querySelectorAll('trkpt, rtept')].map((n) => [+n.getAttribute('lon'), +n.getAttribute('lat')]);
  if (!c.length) { const co = doc.querySelector('LineString coordinates, coordinates'); if (co) c = co.textContent.trim().split(/\s+/).map((s) => s.split(',').map(Number).slice(0, 2)); }
  if (c.length < 2) { toast('Aucune trace trouvée.'); return; }
  const l = { id: uid(), type: 'sentier', nom: nom.replace(/\.\w+$/, ''), note: '', coords: c, maj: nowIso(), auteur: moi() };
  terre.lignes.push(l); saveTerre(); fermerSheet(); zoomSur(c); formLigne(l);
}

/* ---------- Téléchargement hors ligne ---------- */
function lon2x(lon, z) { return Math.floor((lon + 180) / 360 * 2 ** z); }
function lat2y(lat, z) { return Math.floor((1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2 * 2 ** z); }
function tuiles(b, z0, z1) {
  const out = [];
  for (let z = z0; z <= z1; z++) for (let x = lon2x(b[0], z); x <= lon2x(b[2], z); x++) for (let y = lat2y(b[3], z); y <= lat2y(b[1], z); y++) out.push([z, x, y]);
  return out;
}
const tileUrl = (tpl, [z, x, y]) => tpl.replace('{z}', z).replace('{x}', x).replace('{y}', y);
async function fetchToCache(urls, cacheName, onProg) {
  const cache = await caches.open(cacheName);
  let i = 0, done = 0, fail = 0, bytes = 0;
  const w = async () => {
    while (i < urls.length) {
      const u = urls[i++];
      try { if (!(await cache.match(u))) { const r = await fetch(u, { mode: 'cors' }); if (r.ok || r.status === 204) { bytes += (await r.clone().blob()).size; await cache.put(u, r); } else fail++; } } catch (e) { fail++; }
      done++; onProg && onProg(done);
    }
  };
  await Promise.all(Array.from({ length: 6 }, w));
  return { fail, bytes };
}
function bboxBuf(c, m) { const lo = c.map((p) => p[0]), la = c.map((p) => p[1]), dy = m / 111320, dx = m / (111320 * Math.cos(la[0] * Math.PI / 180)); return [Math.min(...lo) - dx, Math.min(...la) - dy, Math.max(...lo) + dx, Math.max(...la) + dy]; }
async function telecharger() {
  if (!navigator.onLine) { toast('Pas de réseau : connecte-toi au Wi-Fi.'); return; }
  const btn = $('m-dl'), bar = $('m-bar'), txt = $('m-txt'); btn.disabled = true;
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    txt.textContent = 'Cadastre…';
    if (!cadastre) await loadCadastre(true);
    const tj = await (await fetch(TILEJSON, { cache: 'no-store' })).json(); const tpl = tj.tiles[0];
    const old = store.get('tileTemplate'); if (old && old !== tpl) await caches.delete(TILE_CACHE);
    // Chaque lot (ou groupe de lots voisins) a sa propre boîte : des lots éloignés les uns des autres
    // ne font plus télécharger tout le territoire entre eux (bogue : 212 000 tuiles pour 6 lots).
    const boites = (m) => { const l = rings.filter((r) => terre.lots.includes(r.lot)); return l.length ? l.map((r) => bboxBuf(r.ll, m)) : [zoneBbox(m)]; };
    const multi = (bs, z0, z1) => { const vu = new Set(), out = []; bs.forEach((b) => tuiles(b, z0, z1).forEach((t) => { const k = t.join('/'); if (!vu.has(k)) { vu.add(k); out.push(t); } })); return out; };
    const b2 = zoneBbox(3000), b3 = zoneBbox(15000);
    const vect = tuiles(b3, 8, 10).concat(multi(boites(3000), 11, 12), multi(boites(400), 13, 14)).map((t) => tileUrl(tpl, t));
    ['0-255', '256-511', '8192-8447'].forEach((r) => vect.push(GLYPHS.replace('{fontstack}', encodeURIComponent(FONT)).replace('{range}', r)));
    let zSat = 18; while (zSat > 15 && multi(boites(400), 15, zSat).length > 12000) zSat--; // très grandes terres : on arrête plus tôt
    const sat = multi(boites(1500), 12, 14).concat(multi(boites(400), 15, zSat)).map((t) => tileUrl(SAT_TILES, t))
      .concat(multi(boites(1500), 10, 14).map((t) => tileUrl(DEM_TILES, t)));
    // territoires de chasse et itinéraires guidés (corridor de 800 m de chaque côté)
    const autres = terre.zones.filter((z) => z.essence === 'territoire').map((z) => ({ b: bboxBuf(z.coords, 1500), sat: true }));
    terre.lignes.filter((l) => l.type === 'route').forEach((l) => { for (let k = 0; k < l.coords.length; k += 40) autres.push({ b: bboxBuf(l.coords.slice(k, k + 41), 800), sat: false }); });
    // chemins, sentiers, ruisseaux… et points tracés hors des lots : corridor de 300 m, avec satellite
    terre.lignes.filter((l) => l.type !== 'route').forEach((l) => { for (let k = 0; k < l.coords.length; k += 20) autres.push({ b: bboxBuf(l.coords.slice(k, k + 21), 300), sat: true }); });
    terre.points.forEach((p) => autres.push({ b: bboxBuf([p.coord], 300), sat: true }));
    const vus = new Set(vect.concat(sat));
    autres.forEach((a) => {
      tuiles(a.b, 11, 14).map((t) => tileUrl(tpl, t)).forEach((u) => { if (!vus.has(u)) { vus.add(u); vect.push(u); } });
      if (a.sat) tuiles(a.b, 12, 16).map((t) => tileUrl(SAT_TILES, t)).concat(tuiles(a.b, 10, 14).map((t) => tileUrl(DEM_TILES, t))).forEach((u) => { if (!vus.has(u)) { vus.add(u); sat.push(u); } });
    });
    const n = vect.length + sat.length; let off = 0;
    const prog = (d) => { bar.style.width = Math.round((off + d) / n * 100) + '%'; txt.textContent = (off + d) + ' / ' + n + ' tuiles'; };
    const a = await fetchToCache(vect, TILE_CACHE, prog); off = vect.length;
    const s = await fetchToCache(sat, SAT_CACHE, prog);
    store.set('tileTemplate', tpl);
    const fail = a.fail + s.fail, mo = ((a.bytes + s.bytes) / 1048576).toFixed(1).replace('.', ',');
    if (fail > n * 0.05) { txt.textContent = fail + ' tuiles manquantes — réessaie'; }
    else {
      store.set('horsLigne', new Date().toLocaleDateString('fr-CA', { day: 'numeric', month: 'short', year: 'numeric' }));
      txt.textContent = 'Prête hors ligne · ' + mo + ' Mo';
    }
    reloadStyle(); refreshStatus();
  } catch (e) { console.warn(e); txt.textContent = 'Échec — réessaie avec un meilleur réseau.'; }
  finally { btn.disabled = false; }
}

/* ---------- Compte, terres, partage ---------- */
const AVIS = 'Le plan cadastral <b>illustre</b> les limites des lots, il ne les détermine pas : seul un arpenteur-géomètre les fixe.';
function ecranConnexion(msg) {
  const el = $('login'); el.hidden = false;
  el.innerHTML = '<div class="lg-box"><img src="icons/logo.png?v=3" alt=""><h1>MonTerritoire</h1>' +
    '<p>La carte de ta terre à bois, même sans réseau : lignes de lots, boussole « trouver la ligne », caches, salines, sentiers et peuplements, partagés avec ta famille et tes chasseurs.</p>' +
    '<p class="lg-prix"><b>10 jours gratuits</b>, ensuite 20 $/an · <span>modèle d\'essai : aucun paiement réel</span></p>' +
    (msg ? '<p class="lg-err">' + esc(msg) + '</p>' : '') +
    '<button class="btn lg-google" id="lg-go"><span class="g">G</span> SE CONNECTER AVEC GOOGLE</button>' +
    '<p class="small muted">' + AVIS + '</p><p class="small muted">Un produit Connex · version ' + APP_VERSION + ' · <a href="confidentialite.html" style="color:inherit">Confidentialité</a> · <a href="conditions.html" style="color:inherit">Conditions</a></p></div>';
  bind('lg-go', async () => {
    if (!navigator.onLine) { toast('Il faut du réseau pour se connecter la première fois.'); return; }
    const redirectTo = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
    if (error) toast('Connexion impossible : ' + error.message, 4000);
  });
}
function compteGarde() {
  try { const t = JSON.parse(localStorage.getItem('sb-jrjjtoysguiffalahudq-auth-token') || 'null'); if (t && t.user && t.user.id) return t.user; } catch (e) {}
  return store.get('dernierUser');
}
async function deconnexion() {
  if (Object.keys(store.get('envoye', {})).length && store.get('dirty') && !confirm('Des changements ne sont pas encore envoyés. Te déconnecter quand même ?')) return;
  await sb.auth.signOut().catch(() => {});
  try { Object.keys(localStorage).filter((k) => k.startsWith('mt.')).forEach((k) => localStorage.removeItem(k)); } catch (e) {}
  location.reload();
}
async function chargerMesTerres() {
  if (navigator.onLine) {
    const [{ data: t, error }, { data: ab }] = await Promise.all([
      sb.from('terres').select('id, nom, owner_id, lots, contour, reglages, created_at').order('created_at'),
      sb.from('abonnements').select('*').eq('user_id', user.id).maybeSingle()]);
    if (!error) { mesTerres = t || []; store.set('mesTerres', mesTerres); }
    if (ab) { abonnement = ab; store.set('abonnement', ab); }
  }
  if (!mesTerres.length) mesTerres = store.get('mesTerres', []);
  if (!abonnement) abonnement = store.get('abonnement');
}
async function roleSur(t) {
  PORTEE = null;
  if (t.owner_id === user.id) return 'proprio';
  PORTEE = store.get('portee.' + t.id, null);
  if (!navigator.onLine) return store.get('role.' + t.id, 'lecteur');
  const { data, error } = await sb.from('membres').select('role, portee').eq('terre_id', t.id).eq('email', (user.email || '').toLowerCase()).maybeSingle();
  if (error) return store.get('role.' + t.id, 'lecteur');
  const r = data ? data.role : 'lecteur'; store.set('role.' + t.id, r);
  PORTEE = data && data.portee ? data.portee : null; store.set('portee.' + t.id, PORTEE); return r;
}
async function nouvelleTerre() {
  const nom = prompt('Nom de la terre (ex. Terre à bois du rang 4) :'); if (!nom || !nom.trim()) return;
  if (!navigator.onLine) { toast('Il faut du réseau pour créer une terre.'); return; }
  const { data, error } = await sb.from('terres').insert({ nom: nom.trim(), owner_id: user.id }).select().single();
  if (error) { toast('Création impossible : ' + error.message, 4000); return; }
  mesTerres.push(data); store.set('mesTerres', mesTerres);
  store.set('terreActive', data.id); location.reload();
}
function ouvrirTerre(id) { store.set('terreActive', id); location.reload(); }
function majTitre() {
  const t = $('t-sous'); if (t) t.textContent = (terre && terre.nom) || (terreRow && terreRow.nom) || '';
}
function menuTerres() {
  sheet('<h2>MES TERRES</h2>' + mesTerres.map((t) => '<div class="item" data-t="' + t.id + '"><span>' + (t.id === terreId ? '✔' : '🌲') + '</span><div class="t"><b>' + esc(t.nom) + '</b><span>' +
      (t.owner_id === user.id ? 'Propriétaire' : 'Partagée avec moi') + ' · ' + ((t.lots || []).length) + ' lot(s)</span></div></div>').join('') +
    '<div class="row"><button class="btn" id="mt-new">＋ NOUVELLE TERRE</button></div>');
  $('sheet').querySelectorAll('.item').forEach((it) => { it.onclick = () => { if (it.dataset.t !== terreId) ouvrirTerre(it.dataset.t); else fermerSheet(); }; });
  bind('mt-new', nouvelleTerre);
}
async function menuPartage() {
  if (!owner) return;
  if (!exiger('base', 'Partager ta terre avec tes amis')) return;
  if (!navigator.onLine) { toast('Il faut du réseau pour gérer le partage.'); return; }
  const { data: m } = await sb.from('membres').select('*').eq('terre_id', terreId).order('created_at');
  sheet('<h2>PARTAGER LA TERRE</h2><p class="small muted">Ajoute l\'adresse Gmail de la personne. Elle verra la terre en se connectant avec ce compte Google.</p>' +
    ((m || []).map((x) => '<div class="item"><span>👤</span><div class="t"><b>' + esc(x.email) + '</b><span>' + (x.role === 'editeur' ? 'Peut ajouter et modifier' : 'Lecture seulement') + ' · ' + esc(nomsPortee(x.portee)) + '</span></div><button class="btn ghost mini" data-sec="' + esc(x.email) + '">SECTEURS</button><button class="btn ghost mini" data-del="' + esc(x.email) + '">RETIRER</button></div>').join('') || '<p class="muted small">Personne pour l\'instant.</p>') +
    '<label class="f">COURRIEL GOOGLE</label><input id="p-mail" type="email" placeholder="prenom.nom@gmail.com" autocapitalize="off">' +
    '<label class="f">PERMISSION</label><select id="p-role"><option value="editeur">Peut ajouter et modifier (points, zones, lignes)</option><option value="lecteur">Lecture seulement</option></select>' +
    '<label class="f">QUOI PARTAGER ?</label>' + choixPortee(null) +
    '<div class="row"><button class="btn" id="p-add">INVITER</button><button class="btn ghost" id="p-x">FERMER</button></div>' +
    '<h4>OU PAR UN LIEN</h4><p class="small muted">Idéal pour tes amis qui n\'ont pas l\'app : ils l\'installent gratuitement. Le lien donne accès à ce que tu as coché dans « QUOI PARTAGER ? » plus haut.</p>' +
    '<div class="row"><button class="btn" id="p-lien">LIEN · LECTURE ET GUIDAGE</button><button class="btn ghost" id="p-lien2">LIEN · PEUT MODIFIER</button></div>');
  brancherPortee();
  const okPortee = () => { const p = lirePortee(); if (p && !p.length) { toast('Coche au moins un secteur (ou Toute la terre).'); return false; } return true; };
  bind('p-lien', () => { if (okPortee()) lienInvitation('lecteur', lirePortee()); });
  bind('p-lien2', () => { if (okPortee()) lienInvitation('editeur', lirePortee()); });
  bind('p-x', fermerSheet);
  bind('p-add', async () => {
    const email = $('p-mail').value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast('Courriel invalide.'); return; }
    if (!okPortee()) return;
    const { error } = await sb.from('membres').upsert({ terre_id: terreId, email, role: $('p-role').value, portee: lirePortee() });
    if (error) { toast('Erreur : ' + error.message, 4000); return; }
    toast(email + ' a accès à la terre.'); menuPartage();
  });
  $('sheet').querySelectorAll('[data-sec]').forEach((b) => { b.onclick = () => {
    const x = (m || []).find((y) => y.email === b.dataset.sec);
    sheet('<h2>SECTEURS PARTAGÉS</h2><p class="small"><b>' + esc(x.email) + '</b></p><p class="small muted">Coche ce que cette personne peut voir. Les caches, chemins et points dans un secteur suivent automatiquement.</p>' + choixPortee(x.portee) +
      '<div class="row"><button class="btn" id="ps-ok">ENREGISTRER</button><button class="btn ghost" id="ps-x">ANNULER</button></div>');
    brancherPortee(); bind('ps-x', menuPartage);
    bind('ps-ok', async () => { const p = lirePortee(); if (p && !p.length) { toast('Coche au moins un secteur (ou Toute la terre).'); return; }
      await synchro(); const { error } = await sb.from('membres').update({ portee: p }).eq('terre_id', terreId).eq('email', x.email);
      if (error) { toast('Erreur : ' + error.message, 4000); return; } toast('Secteurs mis à jour.'); menuPartage(); });
  }; });
  $('sheet').querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => {
    if (!confirm('Retirer l\'accès de ' + b.dataset.del + ' ?')) return;
    await sb.from('membres').delete().eq('terre_id', terreId).eq('email', b.dataset.del); menuPartage(); }; });
}
function texteAbonnement() {
  if (typeof nomForfait === 'function') return 'Forfait : <b>' + esc(nomForfait()) + '</b>' + (aBase() ? '' : ' · Base ' + PRIX.base + ' $/an, Analyse de chasse +' + PRIX.analyse + ' $/an');
  if (!abonnement) return 'Essai gratuit de 10 jours, ensuite 20 $/an.';
  const fin = new Date(abonnement.fin_essai), j = Math.ceil((fin - Date.now()) / 86400000);
  const d = fin.toLocaleDateString('fr-CA', { day: 'numeric', month: 'long', year: 'numeric' });
  if (abonnement.statut === 'actif') return 'Abonnement actif · 20 $/an' + (abonnement.mode_test ? ' (mode test)' : '');
  return j > 0 ? 'Essai gratuit : encore <b>' + j + ' jours</b> (jusqu\'au ' + d + '). Ensuite 20 $/an.' : 'Essai terminé le ' + d + '.';
}

/* ---------- Choix des lots ---------- */
function debutChoixLots() {
  if (!exiger('base', 'Choisir les lots de ta terre')) return;
  fermerSheet(); fermerFiche();
  if (!owner) { toast('Seul le propriétaire de la terre choisit les lots.'); return; }
  pickLots = true; lotsOn = true; renderData(); setLayerVis(['lots-fill', 'lots-halo', 'lots-ligne', 'lots-num'], true); setLayerVis(['coins', 'coins-c'], false);
  if (map.getLayer('lots-fill')) map.setPaintProperty('lots-fill', 'fill-opacity', ['case', ['==', ['get', 'choisi'], true], 0.3, 0.05]);
  outilUI(cadastre ? 'Touche les lots de ta terre (jaune = choisi). Pas là ? Déplace la carte puis CHARGER ICI.'
    : 'Trouve ta terre : 🔎 CHERCHER (adresse, lac, municipalité ou n° de lot) ou zoome sur la carte, puis CHARGER ICI.', {});
  $('o-walk').textContent = '⬇ CHARGER ICI'; $('o-walk').onclick = chargerIci;
  $('o-undo').textContent = '🔎 CHERCHER'; $('o-undo').onclick = () => rechercher();
  $('o-ok').onclick = finChoixLots; $('o-cancel').onclick = finChoixLots;
  if (terre.lots.length || zone) fitZone();
}
function fusionCadastre(j) {
  if (!cadastre) { cadastre = j; }
  else { const vus = new Set(cadastre.features.map((f) => f.properties.lot)); j.features.forEach((f) => { if (!vus.has(f.properties.lot)) cadastre.features.push(f); }); cadastre.recu = j.recu; }
  store.set('cadastre', cadastre);
}
/* Baux sur les terres du domaine de l'État (MRNF, licence CC-BY 4.0) : affichés en image (WMS),
   identifiés au toucher (GetFeatureInfo). Le service ne donne pas les coordonnées : on trace les limites. */
const BAUX_WMS = 'https://servicescarto.mern.gouv.qc.ca/pes/services/Territoire/Droits_fonciers_WMS/MapServer/WMSServer';
async function identifierBail(pt, ll) {
  if (!navigator.onLine || !lotsOn || map.getZoom() < 12) return;
  const r = 14, a = map.unproject([pt.x - r, pt.y + r]), b = map.unproject([pt.x + r, pt.y - r]);
  const p = new URLSearchParams({ service: 'WMS', version: '1.3.0', request: 'GetFeatureInfo', layers: '0,1', query_layers: '0,1', styles: '', crs: 'EPSG:4326',
    bbox: [a.lat, a.lng, b.lat, b.lng].join(','), width: String(2 * r + 1), height: String(2 * r + 1), i: String(r), j: String(r), info_format: 'application/geo+json', feature_count: '5' });
  try {
    const j = await (await fetch(BAUX_WMS + '?' + p.toString())).json();
    const f = (j.features || [])[0]; if (!f) return;
    ficheBail(f.properties || {}, ll);
  } catch (e) {}
}
function ficheBail(p, ll) {
  const surf = /poly/i.test(p.Shape || ''), id = 'BAIL-' + (surf ? 'S' : 'P') + (p.Identifiant || Date.now());
  const d = p.Date_prise_effet ? new Date(p.Date_prise_effet + 'T12:00').toLocaleDateString('fr-CA', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  const deja = (terre.lots || []).includes(id);
  const act = [];
  if (owner && !deja) act.push(['TRACER LES LIMITES DE MON BAIL', () => { if (pickLots) finChoixLots(); outil = null; debutOutil('bail'); outil.bailId = id; outil.desc = p.Description_droit;
    if (map.getZoom() < 16.5) map.easeTo({ center: ll, zoom: 17 }); }]);
  fiche('<h3><span class="h-ic">' + ICO.bail + '</span>Bail — ' + esc(String(p.Description_droit || 'droit foncier').replace(/^Fins d[e']\s?/i, '')) + '</h3><p class="muted small">Terres du domaine de l\'État' + (p.Nom_organisme_actuel ? ' · géré par ' + esc(p.Nom_organisme_actuel) : '') + (d ? ' · depuis le ' + d : '') + '</p>' +
    (deja ? '<p class="small">Ce bail fait déjà partie de ta terre.</p>' : surf
      ? '<p class="small">Si c\'est ton bail, touche <b>TRACER LES LIMITES</b> puis touche ses coins en suivant le contour affiché sur la carte.</p>'
      : '<p class="small">Le gouvernement publie seulement le <b>point au centre</b> de ce bail. Si c\'est ton bail, trace son contour en touchant ses coins (aide-toi du plan joint à ton bail).</p>') +
    '<p class="small muted">Source : MRNF, droits fonciers (baux), CC-BY 4.0. Seul un arpenteur-géomètre fixe les limites.</p>', act);
}
function ajoutBail(lot, geom, desc, trace) {
  terre.baux = (terre.baux || []).filter((x) => x.lot !== lot).concat([{ lot, geom, desc: desc || 'Bail de villégiature', trace: !!trace }]);
  if (!terre.lots.includes(lot)) terre.lots.push(lot);
  toucherMeta(); buildRings();
  const c = geom.type === 'Polygon' ? geom.coordinates[0] : geom.coordinates[0][0]; LAT0 = c[0][1];
  if (!pickLots) { zone = null; zone = bboxPoly(zoneBbox(300)); }
  saveTerre(); fermerFiche(); toast('Bail ajouté à ta terre.'); if (!pickLots) fitZone();
}
async function chargerIci() {
  if (!navigator.onLine) { toast('Il faut du réseau pour charger les lots.'); return; }
  if (map.getZoom() < 13.5) { toast('Zoome davantage sur ta terre (secteur de 2-3 km au plus), puis réessaie.', 3500); return; }
  toast('Chargement des lots du cadastre…', 8000);
  const avant = cadastre; cadastre = null;
  const ok = await loadCadastre(true, vueBbox());
  const recu = cadastre; cadastre = avant;
  if (!ok || !recu) { toast('Le service du cadastre ne répond pas. Réessaie dans un moment.', 4000); return; }
  fusionCadastre(recu); buildRings(); renderData();
  if (recu.features.length) toast(recu.features.length + ' lots chargés : touche ceux de ta terre. Les baux sur terres publiques sont en bleu 🏕️.', 4500);
  else toast('Aucun lot ici : territoire public. Touche ton bail (point ou contour bleu) pour tracer ses limites.', 6000);
  $('outil-txt').textContent = 'Touche les lots de ta terre (jaune = choisi). ' + (terre.lots.length ? terre.lots.length + ' choisi(s).' : '');
}
/* Recherche : adresse, lac, rang, municipalité (OpenStreetMap / Nominatim) ou numéro de lot (cadastre) */
const GEOCODE = 'https://nominatim.openstreetmap.org/search';
const TYPES_LIEU = { water: 'Lac / plan d\'eau', lake: 'Lac', reservoir: 'Réservoir', river: 'Rivière', stream: 'Ruisseau', village: 'Village', town: 'Ville', city: 'Ville', hamlet: 'Hameau',
  municipality: 'Municipalité', house: 'Adresse', residential: 'Rue', road: 'Chemin / rang', track: 'Chemin forestier', unclassified: 'Chemin / rang', tertiary: 'Route', secondary: 'Route', primary: 'Route',
  peak: 'Montagne', locality: 'Lieu-dit', island: 'Île', administrative: 'Municipalité / région' };
function rechercher(q0 = '') {
  if (besoinReseau('La recherche')) return;
  sheet('<h2>CHERCHER</h2><p class="small muted">Une adresse, un lac, un rang, une municipalité… ou un numéro de lot.</p>' +
    '<form id="r-form" class="r-form"><input id="r-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="ex. Lac Bouchard, Saint-Michel-des-Saints" value="' + esc(q0) + '"><button class="btn" id="r-go" type="submit">🔎</button></form>' +
    '<div id="r-res"></div>');
  const inp = $('r-q'); setTimeout(() => inp.focus(), 50);
  $('r-form').onsubmit = (e) => { e.preventDefault(); lancerRecherche(inp.value.trim()); };
  if (q0) lancerRecherche(q0);
}
async function lancerRecherche(q) {
  const res = $('r-res'); if (!q) return;
  if (!navigator.onLine) { res.innerHTML = '<p class="muted small">Il faut du réseau pour chercher.</p>'; return; }
  const chiffres = q.replace(/[\s-]/g, '');
  if (/^\d{5,9}$/.test(chiffres)) { fermerSheet(); chercherLot(chiffres); return; }
  res.innerHTML = '<p class="muted small">Recherche…</p>';
  try {
    const p = new URLSearchParams({ q, format: 'jsonv2', countrycodes: 'ca', viewbox: QC_BOUNDS[0] + ',' + QC_BOUNDS[3] + ',' + QC_BOUNDS[2] + ',' + QC_BOUNDS[1], bounded: '1', limit: '8', 'accept-language': 'fr', addressdetails: '0' });
    let j = await (await fetch(GEOCODE + '?' + p.toString())).json();
    if (!j.length && q.includes(',')) { p.set('q', q.split(',')[0].trim()); j = await (await fetch(GEOCODE + '?' + p.toString())).json(); }
    if (!j.length) { res.innerHTML = '<p class="muted small">Rien trouvé. Essaie avec le nom de la municipalité (ex. « Lac Bouchard, Saint-Zénon »).</p>'; return; }
    res.innerHTML = j.map((r, i) => { const parts = r.display_name.split(', ');
      return '<div class="item" data-i="' + i + '"><span>' + (/water|lake|river|stream|reservoir/.test(r.type) ? '💧' : r.category === 'highway' ? '🛣️' : r.category === 'place' || r.type === 'administrative' ? '📍' : '🏠') + '</span><div class="t"><b>' + esc(parts.slice(0, 2).join(', ')) + '</b><span>' +
        esc((TYPES_LIEU[r.type] ? TYPES_LIEU[r.type] + ' · ' : '') + parts.slice(2, 5).join(', ')) + '</span></div></div>'; }).join('') +
      '<p class="small muted">Recherche © OpenStreetMap</p>';
    res.querySelectorAll('.item').forEach((it) => { it.onclick = () => allerA(j[+it.dataset.i]); });
  } catch (e) { res.innerHTML = '<p class="muted small">La recherche ne répond pas pour l\'instant. Réessaie dans un moment.</p>'; }
}
function allerA(r) {
  fermerSheet();
  const b = r.boundingbox.map(Number); // [sud, nord, ouest, est]
  map.fitBounds([[b[2], b[0]], [b[3], b[1]]], { padding: 40, maxZoom: 16, duration: 800 });
  map.once('moveend', () => {
    if (!pickLots) return;
    if (map.getZoom() >= 13.5) setTimeout(chargerIci, 300);
    else toast('Zoome sur ta terre, puis touche CHARGER ICI.', 3500);
  });
}
async function chercherLot(n) {
  if (!n) { rechercher(); return; }
  const brut = n.replace(/\D/g, ''); if (brut.length < 5) { toast('Numéro de lot invalide.'); return; }
  const avecEsp = brut.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const q = new URLSearchParams({ where: "NO_LOT IN ('" + brut + "','" + avecEsp + "')", outFields: 'NO_LOT', returnGeometry: 'true', outSR: '4326', f: 'geojson' });
  try {
    toast('Recherche du lot…', 6000);
    const j = await (await fetch(CADASTRE_URL + '?' + q.toString(), { mode: 'cors' })).json();
    if (!j.features || !j.features.length) { toast('Lot ' + avecEsp + ' introuvable.'); return; }
    const c = j.features[0].geometry.type === 'Polygon' ? j.features[0].geometry.coordinates[0] : j.features[0].geometry.coordinates[0][0];
    LAT0 = c[0][1];
    zoomSur(c);
    map.once('moveend', () => setTimeout(chargerIci, 300));
  } catch (e) { toast('Le service du cadastre ne répond pas.'); }
}
function toggleLot(lot) {
  const i = terre.lots.indexOf(lot);
  toucherMeta();
  if (i >= 0) terre.lots.splice(i, 1); else { terre.lots.push(lot); terre.voisins = terre.voisins.filter((v) => v !== lot); }
  saveTerre(!pickLots);
  if (pickLots) $('outil-txt').textContent = terre.lots.length + ' lot(s) choisi(s) : ' + terre.lots.join(', ');
}
function finChoixLots() {
  pickLots = false; $('outil').hidden = true; setLayerVis(['coins', 'coins-c'], lotsOn);
  if (map.getLayer('lots-fill')) map.setPaintProperty('lots-fill', 'fill-opacity', ['case', ['==', ['get', 'choisi'], true], 0.10, 0.0]);
  buildRings();
  if (terre.lots.length && rings.length) {
    const c = rings.flatMap((r) => r.ll); LAT0 = c.reduce((s2, p) => s2 + p[1], 0) / c.length;
    zone = null; zone = bboxPoly(zoneBbox(300)); toucherMeta();
  }
  saveTerre(); toast(terre.lots.length + ' lot(s) dans la terre'); if (terre.lots.length) fitZone();
}

/* ---------- Modifier le tracé d'une zone, d'un territoire ou d'une ligne ----------
   Coins/points déplaçables au doigt, « + » au milieu de chaque côté pour ajouter un point,
   toucher un point puis ✕ POINT pour l'enlever. */
let EDIT = null;
function editerTrace(o, kind, apres) {
  if (!o) return;
  fermerSheet(); fermerFiche();
  EDIT = { o, kind, apres, c: o.coords.map((p) => p.slice()), hist: [], sel: null, mk: [] };
  if (o.coords.length > 400) { // très longs tracés (GPS) : on garde la forme avec moins de points
    const pas = Math.ceil(o.coords.length / 300); EDIT.c = o.coords.filter((p, i) => i % pas === 0 || i === o.coords.length - 1).map((p) => p.slice());
    toast('Tracé simplifié à ' + EDIT.c.length + ' points pour le modifier.', 3500);
  }
  outilUI(kind === 'zone' ? 'Glisse les coins · « + » ajoute un coin · touche un coin puis ✕ POINT pour l\'enlever' : 'Glisse les points · « + » ajoute un point · touche un point puis ✕ POINT pour l\'enlever', { walk: true });
  $('o-undo').onclick = () => { if (EDIT.hist.length) { EDIT.c = EDIT.hist.pop(); EDIT.sel = null; majEdit(true); } };
  $('o-walk').textContent = '✕ POINT';
  $('o-walk').onclick = () => {
    const min = EDIT.kind === 'zone' ? 3 : 2;
    if (EDIT.sel == null) { toast('Touche d\'abord le point à enlever.'); return; }
    if (EDIT.c.length <= min) { toast('Il faut garder au moins ' + min + ' points.'); return; }
    EDIT.hist.push(EDIT.c.map((p) => p.slice())); EDIT.c.splice(EDIT.sel, 1); EDIT.sel = null; majEdit(true);
  };
  $('o-ok').textContent = 'ENREGISTRER';
  $('o-ok').onclick = () => {
    const e = EDIT; finEdit();
    const coll = e.kind === 'zone' ? 'zones' : 'lignes'; e.o = terre[coll].find((x) => x.id === e.o.id) || e.o;
    e.o.coords = e.c; e.o.maj = nowIso(); saveTerre();
    if (typeof ANA !== 'undefined' && ANA.cache) delete ANA.cache[e.o.id];
    toast('Tracé enregistré'); if (e.apres) e.apres(e.o);
  };
  $('o-cancel').onclick = () => { const e = EDIT; finEdit(); if (e.apres) e.apres(e.o); };
  { const lo = EDIT.c.map((p) => p[0]), la = EDIT.c.map((p) => p[1]); map.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: { top: 90, left: 40, right: 90, bottom: 200 }, maxZoom: 18, duration: 0 }); }
  majEdit(true);
}
function finEdit() {
  if (!EDIT) return; EDIT.mk.forEach((m) => m.remove()); EDIT = null;
  $('outil').hidden = true; $('o-ok').textContent = 'TERMINER';
  if (map.getSource('dessin')) map.getSource('dessin').setData(fc([]));
}
function geomEdit() {
  const c = EDIT.c;
  return fc([EDIT.kind === 'zone' ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ferme(c)] } } : { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } }]);
}
function majEdit(refaire) {
  if (!EDIT) return;
  map.getSource('dessin').setData(geomEdit());
  $('outil-txt').textContent = EDIT.kind === 'zone' ? EDIT.c.length + ' coins · ' + fmtHa(areaM2(ferme(EDIT.c))) : EDIT.c.length + ' points · ' + fmtM(lenM(EDIT.c));
  if (!refaire) { EDIT.mk.forEach((m) => m.getElement().classList.toggle('sel', m._i === EDIT.sel)); return; }
  EDIT.mk.forEach((m) => m.remove()); EDIT.mk = [];
  const c = EDIT.c, n = c.length, ferme_ = EDIT.kind === 'zone';
  c.forEach((p, i) => {
    const el = document.createElement('div'); el.className = 'vx' + (i === EDIT.sel ? ' sel' : '');
    const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(p).addTo(map); m._i = i;
    m.on('dragstart', () => { EDIT.hist.push(EDIT.c.map((q) => q.slice())); EDIT.sel = i; });
    m.on('drag', () => { const l = m.getLngLat(); EDIT.c[i] = [l.lng, l.lat]; map.getSource('dessin').setData(geomEdit()); });
    m.on('dragend', () => majEdit(true));
    el.addEventListener('click', (ev) => { ev.stopPropagation(); EDIT.sel = EDIT.sel === i ? null : i; majEdit(); });
    EDIT.mk.push(m);
  });
  for (let i = 0; i < (ferme_ ? n : n - 1); i++) {
    const a = c[i], b = c[(i + 1) % n], el = document.createElement('div'); el.className = 'vm'; el.textContent = '+';
    const m = new maplibregl.Marker({ element: el }).setLngLat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]).addTo(map);
    el.addEventListener('click', (ev) => { ev.stopPropagation(); EDIT.hist.push(EDIT.c.map((q) => q.slice())); EDIT.c.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); EDIT.sel = i + 1; majEdit(true); });
    EDIT.mk.push(m);
  }
}

/* ---------- Dessin (points, zones, lignes, repères) ---------- */
const NOMS_OUTIL = { point: 'Touche la carte (ou ICI) pour placer le point.', repere: 'Place-toi sur le repère, reste immobile 20 s, puis touche ICI (GPS).',
  zone: 'Touche la carte pour les coins de la zone (3 minimum).', terr: 'Touche la carte pour les coins de ton territoire de chasse (3 minimum), ou marche et touche ICI à chaque coin.', bail: 'Touche les coins de ton terrain de bail, dans l\'ordre (3 minimum). Aide-toi du plan de ton bail.', ligne: 'Touche la carte pour tracer la ligne.', trace: 'Marche : ta position s\'ajoute toute seule. TERMINER à la fin.' };
function outilUI(txt, o = {}) {
  fermerSheet(); fermerFiche();
  $('outil').hidden = false; $('outil-txt').textContent = txt;
  $('o-undo').textContent = '↶ RETOUR'; $('o-walk').textContent = '⦿ ICI (GPS)';
  $('o-undo').hidden = o.undo === false; $('o-walk').hidden = o.walk === false;
}
function debutOutil(kind) {
  outil = { kind, coords: [] };
  outilUI(NOMS_OUTIL[kind], { undo: kind !== 'point' && kind !== 'repere' });
  if (kind === 'repere' || kind === 'trace') { startGps(); keepAwake(true); }
  $('o-undo').onclick = () => { outil.coords.pop(); majDessin(); };
  $('o-walk').onclick = () => { if (!pos) { toast('Pas encore de GPS…'); startGps(); return; } ajoutSommet(pos.slice()); };
  $('o-ok').onclick = finOutil;
  $('o-cancel').onclick = annulerOutil;
  if (kind === 'trace') {
    outil.timer = setInterval(() => { if (pos && (!outil.coords.length || dist(outil.coords[outil.coords.length - 1], pos) > 4)) { outil.coords.push(pos.slice()); majDessin(); } }, 2000);
  }
  majDessin();
}
function ajoutSommet(ll) {
  if (!outil) return;
  if (outil.kind === 'point' || outil.kind === 'repere') { outil.coords = [ll]; majDessin(); finOutil(); return; }
  outil.coords.push(ll); majDessin();
}
function majDessin() {
  if (!map.getSource('dessin')) return;
  const c = outil ? outil.coords : [], f = c.map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: p } }));
  if (c.length >= 2) f.push((outil.kind === 'zone' || outil.kind === 'bail' || outil.kind === 'terr') && c.length >= 3 ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ferme(c)] } }
    : { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } });
  map.getSource('dessin').setData(fc(f));
  if (outil && (outil.kind === 'zone' || outil.kind === 'bail' || outil.kind === 'terr') && c.length >= 3) $('outil-txt').textContent = c.length + ' coins · ' + fmtHa(areaM2(ferme(c)));
  else if (outil && (outil.kind === 'ligne' || outil.kind === 'trace') && c.length >= 2) $('outil-txt').textContent = c.length + ' points · ' + fmtM(lenM(c));
}
function annulerOutil() { if (outil && outil.timer) clearInterval(outil.timer); outil = null; $('outil').hidden = true; majDessin(); keepAwake(false); }
function finOutil() {
  const o = outil; if (!o) return;
  if (o.timer) clearInterval(o.timer);
  const c = o.coords;
  if (((o.kind === 'zone' || o.kind === 'bail' || o.kind === 'terr') && c.length < 3) || ((o.kind === 'ligne' || o.kind === 'trace') && c.length < 2) || !c.length) { toast('Pas assez de points.'); return; }
  outil = null; $('outil').hidden = true; majDessin(); keepAwake(false);
  if (o.kind === 'point') formPoint({ id: null, type: o.type || 'cache', coord: c[0], vis: 'tous' });
  if (o.kind === 'repere') formPoint({ id: null, type: 'repere', coord: c[0], vis: 'tous', recaler: true, note: acc ? 'Position moyenne ±' + acc.toFixed(1) + ' m' : '' });
  if (o.kind === 'zone') formZone({ id: null, essence: 'erabliere', coords: c });
  if (o.kind === 'terr') formTerr({ id: null, essence: 'territoire', coords: c });
  if (o.kind === 'bail') ajoutBail(o.bailId, { type: 'Polygon', coordinates: [ferme(c)] }, o.desc, true);
  if (o.kind === 'ligne' || o.kind === 'trace') formLigne({ id: null, type: o.kind === 'trace' ? 'ruban' : 'ruisseau', coords: c });
}
function opts(obj, cur) { return Object.entries(obj).map(([k, v]) => '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(v.nom) + '</option>').join(''); }
// coin du cadastre le plus proche (coordonnées non décalées) pour un repère
function coinProche(ll) {
  let best = null;
  lotFeatures(false).forEach((f) => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    polys.forEach((poly) => { const r = poly[0]; coins(r).forEach((i) => { const d = dist(shift(r[i]), ll); if (!best || d < best.d) best = { d, p: r[i], lot: f.properties.lot }; }); });
  });
  return best;
}
function formPoint(p) {
  const neuf = !p.id;
  let cp = p.type === 'repere' && cadastre ? coinProche(p.coord) : null;
  sheet('<h2>' + (neuf ? 'NOUVEAU POINT' : 'MODIFIER LE POINT') + '</h2>' +
    '<label class="f">TYPE</label><input type="hidden" id="f-type" value="' + esc(POINTS[p.type] ? p.type : 'autre') + '"><button type="button" class="ptchoix" id="f-typeb"></button>' +
    '<label class="f">NOM</label><input id="f-nom" value="' + esc(p.nom || '') + '" placeholder="ex. Cache du gros érable">' +
    '<label class="f">NOTE</label><textarea id="f-note">' + esc(p.note || '') + '</textarea>' +
    '<label class="f">VISIBLE POUR</label><select id="f-vis"><option value="tous"' + (p.vis !== 'moi' ? ' selected' : '') + '>Tout le monde</option><option value="moi"' + (p.vis === 'moi' ? ' selected' : '') + '>Moi seulement</option></select>' +
    '<div id="f-rep"></div><div id="f-gib"></div>' +
    '<div class="row"><button class="btn" id="f-ok">ENREGISTRER</button>' + (neuf ? '' : '<button class="btn danger" id="f-del">SUPPRIMER</button>') + '<button class="btn ghost" id="f-x">ANNULER</button></div>');
  const repUI = () => {
    const el = $('f-rep');
    if ($('f-type').value !== 'repere') { el.innerHTML = ''; return; }
    el.innerHTML = cp && cp.d < 40
      ? '<div class="note">Coin du cadastre le plus proche : lot ' + esc(cp.lot) + ', à ' + fmtM(cp.d) + '.<br><label><input type="checkbox" id="f-recal" style="width:auto"' + (p.recaler !== false ? ' checked' : '') + '> Recaler les lignes du cadastre sur ce repère</label></div>'
      : '<div class="note">Aucun coin du cadastre à moins de 40 m : le repère sera noté, sans recalage.</div>';
  };
  const majTypeB = () => { const t = POINTS[$('f-type').value] || POINTS.autre; $('f-typeb').innerHTML = t.i + '<span>' + esc(t.nom) + '</span><em>CHANGER</em>'; };
  $('f-type').onchange = () => { if ($('f-type').value === 'repere' && !cp && cadastre) cp = coinProche(p.coord); repUI(); majTypeB(); };
  $('f-typeb').onclick = () => {
    const brouillon = { nom: $('f-nom').value, note: $('f-note').value, vis: $('f-vis').value };
    menuTypePoint($('f-type').value, (k) => { formPoint(Object.assign({}, p, brouillon, { type: k })); });
  };
  // pour quel gibier ? (caches, miradors, appâts, salines, caméras) : l'analyse orignal ignore les caches à ours, etc.
  const gibUI = () => {
    const el = $('f-gib'), t = $('f-type').value;
    if (!TYPES_GIBIER.includes(t)) { el.innerHTML = ''; return; }
    const cur = p.especes || [];
    el.innerHTML = '<label class="f">POUR QUEL GIBIER ?</label><div class="chips" id="f-gibc">' + Object.entries(ESPECES).map(([k, e]) => '<button type="button" class="chip' + (cur.includes(k) ? ' on' : '') + '" data-k="' + k + '">' + (e.i || '') + esc(e.nom) + '</button>').join('') + '</div>';
    el.querySelectorAll('.chip').forEach((b) => { b.onclick = () => b.classList.toggle('on'); });
  };
  const fOnch = $('f-type').onchange; $('f-type').onchange = () => { fOnch(); gibUI(); };
  majTypeB();
  repUI(); gibUI();
  bind('f-x', fermerSheet);
  bind('f-del', () => { if (confirm('Supprimer ce point ?')) { supprimer('points', p.id); majRecalage(); saveTerre(); fermerSheet(); fermerFiche(); } });
  bind('f-ok', () => {
    const o = neuf ? { id: uid(), coord: p.coord, cree: nowIso() } : terre.points.find((x) => x.id === p.id);
    o.type = $('f-type').value; o.nom = $('f-nom').value.trim(); o.note = $('f-note').value.trim(); o.vis = $('f-vis').value; o.maj = nowIso(); o.auteur = o.auteur || moi();
    if ($('f-gibc')) o.especes = [...$('f-gibc').querySelectorAll('.chip.on')].map((b) => b.dataset.k); else delete o.especes;
    if (o.type === 'repere' && cp && cp.d < 40) { o.coin = cp.p; o.recaler = !!($('f-recal') && $('f-recal').checked); } else { delete o.coin; o.recaler = false; }
    if (neuf) terre.points.push(o);
    majRecalage(); saveTerre(); fermerSheet(); fichePoint(o);
  });
}
// décalage = moyenne (repère trouvé − coin du cadastre) des repères cochés
function majRecalage() {
  const reps = terre.points.filter((p) => p.type === 'repere' && p.coin && p.recaler);
  if (!reps.length) return;
  const dx = reps.reduce((s, p) => s + p.coord[0] - p.coin[0], 0) / reps.length, dy = reps.reduce((s, p) => s + p.coord[1] - p.coin[1], 0) / reps.length;
  toast('Lignes recalées sur ' + reps.length + ' repère(s) : ' + fmtM(dist([0, LAT0], [dx, LAT0 + dy])), 3500);
}
function formZone(z) {
  if (estTerr(z)) return formTerr(z);
  const neuf = !z.id;
  sheet('<h2>' + (neuf ? 'NOUVELLE ZONE' : 'MODIFIER LA ZONE') + '</h2><p class="muted small">' + fmtHa(areaM2(ferme(z.coords))) + '</p>' +
    '<label class="f">ESSENCE / PEUPLEMENT</label><select id="f-ess">' + opts(ESSENCES, z.essence) + '</select>' +
    '<label class="f">NOM</label><input id="f-nom" value="' + esc(z.nom || '') + '" placeholder="ex. Érablière du haut">' +
    '<label class="f">NOTE</label><textarea id="f-note" placeholder="âge, densité, travaux prévus…">' + esc(z.note || '') + '</textarea>' +
    (neuf ? '' : '<button class="btn ghost wide" id="f-trace">✎ MODIFIER LE TRACÉ (déplacer les coins)</button>') +
    '<div class="row"><button class="btn" id="f-ok">ENREGISTRER</button>' + (neuf ? '' : '<button class="btn danger" id="f-del">SUPPRIMER</button>') + '<button class="btn ghost" id="f-x">ANNULER</button></div>');
  bind('f-x', fermerSheet);
  bind('f-trace', () => editerTrace(terre.zones.find((x) => x.id === z.id), 'zone', ficheZone));
  bind('f-del', () => { if (confirm('Supprimer cette zone ?')) { supprimer('zones', z.id); saveTerre(); fermerSheet(); fermerFiche(); } });
  bind('f-ok', () => {
    const o = neuf ? { id: uid(), coords: z.coords } : terre.zones.find((x) => x.id === z.id);
    o.essence = $('f-ess').value; o.nom = $('f-nom').value.trim(); o.note = $('f-note').value.trim(); o.maj = nowIso(); o.auteur = o.auteur || moi();
    if (neuf) terre.zones.push(o); saveTerre(); fermerSheet(); ficheZone(o);
  });
}
function formLigne(l) {
  const neuf = !l.id || !terre.lignes.find((x) => x.id === l.id);
  sheet('<h2>' + (neuf ? 'NOUVELLE LIGNE' : 'MODIFIER LA LIGNE') + '</h2><p class="muted small">' + fmtM(lenM(l.coords)) + '</p>' +
    '<label class="f">TYPE</label><select id="f-type">' + opts(LIGNES, l.type) + '</select>' +
    '<label class="f">NOM</label><input id="f-nom" value="' + esc(l.nom || '') + '">' +
    '<label class="f">NOTE</label><textarea id="f-note">' + esc(l.note || '') + '</textarea>' +
    (neuf ? '' : '<button class="btn ghost wide" id="f-trace">✎ MODIFIER LE TRACÉ (déplacer les points)</button>') +
    '<div class="row"><button class="btn" id="f-ok">ENREGISTRER</button>' + (neuf ? '' : '<button class="btn danger" id="f-del">SUPPRIMER</button>') + '<button class="btn ghost" id="f-x">ANNULER</button></div>');
  bind('f-x', fermerSheet);
  bind('f-trace', () => editerTrace(terre.lignes.find((x) => x.id === l.id), 'ligne', ficheLigne));
  bind('f-del', () => { if (confirm('Supprimer cette ligne ?')) { supprimer('lignes', l.id); saveTerre(); fermerSheet(); fermerFiche(); } });
  bind('f-ok', () => {
    let o = terre.lignes.find((x) => x.id === l.id);
    if (!o) { o = { id: l.id || uid(), coords: l.coords }; terre.lignes.push(o); }
    o.type = $('f-type').value; o.nom = $('f-nom').value.trim(); o.note = $('f-note').value.trim(); o.maj = nowIso(); o.auteur = o.auteur || moi();
    saveTerre(); fermerSheet(); ficheLigne(o);
  });
}

/* ---------- Statut, mises à jour ---------- */
const FONDS = {
  sat: { nom: 'SAT', titre: 'Satellite', d: 'Imagerie aérienne du Québec. Idéal pour voir les coupes, champs et chemins.' },
  otm: { nom: 'TOPO', titre: 'Topo OpenTopoMap', d: 'Carte topo faite avec OpenStreetMap : courbes de niveau, relief ombré, sentiers et chemins.' },
  nuit: { nom: 'NUIT', titre: 'Nuit / relief', d: 'Carte sombre avec relief ombré : reposant pour les yeux, idéal la nuit et au lever du jour.' },
  dark: { nom: 'SOMBRE', titre: 'Sombre (OpenFreeMap Dark)', d: 'Carte noire très épurée : seulement les routes et les noms, tes lots ressortent au maximum.' },
  positron: { nom: 'CLAIR', titre: 'Clair (OpenFreeMap Positron)', d: 'Carte gris pâle épurée, très lisible au soleil.' },
  liberty: { nom: 'RUES', titre: 'Routière (OpenFreeMap Liberty)', d: 'Carte routière en couleurs avec bâtiments et numéros de routes.' },
};
function majBoutonFond() { const b = $('b-sat'); if (b) b.title = 'Carte : ' + FONDS[fond].nom; }
async function changerFond(f) {
  const avant = fond;
  if (STYLES_OFM[f] && !(await chargerStyleOfm(f))) { toast('Cette carte demande du réseau la première fois.'); return; }
  fond = f; try { localStorage.setItem('mt.fond', JSON.stringify(f)); } catch (e) {}
  const special = (x) => !!STYLES_OFM[x] || x === 'otm';
  if (special(f) || special(avant)) { reloadStyle(); majBoutonFond(); return; }
  setLayerVis(['satellite'], f === 'sat'); setLayerVis(['relief'], f === 'nuit');
  majBoutonFond();
}
function menuFond() {
  sheet('<h2>FOND DE CARTE</h2>' + Object.entries(FONDS).map(([k, v]) => '<div class="item fond-it' + (k === fond ? ' sel' : '') + '" data-f="' + k + '"><span class="ic">' + (k === fond ? ICO.repere : ICO.lots) + '</span><div class="t"><b>' + v.titre + '</b><span>' + v.d + '</span></div></div>').join('') +
    '<p class="small muted">Satellite © Gouvernement du Québec. Topo © OpenTopoMap. Relief : AWS Terrain Tiles. Fonds : OpenFreeMap / OpenStreetMap.</p>');
  $('sheet').querySelectorAll('.fond-it').forEach((it) => { it.onclick = () => { changerFond(it.dataset.f); fermerSheet(); }; });
}
function majHud() {
  const h = $('hud'); if (!h) return;
  const d = new Date(), t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  h.textContent = 'GPS: ' + (pos ? '±' + Math.round(acc || 0) + ' M // ' + pos[1].toFixed(4) + ' N ' + Math.abs(pos[0]).toFixed(4) + ' O' : '—') + ' // ' + t;
}
function refreshStatus() {
  const n = $('st-net');
  if (!navigator.onLine) { n.textContent = store.get('horsLigne') ? 'HORS LIGNE ✓' : 'HORS LIGNE'; n.className = 'pill ' + (store.get('horsLigne') ? 'ok' : 'off'); }
  else { n.textContent = store.get('dirty') ? '↻ À ENVOYER' : '↻ SYNC'; n.className = 'pill ok'; }
  $('st-owner').hidden = !role; $('st-owner').textContent = { proprio: 'PROPRIO', editeur: 'INVITÉ', lecteur: 'LECTURE' }[role] || '';
}
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const apply = (w) => { if (w) w.postMessage('skipWaiting'); };
    if (reg.waiting && navigator.serviceWorker.controller) apply(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) apply(w); }); });
    if (navigator.onLine) reg.update().catch(() => {});
    // iPhone : l'app installée ne se relance pas vraiment → vérifier aussi au retour au premier plan
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {}); });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && !outil) { reloaded = true; location.reload(); } });
}
function caleHauteur() { document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px'); if (window.scrollY) window.scrollTo(0, 0); }
['resize', 'orientationchange', 'pageshow'].forEach((ev) => window.addEventListener(ev, () => setTimeout(caleHauteur, 60)));
document.addEventListener('focusout', () => setTimeout(caleHauteur, 120));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { setTimeout(caleHauteur, 60); if (!$('ligne').hidden || (outil && outil.kind === 'trace')) { wakeLock = null; keepAwake(true); } }
});
caleHauteur();

/* ---------- Démarrage ---------- */
async function boot() {
  registerSW();
  // session (gardée sur l'appareil : fonctionne hors ligne après la 1re connexion)
  let session = null;
  if (navigator.onLine) {
    try { session = (await Promise.race([sb.auth.getSession(), new Promise((r) => setTimeout(() => r({ data: { session: null } }), 6000))])).data.session; } catch (e) {}
  }
  if (location.search.includes('code=') || location.hash.includes('access_token')) history.replaceState(null, '', location.pathname);
  // Hors ligne : le jeton expire après 1 h et ne peut pas être renouvelé sans réseau.
  // On garde quand même l'accès à la carte avec le compte gardé sur l'appareil; la synchro reprendra au retour du réseau.
  if (!session) { const u = compteGarde(); if (u && (!navigator.onLine || store.get('dernierUser'))) session = { user: u }; }
  if (!session) { ecranConnexion(); return; }
  user = session.user; store.set('dernierUser', { id: user.id, email: user.email }); $('login').hidden = true;
  sb.auth.onAuthStateChange((ev, ses) => { if (ev === 'SIGNED_OUT') location.reload(); if (ses) user = ses.user; });
  const invTerre = await accepterInvitationEnAttente();
  await chargerMesTerres();
  if (invTerre) store.set('terreActive', invTerre);
  terreId = store.get('terreActive');
  if (!mesTerres.some((t) => t.id === terreId)) terreId = mesTerres.length ? mesTerres[0].id : null;
  if (!terreId) {
    if (!navigator.onLine) { ecranConnexion('Hors ligne : ouvre l\'app une fois avec du réseau pour créer ta terre.'); return; }
    const { data, error } = await sb.from('terres').insert({ nom: 'Ma terre', owner_id: user.id }).select().single();
    if (error) { ecranConnexion('Création de la terre impossible : ' + error.message); return; }
    mesTerres = [data]; store.set('mesTerres', mesTerres); terreId = data.id;
    store.set('bienvenue', true);
  }
  store.set('terreActive', terreId);
  setTimeout(chargerPartages, 1500);
  terreRow = mesTerres.find((t) => t.id === terreId);
  role = await roleSur(terreRow); owner = role === 'proprio';
  loadTerre();
  await synchro(true);
  if (terreRow && terreRow.contour) zone = terreRow.contour;
  if (zone) { const c = zone.geometry.coordinates[0]; LAT0 = c.reduce((s2, p) => s2 + p[1], 0) / c.length; }
  await loadCadastre();
  buildRings();
  if (STYLES_OFM[fond] && !(await chargerStyleOfm(fond))) fond = 'sat';
  initMap();
  map.on('load', () => { if (terre.lots.length || zone) fitZone(); });
  // point bleu dès l'ouverture (comme Terre à bois) ; relancé au retour dans l'app
  setTimeout(startGps, 800);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) startGps(); });
  // fond de carte (sans satellite) : adresse des tuiles OpenFreeMap, gardée pour le hors ligne
  if (!store.get('tileTemplate') && navigator.onLine) {
    fetch(TILEJSON).then((r) => r.json()).then((tj) => { if (tj.tiles && tj.tiles[0]) { store.set('tileTemplate', tj.tiles[0]); reloadStyle(); } }).catch(() => {});
  }
  majTitre(); refreshStatus();

  $('logo').onclick = menuTerres;
  $('b-sat').onclick = menuFond; majBoutonFond();
  $('b-aff').onclick = menuAffichage;
  $('b-aller').onclick = menuAllerA;
  $('b-cherche').onclick = () => rechercher();
  $('b-zin').onclick = () => map.zoomIn(); $('b-zout').onclick = () => map.zoomOut();
  map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');
  map.once('idle', () => { const at = document.querySelector('.maplibregl-ctrl-attrib'); if (at) at.classList.remove('maplibregl-compact-show'); });
  majHud(); setInterval(majHud, 20000);
  $('st-net').onclick = () => { if (navigator.onLine) synchro(false); else ecranHorsLigne(); };
  $('ln-compass').onclick = enableCompass;
  $('ln-follow').onclick = menuAllerVers;
  $('ln-close').onclick = () => { if (suivi || ptCible) { resetCible(); majLigne(); } else fermerLigne(); };
  $('sheet-bg').onclick = fermerSheet;
  $('sheet').addEventListener('click', (e) => { if (e.target && e.target.id === 'ab-x') menu(); });
  document.querySelectorAll('.tab').forEach((t) => {
    t.onclick = () => ({ ligne: ouvrirLigne, ajout: menuAjout, guidage: menuGuidage, menu })[t.dataset.act]();
  });
  window.addEventListener('online', async () => { refreshStatus(); if (!cadastre && zone && await loadCadastre(true)) { buildRings(); renderData(); } synchro(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') synchro(); });
  setInterval(() => { if (document.visibilityState === 'visible' && !outil && !pickLots) synchro(); }, 60000);
  window.addEventListener('offline', refreshStatus);

  if (owner && !terre.lots.length) {
    setTimeout(() => { sheet('<h2>BIENVENUE 👋</h2><p>Première étape : trouver ta terre sur la carte et choisir tes lots du cadastre.</p>' +
      '<p class="small muted">Cherche une adresse, un lac, une municipalité ou un numéro de lot (🔎), ou zoome sur ta terre, puis touche « CHARGER ICI » et sélectionne tes lots.</p><div class="note">' + AVIS + '</div>' +
      '<div class="row"><button class="btn" id="bv-go">CHOISIR MES LOTS</button></div>'); bind('bv-go', debutChoixLots); }, 700);
  } else if (!cadastre) toast(navigator.onLine ? 'Impossible de charger le cadastre pour l\'instant.' : 'Hors ligne : ouvre l\'app une fois avec du réseau pour charger les lots.', 4500);
  else if (!store.get('horsLigne')) setTimeout(() => toast('CONSEIL : MENU → Télécharger la carte hors ligne avant d\'aller en forêt.', 5000), 1500);
}
boot().catch((e) => { console.error('[MT] démarrage', e); document.body.insertAdjacentHTML('afterbegin', '<p style="padding:40px 20px;position:relative;z-index:99">Erreur au démarrage. Reconnecte-toi au réseau et rouvre l\'app.</p>'); });
