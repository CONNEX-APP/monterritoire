/* MonTerritoire — module « Analyse de chasse » (orignal), version 1
   Données : carte écoforestière du MRNF (CC-BY 4.0) par le relais Supabase « ecofor »,
   relief AWS Terrain Tiles, vent Open-Meteo. Inspiré de l'indice de qualité d'habitat
   de l'orignal du gouvernement du Québec (nourriture, abri, entremêlement, eau).
   Résultat = potentiel d'habitat, pas une garantie de présence. */

const ANA = { actif: null, cache: {}, choixDepart: null };
// un territoire peut être un contour dessiné, un lot, ou toute la terre (plusieurs lots)
function polysDe(z) { return z.polys && z.polys.length ? z.polys : [ferme(z.coords)]; }
function terreCommeTerritoire() {
  if (!rings.length) return null;
  return { id: 'terre-' + terreId, nom: terre.nom || 'Ma terre', coords: rings[0].ll, polys: rings.map((r) => r.ll), estTerre: true };
}
function territoireDuLot(lot) {
  const r = rings.filter((x) => x.lot === lot); if (r.length) return { id: 'lot-' + lot, nom: 'Lot ' + lot, coords: r[0].ll, polys: r.map((x) => x.ll), estTerre: true };
  return null;
}
const AN_MOD = 'Analyse de chasse';
const ANNEE = new Date().getFullYear();
const ORIG_OUVERTURE = /^(CT|CPR|CPRS|CRS|CRB|CBA|CBT|CPT|CHT|BR|BRD|ES|ESI|CEF|CDV|CPH|CS|RPS|DLD)$/;

/* ---------- 1. Notes par peuplement ---------- */
function notePeuplement(p) {
  const tc = p.type_couv || '', ess = (p.gr_ess || '').toUpperCase(), h = +p.cl_haut || 0, age = (p.cl_age || '').toUpperCase();
  const dens = ({ A: 1, B: 1, C: 0.85, D: 0.65 })[p.cl_dens] || 0.9;
  let nour = 0, abri = 0, pourquoi = '';
  const anO = +p.an_origine || 0, anP = +p.an_perturb || 0;
  if (p.origine && ORIG_OUVERTURE.test(p.origine) && anO) {
    const t = ANNEE - anO;
    nour = t < 3 ? 0.35 : t <= 20 ? 1 : t <= 30 ? 0.65 : 0.35; abri = t <= 20 ? 0.05 : 0.25;
    pourquoi = (p.origine.startsWith('BR') ? 'Brûlis' : p.origine === 'CHT' ? 'Chablis' : p.origine.startsWith('ES') ? 'Épidémie' : 'Coupe') + ' de ' + t + ' ans';
  } else if (p.origine === 'FR') { nour = 0.8; abri = 0.1; pourquoi = 'Friche'; }
  else if (p.origine === 'P' || p.origine === 'PLR') { const t = anO ? ANNEE - anO : 30; nour = t <= 15 ? 0.45 : 0.15; abri = t > 20 ? 0.6 : 0.2; pourquoi = 'Plantation'; }
  else if (tc === 'F') { nour = age === '10' ? 0.9 : ['30', 'JIN', 'JIR'].includes(age) ? 0.7 : 0.45; abri = 0.15; pourquoi = 'Feuillus' + (age === '10' ? ' jeunes' : ''); }
  else if (tc === 'M') { nour = age === '10' ? 0.85 : ['30', 'JIN', 'JIR'].includes(age) ? 0.65 : 0.4; abri = h && h <= 4 ? 0.6 : 0.35; pourquoi = 'Peuplement mélangé' + (age === '10' ? ' jeune' : ''); }
  else if (tc === 'R') { nour = age === '10' ? 0.45 : 0.12; abri = h && h <= 4 ? 1 : 0.55; pourquoi = 'Résineux' + (h && h <= 3 ? ' matures' : ''); }
  else if (!tc && !p.origine) return { nour: 0.15, abri: 0, eau: (+p.cl_drai || 0) >= 50 ? 0.5 : 0, humain: 0.3, pourquoi: 'Non forestier (champ, friche ou autre)' };
  else return null;
  if (/BB|BJ|PE|PT|FI|ER|FX|BP/.test(ess)) nour = Math.min(1, nour + 0.1);
  if (/SB/.test(ess)) abri = Math.min(1, abri + 0.15); // sapin : abri d'hiver
  if (anP && ANNEE - anP <= 15 && p.perturb) { nour = Math.min(1, nour + 0.2); pourquoi += ', coupe partielle de ' + (ANNEE - anP) + ' ans'; }
  const drai = +p.cl_drai || 0; // classes 50-60 : mal drainé (humide)
  return { nour, abri: abri * dens, eau: drai >= 50 ? 0.5 : 0, humain: 0, pourquoi: pourquoi + (drai >= 50 ? ', sol humide' : '') };
}
const NON_FOR = {
  EAU: { nour: 0, abri: 0, eau: 1, humain: 0, pourquoi: 'Eau' },
  DH: { nour: 0.35, abri: 0, eau: 0.8, humain: 0, pourquoi: 'Milieu humide' },
  INO: { nour: 0.3, abri: 0, eau: 0.8, humain: 0, pourquoi: 'Terrain inondé' },
  AL: { nour: 0.55, abri: 0.1, eau: 0.6, humain: 0, pourquoi: 'Aulnaie' },
  LTE: { nour: 0.7, abri: 0, eau: 0, humain: 0.2, pourquoi: 'Ligne électrique' },
  A: { nour: 0.2, abri: 0, eau: 0, humain: 0.7, pourquoi: 'Terre agricole' },
  DS: { nour: 0.2, abri: 0, eau: 0, humain: 0, pourquoi: 'Dénudé sec' },
  ANT: { nour: 0, abri: 0, eau: 0, humain: 1, pourquoi: 'Zone habitée' },
  U: { nour: 0, abri: 0, eau: 0, humain: 1, pourquoi: 'Zone habitée' },
};
function noteNonFor(p) { return NON_FOR[(p.co_ter || '').toUpperCase()] || { nour: 0.1, abri: 0, eau: 0, humain: 0.4, pourquoi: p.co_ter_desc || 'Non forestier' }; }

/* ---------- 2. Outils de grille ---------- */
function pip(x, y, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function polys(g) { return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; }
function dansPoly(x, y, rings) { if (!pip(x, y, rings[0])) return false; for (let k = 1; k < rings.length; k++) if (pip(x, y, rings[k])) return false; return true; }
function flou(src, nx, ny, r) { // moyenne dans un carré de rayon r cellules (deux passes)
  const tmp = new Float32Array(nx * ny), out = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) { let s = 0, n = 0; for (let x = -r; x < nx; x++) { if (x + r < nx) { s += src[y * nx + x + r]; n++; } if (x - r - 1 >= 0) { s -= src[y * nx + x - r - 1]; n--; } if (x >= 0) tmp[y * nx + x] = s / n; } }
  for (let x = 0; x < nx; x++) { let s = 0, n = 0; for (let y = -r; y < ny; y++) { if (y + r < ny) { s += tmp[(y + r) * nx + x]; n++; } if (y - r - 1 >= 0) { s -= tmp[(y - r - 1) * nx + x]; n--; } if (y >= 0) out[y * nx + x] = s / n; } }
  return out;
}
function maxi(src, nx, ny, r) { // dilatation (max dans un carré)
  const tmp = new Float32Array(nx * ny), out = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(nx - 1, x + r); k++) m = Math.max(m, src[y * nx + k]); tmp[y * nx + x] = m; }
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) { let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(ny - 1, y + r); k++) m = Math.max(m, tmp[k * nx + x]); out[y * nx + x] = m; }
  return out;
}

/* ---------- 3. Relief (AWS Terrain Tiles, terrarium) ---------- */
async function reliefGrille(G) {
  const z = 14, n = 2 ** z, lon2x = (lo) => (lo + 180) / 360 * n, lat2y = (la) => (1 - Math.log(Math.tan(la * Math.PI / 180) + 1 / Math.cos(la * Math.PI / 180)) / Math.PI) / 2 * n;
  const x0 = Math.floor(lon2x(G.w)), x1 = Math.floor(lon2x(G.e)), y0 = Math.floor(lat2y(G.n)), y1 = Math.floor(lat2y(G.s));
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > 30) return null;
  const tuiles = {};
  await Promise.all([...Array((x1 - x0 + 1) * (y1 - y0 + 1)).keys()].map(async (k) => {
    const tx = x0 + k % (x1 - x0 + 1), ty = y0 + Math.floor(k / (x1 - x0 + 1));
    try {
      const b = await (await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + z + '/' + tx + '/' + ty + '.png')).blob();
      const im = await createImageBitmap(b), c = document.createElement('canvas'); c.width = c.height = 256;
      const cx = c.getContext('2d'); cx.drawImage(im, 0, 0); tuiles[tx + '/' + ty] = cx.getImageData(0, 0, 256, 256).data;
    } catch (e) {}
  }));
  const el = new Float32Array(G.nx * G.ny).fill(NaN);
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
    const [lo, la] = G.ll(i, j), fx = lon2x(lo), fy = lat2y(la), tx = Math.floor(fx), ty = Math.floor(fy), d = tuiles[tx + '/' + ty];
    if (!d) continue; const px = Math.min(255, Math.floor((fx - tx) * 256)), py = Math.min(255, Math.floor((fy - ty) * 256)), o = (py * 256 + px) * 4;
    el[j * G.nx + i] = d[o] * 256 + d[o + 1] + d[o + 2] / 256 - 32768;
  }
  return el;
}

/* ---------- 3b. Eau et milieux humides (OpenStreetMap, Overpass, ODbL) ---------- */
async function eauOsm(G) {
  const bb = [G.s, G.w, G.n, G.e].map((v) => v.toFixed(5)).join(',');
  const q = '[out:json][timeout:20];(way["natural"="water"](' + bb + ');relation["natural"="water"](' + bb + ');way["waterway"="riverbank"](' + bb + ');way["natural"="wetland"](' + bb + ');relation["natural"="wetland"](' + bb + ');way["waterway"~"river|stream"](' + bb + '););out geom;';
  // plusieurs serveurs Overpass : le principal est souvent surchargé (erreur 502)
  const SERVEURS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  let j = null;
  for (const srv of SERVEURS) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try { const r = await fetch(srv, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal }); if (r.ok) { j = await r.json(); if (j && j.elements) break; } } catch (e) {} finally { clearTimeout(t); }
    j = null;
  }
  if (!j) return null; // inconnu (serveurs indisponibles)
  try {
    const feats = [];
    const ll = (g) => g.map((p) => [p.lon, p.lat]);
    const coller = (lignes) => { // relie les morceaux de contour d'une relation en anneaux fermés
      const anneaux = [], reste = lignes.map((l) => l.slice());
      while (reste.length) { let a = reste.shift(); let change = true;
        while (change && (a[0][0] !== a[a.length - 1][0] || a[0][1] !== a[a.length - 1][1])) { change = false;
          for (let k = 0; k < reste.length; k++) { const b = reste[k], f = a[a.length - 1];
            if (b[0][0] === f[0] && b[0][1] === f[1]) { a = a.concat(b.slice(1)); reste.splice(k, 1); change = true; break; }
            if (b[b.length - 1][0] === f[0] && b[b.length - 1][1] === f[1]) { a = a.concat(b.reverse().slice(1)); reste.splice(k, 1); change = true; break; } } }
        if (a.length >= 4) anneaux.push(a); }
      return anneaux; };
    (j.elements || []).forEach((e) => {
      const humide = e.tags && e.tags.natural === 'wetland', riviere = e.tags && /river|stream/.test(e.tags.waterway || '') && e.type === 'way' && e.tags.waterway !== 'riverbank';
      const props = { co_ter: humide ? 'DH' : 'EAU' };
      if (riviere && e.geometry) { feats.push({ type: 'Feature', properties: { riviere: e.tags.waterway }, geometry: { type: 'LineString', coordinates: ll(e.geometry) } }); return; }
      if (e.type === 'way' && e.geometry && e.geometry.length >= 4) feats.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ll(e.geometry)] } });
      if (e.type === 'relation' && e.members) coller(e.members.filter((m) => m.role === 'outer' && m.geometry).map((m) => ll(m.geometry))).forEach((a) => feats.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [a] } }));
    });
    return feats;
  } catch (e) { return null; }
}

/* ---------- 4. Vent (Open-Meteo) ---------- */
async function ventPrevu(ll) {
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + ll[1].toFixed(3) + '&longitude=' + ll[0].toFixed(3) +
      '&hourly=wind_direction_10m,wind_speed_10m,precipitation,temperature_2m,cloud_cover&daily=sunrise,sunset&timezone=America%2FToronto&forecast_days=3&past_days=1');
    const j = await r.json(), H = j.hourly, now = new Date();
    const jourIso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    // vent pour les postes : 6 h demain (ou aujourd'hui s'il est avant 5 h)
    const cible = new Date(now); if (now.getHours() >= 5) cible.setDate(cible.getDate() + 1);
    let k = H.time.indexOf(jourIso(cible) + 'T06:00'); if (k < 0) k = 0;
    const v = { de: H.wind_direction_10m[k], kmh: Math.round(H.wind_speed_10m[k]), quand: cible.toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long' }) + ', 6 h' };
    // meilleures heures pour se promener : aujourd'hui s'il reste du jour, sinon demain
    const jour = new Date(now); if (now.getHours() >= 15) jour.setDate(jour.getDate() + 1);
    const di = j.daily.time.indexOf(jourIso(jour));
    if (di >= 0) {
      const lever = new Date(j.daily.sunrise[di]), coucher = new Date(j.daily.sunset[di]);
      // la nuit d'avant : lune (éclairement) × ciel dégagé. Pleine lune + ciel clair : l'orignal peut se nourrir la nuit
      // et bouger moins au lever du jour (observé par les chasseurs; les études sur les cervidés sont partagées).
      const nuit = new Date(jour); nuit.setDate(nuit.getDate() - 1); nuit.setHours(23, 30, 0, 0);
      const ecl = eclairementLune(nuit), nu = [];
      for (let i = 0; i < H.time.length; i++) { const t = new Date(H.time[i]); if (t >= new Date(nuit.getTime() - 3 * 3600000) && t <= new Date(nuit.getTime() + 5 * 3600000) && H.cloud_cover) nu.push(H.cloud_cover[i]); }
      const nuages = nu.length ? nu.reduce((x, y) => x + y, 0) / nu.length : null, clarte = ecl * (nuages == null ? 0.7 : 1 - nuages / 100);
      v.lune = { ecl: Math.round(ecl * 100), nuages: nuages == null ? null : Math.round(nuages), clarte: Math.round(clarte * 100), phase: phaseLune(nuit), brillante: clarte >= 0.5 };
      const heures = [];
      for (let i = 0; i < H.time.length; i++) {
        if (!H.time[i].startsWith(jourIso(jour))) continue;
        const t = new Date(H.time[i]), h = t.getHours() + 0.5;
        if (t < new Date(lever.getTime() - 3600000) || t > coucher) continue;
        if (jour.toDateString() === now.toDateString() && t.getHours() < now.getHours()) continue;
        const dl = h - (lever.getHours() + lever.getMinutes() / 60), dc = h - (coucher.getHours() + coucher.getMinutes() / 60);
        let act = Math.max(Math.exp(-((dl - 0.75) ** 2) / 2.2), Math.exp(-((dc + 0.75) ** 2) / 2.2), 0.3); // l'orignal bouge surtout à l'aube et au crépuscule
        if (v.lune && v.lune.brillante) { const f = (v.lune.clarte - 50) / 50; if (dl > -1.5 && dl < 2.5) act *= 1 - 0.25 * f; else if (h >= 10 && h <= 15) act = Math.max(act, 0.3 + 0.25 * f); else if (dc > -2.5 && dc < 0.5) act *= 1 + 0.05 * f; }
        const w = H.wind_speed_10m[i], p = H.precipitation[i], te = H.temperature_2m[i];
        if (w > 30) act *= 0.45; else if (w > 20) act *= 0.7; else if (w < 3) act *= 0.85; // vent nul : odeur qui tourne
        if (p > 2) act *= 0.5; else if (p > 0.3) act *= 0.85;
        if (te > 18) act *= 0.65; else if (te > 12) act *= 0.85;
        heures.push({ h: t.getHours(), note: Math.round(act * 100), vent: Math.round(w), de: H.wind_direction_10m[i], pluie: p, temp: Math.round(te) });
      }
      // regrouper en plages (note >= 60)
      const plages = []; let cur = null;
      heures.forEach((x) => { if (x.note >= 60) { if (cur && x.h === cur.fin) { cur.fin = x.h + 1; cur.notes.push(x); } else { cur = { debut: x.h, fin: x.h + 1, notes: [x] }; plages.push(cur); } } else cur = null; });
      plages.forEach((p) => { p.note = Math.round(p.notes.reduce((a, b) => a + b.note, 0) / p.notes.length); p.de = p.notes[0].de; p.vent = Math.round(p.notes.reduce((a, b) => a + b.vent, 0) / p.notes.length); p.temp = p.notes[0].temp; delete p.notes; });
      plages.sort((a, b) => b.note - a.note);
      v.journee = { jour: jour.toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long' }), lever: lever.toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }), coucher: coucher.toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }), heures, plages: plages.slice(0, 3) };
    }
    return v;
  } catch (e) { return null; }
}
function ageLune(d) { const jd = d.getTime() / 86400000 + 2440587.5, x = ((jd - 2451550.1) / 29.530588853) % 1; return x < 0 ? x + 1 : x; }
function eclairementLune(d) { return (1 - Math.cos(2 * Math.PI * ageLune(d))) / 2; }
function phaseLune(d) { const a = ageLune(d); return a < 0.03 || a > 0.97 ? 'Nouvelle lune' : a < 0.22 ? 'Croissant' : a < 0.28 ? 'Premier quartier' : a < 0.47 ? 'Gibbeuse croissante' : a < 0.53 ? 'Pleine lune' : a < 0.72 ? 'Gibbeuse décroissante' : a < 0.78 ? 'Dernier quartier' : 'Dernier croissant'; }
const DIR8 = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
const dir8 = (b) => DIR8[Math.round(((b % 360) + 360) % 360 / 45) % 8];

/* ---------- 5. Analyse ---------- */
async function analyserTerritoire(z) {
  if (!navigator.onLine) { const old = store.get('analyse.' + z.id); if (old) { afficherAnalyse(old); toast('Hors ligne : dernière analyse affichée.'); } else toast('L\'analyse a besoin du réseau la première fois.'); return; }
  if (!exiger('analyse', 'Analyser ton territoire de chasse')) return;
  fermerFiche(); fermerSheet();
  const P = polysDe(z), zc = P.reduce((m, r) => (areaM2(r) > areaM2(m) ? r : m)), tous = P.flat(), lons = tous.map((p) => p[0]), lats = tous.map((p) => p[1]);
  const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2, mLat = 111320, mLon = 111320 * Math.cos(lat0 * Math.PI / 180);
  const air = P.reduce((s, r) => s + areaM2(r), 0) / 10000, cell = air > 1500 ? 40 : air > 400 ? 30 : 20, buf = 250;
  const G = { w: Math.min(...lons) - buf / mLon, e: Math.max(...lons) + buf / mLon, s: Math.min(...lats) - buf / mLat, n: Math.max(...lats) + buf / mLat, cell };
  // inclure le point de départ (stationnement) s'il est proche
  const dep = departAnalyse(z); if (dep && dist(dep.ll, centre(zc)) < 6000) { G.w = Math.min(G.w, dep.ll[0] - 60 / mLon); G.e = Math.max(G.e, dep.ll[0] + 60 / mLon); G.s = Math.min(G.s, dep.ll[1] - 60 / mLat); G.n = Math.max(G.n, dep.ll[1] + 60 / mLat); }
  G.nx = Math.ceil((G.e - G.w) * mLon / cell); G.ny = Math.ceil((G.n - G.s) * mLat / cell);
  if (G.nx * G.ny > 160000) { toast('Territoire trop grand pour l\'analyse (max. environ 9 km de côté).'); return; }
  G.ll = (i, j) => [G.w + (i + 0.5) * cell / mLon, G.n - (j + 0.5) * cell / mLat];
  G.ij = (ll) => [Math.floor((ll[0] - G.w) * mLon / cell), Math.floor((G.n - ll[1]) * mLat / cell)];
  attente('Analyse du territoire…', 'Carte écoforestière, relief et vent');
  try {
    const cle = [G.w, G.s, G.e, G.n].map((v) => v.toFixed(4)).join(','), c0 = ANA.cache[z.id];
    const [rep, relief, vent, osm] = await Promise.all([
      c0 && c0.cle === cle ? { data: c0.data } : sb.functions.invoke('ecofor', { body: { bbox: [G.w, G.s, G.e, G.n] } }),
      c0 && c0.cle === cle ? c0.relief : reliefGrille(G), ventPrevu(centre(zc)), c0 && c0.cle === cle && c0.osm ? c0.osm : eauOsm(G)]);
    if (rep.error || !rep.data || rep.data.error) throw new Error((rep.data && rep.data.error) || (rep.error && rep.error.message) || 'Service indisponible');
    let eau = osm;
    if (eau) store.set('eau.' + z.id, eau); else eau = store.get('eau.' + z.id);
    ANA.cache[z.id] = { cle, data: rep.data, relief, osm: eau };
    rep.data.osm = eau || [];
    const res = calculer(z, G, rep.data, relief, vent, dep);
    store.set('analyse.' + z.id, res);
    fermerAttente(); afficherAnalyse(res);
  } catch (e) { fermerAttente(); toast('Analyse impossible : ' + e.message, 5000); }
}
function departAnalyse(z) {
  const choisi = store.get('depart.analyse.' + z.id); if (choisi) return { ll: choisi, nom: 'Mon départ' };
  const st = terre.points.filter((p) => p.type === 'stationnement');
  const c = centre(polysDe(z)[0]);
  if (st.length) { const p = st.sort((a, b) => dist(a.coord, c) - dist(b.coord, c))[0]; return { ll: p.coord, nom: p.nom || 'Stationnement' }; }
  if (pos && dist(pos, c) < 6000) return { ll: pos.slice(), nom: 'Ta position' };
  return null;
}
function calculer(z, G, D, relief, vent, dep) {
  const N = G.nx * G.ny, nour = new Float32Array(N).fill(0.3), abri = new Float32Array(N).fill(0.3), eau = new Float32Array(N), hum = new Float32Array(N), info = new Int32Array(N).fill(-1);
  const sources = []; let connu = 0;
  const appliquer = (feats, fn, prio) => feats.forEach((f) => {
    const n = fn(f.properties || {}); if (!n) return; const k = sources.push(n) - 1;
    polys(f.geometry).forEach((rings) => {
      const xs = rings[0].map((p) => p[0]), ys = rings[0].map((p) => p[1]);
      const [i0, j1] = G.ij([Math.min(...xs), Math.min(...ys)]), [i1, j0] = G.ij([Math.max(...xs), Math.max(...ys)]);
      for (let j = Math.max(0, j0); j <= Math.min(G.ny - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(G.nx - 1, i1); i++) {
        const c = j * G.nx + i; if (prio < 3 && info[c] >= 0 && sources[info[c]].prio > prio) continue;
        const [x, y] = G.ll(i, j); if (!dansPoly(x, y, rings)) continue;
        nour[c] = n.nour; abri[c] = n.abri; eau[c] = Math.max(eau[c], n.eau); hum[c] = n.humain; info[c] = k; n.prio = prio;
      }
    });
  });
  appliquer(D.peuplements.features, notePeuplement, 0);
  appliquer(D.interventions.features, (p) => { const n = notePeuplement(Object.assign({ type_couv: 'M' }, p)); return n && p.origine && ORIG_OUVERTURE.test(p.origine) ? n : null; }, 1);
  appliquer(D.nonforestier.features, noteNonFor, 2);
  appliquer((D.osm || []).filter((f) => f.geometry.type === 'Polygon'), noteNonFor, 3);
  (D.osm || []).filter((f) => f.geometry.type === 'LineString').forEach((f) => { const l = f.geometry.coordinates; l.forEach((p, k) => { if (!k) return; const a = l[k - 1], n = Math.ceil(dist(a, p) / (G.cell / 2)) || 1; for (let t = 0; t <= n; t++) { const [i, j] = G.ij([a[0] + (p[0] - a[0]) * t / n, a[1] + (p[1] - a[1]) * t / n]); if (i >= 0 && j >= 0 && i < G.nx && j < G.ny) eau[j * G.nx + i] = Math.max(eau[j * G.nx + i], f.properties.riviere === 'river' ? 1 : 0.8); } }); });
  for (let c = 0; c < N; c++) if (info[c] >= 0) connu++;
  // ruisseaux et lacs tracés par l'utilisateur
  terre.lignes.filter((l) => l.type === 'ruisseau').forEach((l) => l.coords.forEach((p, k) => { if (!k) return; const a = l.coords[k - 1], n = Math.ceil(dist(a, p) / (G.cell / 2)); for (let t = 0; t <= n; t++) { const [i, j] = G.ij([a[0] + (p[0] - a[0]) * t / n, a[1] + (p[1] - a[1]) * t / n]); if (i >= 0 && j >= 0 && i < G.nx && j < G.ny) eau[j * G.nx + i] = Math.max(eau[j * G.nx + i], 0.8); } }));
  const r = (m) => Math.max(1, Math.round(m / G.cell));
  const F = flou(nour, G.nx, G.ny, r(100)), C = flou(abri, G.nx, G.ny, r(200)), W = maxi(eau, G.nx, G.ny, r(300)), H = maxi(hum, G.nx, G.ny, r(150));
  // pente (relief)
  const pente = new Float32Array(N);
  if (relief) for (let j = 1; j < G.ny - 1; j++) for (let i = 1; i < G.nx - 1; i++) { const c = j * G.nx + i, dx = (relief[c + 1] - relief[c - 1]) / (2 * G.cell), dy = (relief[c + G.nx] - relief[c - G.nx]) / (2 * G.cell); if (!isNaN(dx) && !isNaN(dy)) pente[c] = Math.hypot(dx, dy) * 100; }
  const S = new Float32Array(N), dedans = new Uint8Array(N), PZ = polysDe(z);
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
    const c = j * G.nx + i, [x, y] = G.ll(i, j); dedans[c] = PZ.some((r) => dansPoly(x, y, [r])) ? 1 : 0;
    if (eau[c] >= 1) { S[c] = 0; continue; }
    const E = Math.min(1, 4 * F[c] * C[c]), pen = pente[c] > 30 ? 0.6 : pente[c] > 20 ? 0.85 : 1;
    S[c] = (0.35 * F[c] + 0.30 * E + 0.15 * C[c] + 0.15 * W[c] + 0.05) * pen * (1 - 0.35 * H[c]);
  }
  // tes observations (signes, orignaux vus) : l'analyse apprend de ce que tu notes sur le terrain
  const obs = terre.points.filter((p) => OBS_ORIGNAL[p.type] && visible(p)).map((p) => {
    const age = (Date.now() - new Date(p.cree || p.maj || Date.now()).getTime()) / 86400000;
    return { p, w: OBS_ORIGNAL[p.type] * (age < 365 ? 1 : age < 1095 ? 0.5 : 0.25) };
  }).filter((o) => { const [i, j] = G.ij(o.p.coord); return i >= -10 && j >= -10 && i < G.nx + 10 && j < G.ny + 10; });
  if (obs.length) { const R = 150, rr = Math.ceil(2.5 * R / G.cell);
    obs.forEach((o) => { const [oi, oj] = G.ij(o.p.coord); for (let j = oj - rr; j <= oj + rr; j++) for (let i = oi - rr; i <= oi + rr; i++) { if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) continue; const c = j * G.nx + i; if (eau[c] >= 1) continue; const d = Math.hypot(i - oi, j - oj) * G.cell; S[c] = Math.min(1, S[c] + o.w * Math.exp(-(d * d) / (2 * R * R))); } }); }
  const Sl = flou(S, G.nx, G.ny, r(60));
  // meilleurs endroits : maxima locaux dans le territoire, espacés de 250 m
  const cand = []; for (let c = 0; c < N; c++) if (dedans[c] && Sl[c] >= 0.45) cand.push(c);
  cand.sort((a, b) => Sl[b] - Sl[a]);
  const spots = [], esp = 250 / G.cell;
  for (const c of cand) { const i = c % G.nx, j = (c / G.nx) | 0; if (spots.some((s) => Math.hypot(s.i - i, s.j - j) < esp)) continue; spots.push({ i, j, c }); if (spots.length >= 5) break; }
  const deBois = (c) => (info[c] >= 0 ? sources[info[c]].pourquoi : 'Données absentes');
  const dEau = (i, j) => { for (let rr = 0; rr <= r(400); rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== rr) continue; const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < G.nx && jj < G.ny && eau[jj * G.nx + ii] >= 0.6) return rr * G.cell; } return null; };
  const dAbri = (i, j) => { for (let rr = 0; rr <= r(300); rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== rr) continue; const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < G.nx && jj < G.ny && abri[jj * G.nx + ii] >= 0.6) return rr * G.cell; } return null; };
  const dNour = (i, j) => { for (let rr = 0; rr <= r(300); rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== rr) continue; const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < G.nx && jj < G.ny && nour[jj * G.nx + ii] >= 0.8) return { d: rr * G.cell, q: deBois(jj * G.nx + ii) }; } return null; };
  // postes et trajets
  const chemins = cheminsGrille(G, D);
  const res = { eauInconnue: !(D.osm && D.osm.length), id: z.id, nom: z.nom || 'Territoire', date: new Date().toISOString(), cell: G.cell, bbox: [G.w, G.s, G.e, G.n], nx: G.nx, ny: G.ny,
    vent, depart: dep, couvert: connu / N, image: imageChaleur(Sl, dedans, G), spots: [], obs: obs.length };
  spots.forEach((s, k) => {
    const ll = G.ll(s.i, s.j), q = deBois(s.c), de = dEau(s.i, s.j), da = dAbri(s.i, s.j), dn = dNour(s.i, s.j);
    const raisons = [q];
    if (dn && dn.d > 0 && dn.q !== q) raisons.push(dn.q.toLowerCase() + ' à ' + dn.d + ' m');
    if (da != null) raisons.push(da === 0 ? 'abri résineux sur place' : 'abri résineux à ' + da + ' m');
    if (de != null) raisons.push(de === 0 ? 'eau / milieu humide sur place' : 'eau / milieu humide à ' + de + ' m');
    const près = obs.filter((o) => dist(o.p.coord, ll) < 250);
    if (près.length) raisons.unshift(près.length + ' signe(s) noté(s) par toi tout près (' + [...new Set(près.map((o) => (POINTS[o.p.type] || POINTS.autre).nom.toLowerCase()))].slice(0, 3).join(', ') + ')');
    if (relief && !isNaN(relief[s.c])) raisons.push('altitude ' + Math.round(relief[s.c]) + ' m');
    let poste = null, trajet = null;
    if (vent) {
      const b = (vent.de + 180) % 360, rad = b * Math.PI / 180, dm = 70;
      poste = [ll[0] + dm * Math.sin(rad) / (111320 * Math.cos(ll[1] * Math.PI / 180)), ll[1] + dm * Math.cos(rad) / 111320];
      if (dep) trajet = trajetGrille(G, dep.ll, poste, Sl, eau, chemins, spots.map((x) => G.ll(x.i, x.j)), vent.de);
    }
    res.spots.push({ n: k + 1, ll, note: Math.round(Sl[s.c] * 100), raisons, poste, trajet });
  });
  // tes caches et miradors déjà placés : bon ou mauvais vent, et comment t'y rendre
  const zonesLL = spots.map((x) => G.ll(x.i, x.j));
  res.caches = terre.points.filter((p) => TYPES_POSTE.includes(p.type) && visible(p)).map((p) => {
    const [i, j] = G.ij(p.coord); if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) return null;
    const c = j * G.nx + i, t = POINTS[p.type] || POINTS.autre;
    let zone = null; zonesLL.forEach((z, k) => { const d = dist(z, p.coord); if (d < 450 && (!zone || d < zone.d)) zone = { n: k + 1, d }; });
    let ventOk = null;
    if (vent && zone) { const b = bearing(zonesLL[zone.n - 1], p.coord), sous = (vent.de + 180) % 360; ventOk = Math.abs(((b - sous + 540) % 360) - 180) < 60; }
    const trajet = vent && dep ? trajetGrille(G, dep.ll, p.coord, Sl, eau, chemins, zonesLL, vent.de) : null;
    // cache à ours : son nom parle d'ours, ou un site d'appâtage est à moins de 150 m → peu de chances pour l'orignal
    // gibier de la cache : choisi dans sa fiche; sinon deviné (nom « ours », appâtage à moins de 150 m)
    const esp = p.especes && p.especes.length ? p.especes : null;
    const ours = esp ? !esp.includes('orignal') : (/\bours\b|\bbear\b/i.test((p.nom || '') + ' ' + (p.note || '')) || terre.points.some((a) => a.type === 'appat' && dist(a.coord, p.coord) < 150));
    const pour = esp ? esp.map((k) => (ESPECES[k] || { nom: k }).nom).join(', ') : null;
    return { id: p.id, nom: p.nom || t.nom, type: t.nom, ll: p.coord, note: Math.round(Sl[c] * 100), zone, ventOk, trajet, ours, pour };
  }).filter(Boolean).sort((a, b) => b.note - a.note);
  // promenade (chasse à l'approche) : on longe les zones chaudes en marchant contre le vent, puis on revient par les chemins
  res.promenade = null;
  if (spots.length && vent) {
    const pl = vent.journee && vent.journee.plages[0], de = pl ? pl.de : vent.de, rad = de * Math.PI / 180;
    const base = dep ? dep.ll : G.ll(spots[0].i, spots[0].j);
    const axe = (ll) => (ll[0] - base[0]) * Math.sin(rad) * Math.cos(ll[1] * Math.PI / 180) + (ll[1] - base[1]) * Math.cos(rad); // vers d'où vient le vent
    const bords = spots.map((s2) => { const ll = G.ll(s2.i, s2.j), b = (de + 180) % 360, r2 = b * Math.PI / 180, dm = 90; return [ll[0] + dm * Math.sin(r2) / (111320 * Math.cos(ll[1] * Math.PI / 180)), ll[1] + dm * Math.cos(r2) / 111320]; });
    // zones les plus proches (boucle d'environ 4 km max), visitées en marchant contre le vent
    let choix = bords.map((ll, k) => ({ ll, k, d: dist(base, ll) })).sort((a, b) => a.d - b.d).slice(0, 3);
    while (choix.length > 1 && 2.6 * dist(choix[0].ll, choix[choix.length - 1].ll) > 4000) choix.pop();
    const ordre = choix.sort((a, b) => axe(a.ll) - axe(b.ll));
    // point de départ de la promenade : sur un chemin (on s'y stationne), le plus près de la première zone
    let debut = null, surChemin = false, best = Infinity;
    for (let c = 0; c < chemins.length; c++) {
      if (!chemins[c] || eau[c] >= 1) continue;
      const ll = G.ll(c % G.nx, (c / G.nx) | 0), sc = dist(ll, ordre[0].ll) + (dep ? 0.3 * dist(ll, dep.ll) : 0);
      if (sc < best && dist(ll, ordre[0].ll) > 120) { best = sc; debut = ll; }
    }
    if (debut) surChemin = true; else if (dep) debut = dep.ll;
    if (debut) {
      const etapes = [debut].concat(ordre.map((o) => o.ll)), pts = [];
      for (let k = 1; k < etapes.length; k++) { const t = trajetGrille(G, etapes[k - 1], etapes[k], Sl, eau, chemins, [], de, 1.5); if (t) pts.push(...(pts.length ? t.slice(1) : t)); }
      const retour = trajetGrille(G, etapes[etapes.length - 1], debut, Sl, eau, chemins, zonesLL, de);
      if (pts.length && retour) res.promenade = { debut, surChemin, aller: pts, retour, ordre: ordre.map((o) => o.k + 1), de, longueur: lenM(pts) + lenM(retour) };
    }
  }
  return res;
}
const TYPES_POSTE = ['mirador', 'cache', 'tente', 'tir'];
// poids de chaque observation pour l'orignal (signes récents = plus de poids)
const OBS_ORIGNAL = { orignal: 0.35, ravage: 0.3, crottes: 0.25, broutage: 0.25, pistes: 0.2, coulee: 0.2, frotture: 0.15, grattage: 0.1 };
function cheminsGrille(G, D) { // cellules sur un chemin (tracés de l'utilisateur + chemins forestiers du MRNF)
  const m = new Uint8Array(G.nx * G.ny);
  const trace = (pts) => pts.forEach((p, k) => { if (!k) return; const a = pts[k - 1], n = Math.ceil(dist(a, p) / (G.cell / 2)) || 1; for (let t = 0; t <= n; t++) { const [i, j] = G.ij([a[0] + (p[0] - a[0]) * t / n, a[1] + (p[1] - a[1]) * t / n]); if (i >= 0 && j >= 0 && i < G.nx && j < G.ny) m[j * G.nx + i] = 1; } });
  cheminsDispo().forEach((l) => trace(l.coords));
  (D.chemins.features || []).forEach((f) => (f.geometry.coordinates || []).forEach(trace));
  return m;
}
function trajetGrille(G, A, B, S, eau, chemins, spots, ventDe, chaud = 6) { // A* sur la grille : chemins faciles, évite les zones chaudes et le côté au vent des zones
  const [ai, aj] = G.ij(A), [bi, bj] = G.ij(B); if (ai < 0 || aj < 0 || ai >= G.nx || aj >= G.ny || bi < 0 || bj < 0 || bi >= G.nx || bj >= G.ny) return null;
  const N = G.nx * G.ny, cout = new Float32Array(N);
  for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
    const c = j * G.nx + i, ll = G.ll(i, j); let k = chemins[c] ? 0.35 : 1;
    if (eau[c] >= 1) k = 400; else if (eau[c] >= 0.6) k += 2.5;
    if (S[c] >= 0.5) k += chaud * S[c];
    for (const s of spots) { const d = dist(s, ll); if (d < 350) { const b = bearing(s, ll), diff = Math.abs(((b - ventDe + 540) % 360) - 180); if (diff < 70) k += 5 * (1 - d / 350); } }
    cout[c] = k;
  }
  const g = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), ferme_ = new Uint8Array(N), tas = [];
  const h = (c) => Math.hypot(c % G.nx - bi, ((c / G.nx) | 0) - bj) * 0.35;
  const push = (c, f) => { tas.push([f, c]); let k = tas.length - 1; while (k) { const p = (k - 1) >> 1; if (tas[p][0] <= tas[k][0]) break; [tas[p], tas[k]] = [tas[k], tas[p]]; k = p; } };
  const pop = () => { const top = tas[0], last = tas.pop(); if (tas.length) { tas[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < tas.length && tas[l][0] < tas[m][0]) m = l; if (r < tas.length && tas[r][0] < tas[m][0]) m = r; if (m === k) break; [tas[m], tas[k]] = [tas[k], tas[m]]; k = m; } } return top; };
  const s0 = aj * G.nx + ai, cible = bj * G.nx + bi; g[s0] = 0; push(s0, h(s0));
  while (tas.length) {
    const [, c] = pop(); if (c === cible) break; if (ferme_[c]) continue; ferme_[c] = 1;
    const i = c % G.nx, j = (c / G.nx) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.ny) continue;
      const v = jj * G.nx + ii, ng = g[c] + (di && dj ? 1.414 : 1) * (cout[c] + cout[v]) / 2;
      if (ng < g[v]) { g[v] = ng; prev[v] = c; push(v, ng + h(v)); }
    }
  }
  if (prev[cible] < 0 && cible !== s0) return null;
  const pts = []; for (let c = cible; c >= 0; c = prev[c]) pts.unshift(G.ll(c % G.nx, (c / G.nx) | 0));
  //   // simplifier sans couper de coin : on garde seulement les changements de direction
  const out = [A];
  for (let k = 1; k < pts.length - 1; k++) { const a = pts[k - 1], b = pts[k], c = pts[k + 1]; if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > 1e-12) out.push(b); }
  out.push(B);
  return out;
}
function imageChaleur(S, dedans, G) {
  const c = document.createElement('canvas'); c.width = G.nx; c.height = G.ny; const x = c.getContext('2d'), im = x.createImageData(G.nx, G.ny);
  const rampe = [[0.35, [80, 120, 200, 0]], [0.45, [255, 225, 77, 110]], [0.55, [255, 160, 40, 150]], [0.65, [240, 80, 30, 175]], [0.8, [200, 20, 20, 200]]];
  for (let k = 0; k < S.length; k++) {
    if (!dedans[k]) continue; const v = S[k]; let col = null;
    for (let t = rampe.length - 1; t >= 0; t--) if (v >= rampe[t][0]) { const a = rampe[t], b = rampe[Math.min(t + 1, rampe.length - 1)], f = b === a ? 0 : Math.min(1, (v - a[0]) / (b[0] - a[0])); col = a[1].map((u, q) => u + (b[1][q] - u) * f); break; }
    if (!col) continue; im.data.set(col.map(Math.round), k * 4);
  }
  x.putImageData(im, 0, 0); return c.toDataURL('image/png');
}

/* ---------- 6. Affichage ---------- */
const MODES = { cache: ['À L\'AFFÛT', 'dans une de mes caches'], promenade: ['EN PROMENADE', 'à l\'approche, contre le vent'], nouveaux: ['TROUVER DE NOUVEAUX COINS', 'zones chaudes à explorer'] };
function noterObservation(res) { // observations de chasse : module Analyse (payant)
  if (!exiger('analyse', 'Noter tes observations de chasse')) return;
  fermerFiche();
  menuTypePoint(null, (k) => {
    if (!AFF.obs) { AFF.obs = true; localStorage.setItem('mt.aff', JSON.stringify(AFF)); renderData(); }
    debutOutil('point'); outil.type = k; $('outil-txt').textContent = POINTS[k].nom + ' : touche la carte (ou ICI) pour le placer.';
  }, true);
}
function choisirModeChasse(z) {
  sheet('<h2>COMMENT VEUX-TU CHASSER ?</h2>' + Object.entries(MODES).map(([k, m]) => '<div class="item" data-m="' + k + '"><span class="ic">' + ICO.terr + '</span><div class="t"><b>' + m[0] + '</b><span>' + m[1] + '</span></div></div>').join(''));
  $('sheet').querySelectorAll('[data-m]').forEach((it) => { it.onclick = () => { store.set('mode.chasse', it.dataset.m); fermerSheet(); analyserTerritoire(z); }; });
}
function meilleureCache(res) { // une seule cache recommandée : bon vent, bonne zone, trajet pas trop long
  const c = (res.caches || []).filter((x) => !x.ours).map((x, k) => ({ x, k, sc: x.note + (x.ventOk === true ? 25 : x.ventOk === false ? -40 : 0) - (x.trajet ? lenM(x.trajet) / 200 : 0) })).sort((a, b) => b.sc - a.sc);
  return c.length ? c[0] : null;
}
function blocLune(res) {
  const l = res.vent && res.vent.lune; if (!l) return '';
  const nuit = l.nuages == null ? '' : l.nuages < 30 ? ', ciel dégagé' : l.nuages < 70 ? ', ciel partiellement nuageux' : ', ciel couvert';
  return '<p class="small"><b>🌙 ' + esc(l.phase) + '</b> (' + l.ecl + ' % éclairée' + nuit + ' la nuit d\'avant). ' +
    (l.brillante ? '<em class="ko">Nuit claire</em> : l\'orignal risque de se nourrir la nuit et de moins bouger au lever du jour. Les heures en tiennent compte : vise aussi la fin de matinée et le midi.' : 'Nuit sombre : le lever et le coucher du soleil restent les meilleurs moments.') + '</p>';
}
function blocMode(res) {
  const m = store.get('mode.chasse', 'nouveaux');
  let h = '<div class="ana-modes">' + Object.entries(MODES).map(([k, x]) => '<button class="chip' + (k === m ? ' on' : '') + '" data-mode="' + k + '">' + x[0] + '</button>').join('') + '</div>';
  if (m === 'cache') {
    const b = meilleureCache(res);
    if (b) { const c = b.x;
      h += '<div class="ana-reco"><h4>MA SUGGESTION · ' + esc(c.nom) + '</h4><p class="small">' + c.note + '/100 · ' + (c.ventOk === true ? '<em class="ok">bon vent</em>' : c.ventOk === false ? '<em class="ko">mauvais vent</em> (aucune autre cache n\'est mieux placée)' : 'aucune zone chaude proche') +
        (res.caches.some((x) => x.ours) ? ' · tes caches pour un autre gibier sont mises de côté' : '') + (c.trajet ? ' · trajet de ' + fmtM(lenM(c.trajet)) + ' depuis « ' + esc(res.depart.nom) + ' »' : '') + (c.zone ? ' · à ' + fmtM(c.zone.d) + ' de la zone chaude ' + c.zone.n : '') + '.</p>' +
        '<button class="btn" id="ana-reco" style="width:100%">' + (c.trajet ? 'Y ALLER (TRAJET)' : 'Y ALLER') + '</button></div>';
    } else h += '<p class="small" style="color:#E8893A">Tu n\'as pas encore de cache à orignal dans ce territoire (les caches pour un autre gibier ne comptent pas : choisis le gibier dans la fiche de chaque cache). Voici les postes suggérés : touche une zone, puis AJOUTER UN MIRADOR ICI.</p>';
  }
  if (m === 'nouveaux') { const loin = res.spots.filter((s) => !(res.caches || []).some((c) => dist(c.ll, s.ll) < 400)); if (loin.length) h += '<p class="small"><b>À explorer :</b> zone(s) ' + loin.map((s) => s.n).join(', ') + ' (aucune de tes caches à moins de 400 m).</p>'; }
  return h;
}
function afficherAnalyse(res) {
  if (!AFF.analyse) { AFF.analyse = true; localStorage.setItem('mt.aff', JSON.stringify(AFF)); }
  ANA.actif = res; ajouterCouchesAnalyse(); appliquerAffichage();
  const [w, s, e, n] = res.bbox; map.fitBounds([[w, s], [e, n]], { padding: 40, maxZoom: 16 });
  const v = res.vent;
  fiche('<h3><span class="h-ic">' + ICO.terr + '</span>ANALYSE ORIGNAL · ' + esc(res.nom) + '</h3>' +
    '<div class="legende-chaleur"><span>faible</span><i></i><span>zone chaude</span></div>' +
    (v ? '<p class="small"><b>Vent prévu</b> ' + esc(v.quand) + ' : du ' + dir8(v.de) + ' (' + Math.round(v.de) + '°), ' + v.kmh + ' km/h. Les postes sont placés sous le vent des zones.</p>' : '<p class="small muted">Vent indisponible : postes et trajets non calculés.</p>') +
    (res.depart ? '<p class="small">Trajets depuis « ' + esc(res.depart.nom) + ' » : <span style="color:#B6F23A">pointillé vert</span> = chemin vers chaque poste (P1, P2…), <span style="color:#3FE0FF">bleu</span> = promenade de chasse, blanc = trajet vers une de tes caches.</p>' : '<p class="small" style="color:#E8893A">Place ton point de départ (où tu stationnes) pour obtenir les trajets.</p>') +
    blocMode(res) + blocLune(res) +
    '<h4>MES OBSERVATIONS</h4>' + (res.obs ? '<p class="small">📍 <b>' + res.obs + ' observation(s)</b> de ta part prises en compte (signes, crottes, orignaux vus). Plus tu en notes, plus l\'analyse colle à ton terrain.</p>' : '<p class="small muted">Note les pistes, crottes, frottures et orignaux vus : l\'analyse en tiendra compte la prochaine fois.</p>') +
    '<div class="row"><button class="btn" id="ana-obs">+ NOTER UNE OBSERVATION</button><button class="btn ghost" id="ana-obsv">' + (AFF.obs ? 'CACHER' : 'VOIR') + ' SUR LA CARTE</button></div>' +
    (store.get('mode.chasse', 'nouveaux') === 'promenade' ? blocPromenade(res) : '') +
    '<div class="ana-liste">' + (res.spots.length ? res.spots.map((s) => '<div class="item" data-n="' + s.n + '"><span class="ana-no">' + s.n + '</span><div class="t"><b>Zone chaude ' + s.n + ' · ' + s.note + '/100</b><span>' + esc(s.raisons.slice(0, 2).join(' · ')) + '</span></div></div>').join('') : '<p class="muted small">Aucune zone forte dans ce territoire.</p>') + '</div>' +
    (res.eauInconnue ? '<p class="small" style="color:#FF6B4A">⚠ Les lacs n\'ont pas pu être chargés (serveur occupé) : les trajets pourraient traverser l\'eau. Relance l\'analyse dans quelques minutes.</p>' : '') +
    blocCaches(res) + (store.get('mode.chasse', 'nouveaux') === 'promenade' ? '' : blocPromenade(res)) +
    (res.couvert < 0.6 ? '<p class="small" style="color:#E8893A">Données forestières incomplètes pour ' + Math.round((1 - res.couvert) * 100) + ' % du secteur : résultat moins fiable.</p>' : '') +
    '<p class="small muted">Potentiel d\'habitat calculé avec la carte écoforestière du MRNF (CC-BY 4.0), l\'eau d\'OpenStreetMap (ODbL), le relief et la météo. Ce n\'est pas une garantie de présence. Analyse du ' + new Date(res.date).toLocaleDateString('fr-CA') + '.</p>',
    [[res.depart ? 'CHANGER MON DÉPART' : 'PLACER MON DÉPART', () => { ANA.choixDepart = res.id; fermerFiche(); toast('Touche la carte à l\'endroit où tu stationnes (camion, VTT).', 5000); }], ['EFFACER', () => { effacerAnalyse(); fermerFiche(); }, 'ghost']]);
  $('fiche').querySelectorAll('.ana-liste .item').forEach((it) => { it.onclick = () => ficheSpot(res, res.spots[+it.dataset.n - 1]); });
  $('fiche').querySelectorAll('.ana-cache').forEach((it) => { it.onclick = () => ficheCache(res, res.caches[+it.dataset.k]); });
  const bp = $('ana-prom'); if (bp) bp.onclick = () => fichePromenade(res);
  const bo = $('ana-obs'); if (bo) bo.onclick = () => noterObservation(res);
  const bv = $('ana-obsv'); if (bv) bv.onclick = () => { AFF.obs = !AFF.obs; localStorage.setItem('mt.aff', JSON.stringify(AFF)); renderData(); afficherAnalyse(res); };
  $('fiche').querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { store.set('mode.chasse', b.dataset.mode); afficherAnalyse(res); }; });
  const br = $('ana-reco'); if (br) { const b = meilleureCache(res); br.onclick = () => ficheCache(res, b.x); }
  const m = store.get('mode.chasse', 'nouveaux'), b0 = m === 'cache' && meilleureCache(res);
  if (b0 && b0.x.trajet) montrerTrajet(b0.x.trajet, '#FFFFFF'); else if (m === 'promenade' && res.promenade) montrerTrajet(res.promenade.aller.concat(res.promenade.retour.slice(1)), '#3FE0FF', res.promenade.debut);
}
function blocCaches(res) {
  if (!res.caches || !res.caches.length) return '';
  return '<h4>TES CACHES ET MIRADORS</h4><div class="ana-liste">' + res.caches.map((c, k) => '<div class="item ana-cache" data-k="' + k + '"><span class="ic">' + (POINTS[(terre.points.find((p) => p.id === c.id) || {}).type] || POINTS.autre).i + '</span><div class="t"><b>' + esc(c.nom) + ' · ' + c.note + '/100</b><span>' +
    (c.ours ? (c.pour ? 'cache pour : ' + esc(c.pour) + ' (pas pour l\'orignal)' : '🐻 cache à ours (appâtage) : pas pour l\'orignal') : c.ventOk === true ? '<em class="ok">bon vent demain</em>' : c.ventOk === false ? '<em class="ko">mauvais vent demain</em>' : 'aucune zone chaude proche') + (c.trajet ? ' · trajet ' + fmtM(lenM(c.trajet)) : '') + '</span></div></div>').join('') + '</div>';
}
function blocPromenade(res) {
  const j = res.vent && res.vent.journee;
  let h = '';
  if (j) h += '<h4>MEILLEURES HEURES · ' + esc(j.jour.toUpperCase()) + '</h4><p class="small">Lever du soleil ' + esc(j.lever) + ' · coucher ' + esc(j.coucher) + '</p>' +
    (j.plages.length ? '<div class="ana-heures">' + j.plages.map((p, k) => '<div class="' + (k === 0 ? 'top' : '') + '"><b>' + p.debut + ' h – ' + p.fin + ' h</b><span>' + p.note + '/100 · vent ' + dir8(p.de) + ' ' + p.vent + ' km/h · ' + p.temp + ' °C</span></div>').join('') + '</div>' : '<p class="small muted">Aucune bonne plage (vent fort, pluie ou chaleur).</p>') +
    '<div class="ana-barres">' + j.heures.map((x) => '<i title="' + x.h + ' h" style="height:' + Math.max(6, x.note) + '%;background:' + (x.note >= 60 ? '#E8893A' : '#3A3F31') + '"><span>' + x.h + '</span></i>').join('') + '</div>';
  if (res.promenade) h += '<button class="btn" id="ana-prom" style="width:100%;margin-top:8px">PROMENADE DE CHASSE · ' + fmtM(res.promenade.longueur) + '</button>';

  return h;
}
function montrerTrajet(t, couleur, debut) {
  const src = map.getSource('ana-sel'); if (!src) return;
  const f = t ? [{ type: 'Feature', properties: { c: couleur || '#FFFFFF' }, geometry: { type: 'LineString', coordinates: t } }] : [];
  if (t) f.push({ type: 'Feature', properties: { k: 'D', c: couleur || '#FFFFFF' }, geometry: { type: 'Point', coordinates: debut || t[0] } });
  src.setData(fc(f));
}
function imageFleche() { // petite flèche pour indiquer le sens de marche
  if (map.hasImage('fleche-sens')) return;
  const n = 48, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d');
  x.fillStyle = '#FFFFFF'; x.strokeStyle = '#000'; x.lineWidth = 4; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(n * 0.2, n * 0.18); x.lineTo(n * 0.85, n * 0.5); x.lineTo(n * 0.2, n * 0.82); x.lineTo(n * 0.38, n * 0.5); x.closePath(); x.stroke(); x.fill();
  map.addImage('fleche-sens', x.getImageData(0, 0, n, n), { pixelRatio: 2 });
}
function ficheCache(res, c) {
  map.easeTo({ center: c.ll, zoom: Math.max(map.getZoom(), 15.5) }); montrerTrajet(c.trajet, '#FFFFFF');
  const v = res.vent, act = [];
  if (c.trajet) act.push(['Y ALLER (TRAJET)', () => { allerVersPoint(c.ll, c.nom, c.type); if (ptCible) { ptCible.routeFixe = c.trajet; majLigne(); } }]);
  act.push(['RETOUR', () => { montrerTrajet(null); afficherAnalyse(res); }, 'ghost']);
  fiche('<h3>' + esc(c.nom) + ' · ' + c.note + '/100</h3><p class="muted small">' + esc(c.type) + '</p>' +
    (c.zone ? '<p class="small">À ' + fmtM(c.zone.d) + ' de la zone chaude ' + c.zone.n + '.</p>' : '<p class="small">Aucune zone chaude à moins de 450 m.</p>') +
    (c.ventOk === true ? '<p class="small"><em class="ok">Bon vent</em> ' + esc(v.quand) + ' : vent du ' + dir8(v.de) + ', ton odeur part à l\'opposé de la zone.</p>' : '') +
    (c.ventOk === false ? '<p class="small"><em class="ko">Mauvais vent</em> ' + esc(v.quand) + ' : vent du ' + dir8(v.de) + ', ton odeur va vers la zone. Choisis une autre cache ce matin-là.</p>' : '') +
    (c.trajet ? '<p class="small"><b>Trajet</b> de ' + fmtM(lenM(c.trajet)) + ' depuis « ' + esc(res.depart.nom) + ' » (en blanc) : il passe par les chemins, contourne les zones chaudes et évite le côté au vent.</p>' : (res.depart ? '' : '<p class="small muted">Place ton départ pour obtenir le trajet.</p>')), act);
}
function fichePromenade(res) {
  const p = res.promenade, j = res.vent && res.vent.journee, pl = j && j.plages[0];
  map.easeTo({ center: p.debut, zoom: Math.max(map.getZoom(), 14.5) }); montrerTrajet(p.aller.concat(p.retour.slice(1)), '#3FE0FF', p.debut);
  fiche('<h3>PROMENADE DE CHASSE · ' + fmtM(p.longueur) + '</h3>' +
    '<p class="small">' + (pl ? '<b>Meilleur moment : ' + pl.debut + ' h – ' + pl.fin + ' h</b> (vent du ' + dir8(p.de) + ', ' + pl.vent + ' km/h). ' : '') +
    'La boucle (en bleu, les flèches montrent le sens) part du point <b>D</b>' + (p.surChemin ? ', <b>sur le chemin</b> : stationne-toi là' : ' (« ' + esc(res.depart ? res.depart.nom : 'départ') + ' »)') + ', longe les zones chaudes ' + p.ordre.join(', ') + ' en marchant <b>contre le vent</b>, puis revient par le chemin le plus facile.</p>' +
    '<ul class="ana-r"><li>Avance lentement : quelques pas, puis arrête et écoute.</li><li>Reste en bordure des zones chaudes, sans les traverser.</li><li>Si le vent tourne, refais l\'analyse.</li></ul>',
    [['ALLER AU DÉBUT (D)', () => { allerVersPoint(p.debut, 'Début de la promenade', 'Promenade'); }],
     ['SUIVRE LA PROMENADE', () => { allerVersPoint(p.aller[p.aller.length - 1], 'Promenade (fin de l\'aller)', 'Promenade'); if (ptCible) { ptCible.routeFixe = p.aller; majLigne(); } }],
     ['RETOUR', () => { montrerTrajet(null); afficherAnalyse(res); }, 'ghost']]);
}
function ficheSpot(res, s) {
  map.easeTo({ center: s.ll, zoom: Math.max(map.getZoom(), 15.5) });
  const act = [];
  if (s.poste) act.push([s.trajet ? 'ALLER AU POSTE (TRAJET)' : 'ALLER AU POSTE', () => { allerVersPoint(s.poste, 'Poste zone ' + s.n, 'Poste suggéré'); if (s.trajet && ptCible) { ptCible.routeFixe = s.trajet; majLigne(); } }]);
  if (s.poste && peutModifier()) act.push(['AJOUTER UN MIRADOR ICI', () => { fermerFiche(); formPoint({ id: null, type: 'mirador', coord: s.poste, vis: 'tous', nom: 'Poste zone ' + s.n, note: 'Suggéré par l\'analyse (vent du ' + (res.vent ? dir8(res.vent.de) : '?') + ')' }); }]);
  act.push(['RETOUR', () => afficherAnalyse(res), 'ghost']);
  fiche('<h3><span class="ana-no">' + s.n + '</span> ZONE CHAUDE · ' + s.note + '/100</h3><ul class="ana-r">' + s.raisons.map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>' +
    (s.poste && res.vent ? '<p class="small"><b>Poste suggéré</b> à 70 m au ' + dir8((res.vent.de + 180) % 360) + ', sous le vent du ' + dir8(res.vent.de) + '.' + (s.trajet ? ' Trajet de ' + fmtM(lenM(s.trajet)) + ' depuis « ' + esc(res.depart.nom) + ' », qui contourne les zones chaudes et arrive vent de face.' : '') + '</p>' : ''), act);
}
function ajouterCouchesAnalyse() {
  const res = ANA.actif; if (!map || !res || !map.isStyleLoaded()) return;
  const [w, s, e, n] = res.bbox, coord = [[w, n], [e, n], [e, s], [w, s]];
  const pts = fc(res.spots.flatMap((x) => [{ type: 'Feature', properties: { k: 'spot', t: String(x.n) }, geometry: { type: 'Point', coordinates: x.ll } }].concat(x.poste ? [{ type: 'Feature', properties: { k: 'poste', t: 'P' + x.n }, geometry: { type: 'Point', coordinates: x.poste } }] : [])));
  const tr = fc(res.spots.filter((x) => x.trajet).map((x) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: x.trajet } })));
  if (map.getSource('ana-img')) { map.getSource('ana-img').updateImage({ url: res.image, coordinates: coord }); map.getSource('ana-pts').setData(pts); map.getSource('ana-tr').setData(tr); return; }
  const avant = map.getLayer('lots-halo') ? 'lots-halo' : undefined;
  map.addSource('ana-img', { type: 'image', url: res.image, coordinates: coord });
  map.addLayer({ id: 'ana-img', type: 'raster', source: 'ana-img', paint: { 'raster-opacity': 0.75, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }, avant);
  map.addSource('ana-tr', { type: 'geojson', data: tr });
  map.addLayer({ id: 'ana-tr', type: 'line', source: 'ana-tr', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#B6F23A', 'line-width': 3, 'line-dasharray': [2, 1.5] } });
  map.addSource('ana-sel', { type: 'geojson', data: fc([]) });
  map.addLayer({ id: 'ana-sel', type: 'line', source: 'ana-sel', filter: ['==', '$type', 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 4.5, 'line-opacity': 0.95 } });
  imageFleche();
  map.addLayer({ id: 'ana-sel-f', type: 'symbol', source: 'ana-sel', filter: ['==', '$type', 'LineString'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'fleche-sens', 'icon-size': 0.9, 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true } });
  map.addLayer({ id: 'ana-sel-d', type: 'circle', source: 'ana-sel', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 12, 'circle-color': '#0E100C', 'circle-stroke-color': ['get', 'c'], 'circle-stroke-width': 3 } });
  map.addLayer({ id: 'ana-sel-dt', type: 'symbol', source: 'ana-sel', filter: ['==', '$type', 'Point'], layout: { 'text-field': 'D', 'text-font': [FONT], 'text-size': 13, 'text-allow-overlap': true }, paint: { 'text-color': ['get', 'c'] } });
  map.addSource('ana-pts', { type: 'geojson', data: pts });
  map.addLayer({ id: 'ana-pts', type: 'circle', source: 'ana-pts', paint: { 'circle-radius': ['case', ['==', ['get', 'k'], 'spot'], 13, 9], 'circle-color': ['case', ['==', ['get', 'k'], 'spot'], '#C81414', '#0E100C'], 'circle-stroke-color': ['case', ['==', ['get', 'k'], 'spot'], '#FFE14D', '#B6F23A'], 'circle-stroke-width': 2.5 } });
  map.addLayer({ id: 'ana-pts-t', type: 'symbol', source: 'ana-pts', layout: { 'text-field': ['get', 't'], 'text-font': [FONT], 'text-size': ['case', ['==', ['get', 'k'], 'spot'], 14, 10], 'text-allow-overlap': true }, paint: { 'text-color': ['case', ['==', ['get', 'k'], 'spot'], '#FFFFFF', '#B6F23A'] } });
  if (!ajouterCouchesAnalyse.lie) {
    ajouterCouchesAnalyse.lie = true;
    map.on('styledata', () => { if (ANA.actif && map.isStyleLoaded() && !map.getSource('ana-img')) ajouterCouchesAnalyse(); });
    map.on('styleimagemissing', (e) => { if (e.id === 'fleche-sens') imageFleche(); });
    map.on('click', 'ana-pts', (e) => { const f = e.features[0]; if (!ANA.actif || !$('ligne').hidden) return; const n = parseInt(String(f.properties.t).replace('P', ''), 10); const s = ANA.actif.spots[n - 1]; if (s) { e.originalEvent && e.originalEvent.stopPropagation(); setTimeout(() => ficheSpot(ANA.actif, s), 0); } });
  }
}
function effacerAnalyse() {
  ANA.actif = null;
  ['ana-pts-t', 'ana-pts', 'ana-sel-dt', 'ana-sel-d', 'ana-sel-f', 'ana-sel', 'ana-tr', 'ana-img'].forEach((l) => { if (map.getLayer(l)) map.removeLayer(l); });
  ['ana-pts', 'ana-sel', 'ana-tr', 'ana-img'].forEach((s) => { if (map.getSource(s)) map.removeSource(s); });
}
function ecranModule(ok) {
  sheet('<h2>MODULE ANALYSE DE CHASSE</h2>' +
    '<p>Analyse ton territoire pour l\'<b>orignal</b> : carte des <b>zones chaudes</b>, les 5 meilleurs endroits, un <b>poste</b> sous le vent pour chacun et un <b>trajet</b> qui arrive vent de face.</p>' +
    '<ul class="ana-r"><li>Tes caches et miradors déjà placés : bon ou mauvais vent, et trajet pour t\'y rendre</li><li>Promenade de chasse contre le vent et meilleures heures de la journée</li><li>Essences, âge des peuplements, coupes et brûlis (carte écoforestière du MRNF)</li><li>Eau et milieux humides, chemins forestiers</li><li>Relief et pente</li><li>Vent prévu au lever du jour</li></ul>' +
    '<div class="note">Module payant en plus de l\'abonnement. <b>Mode test : gratuit</b>, aucun paiement.</div>' +
    '<div class="row"><button class="btn" id="m-ok">ACTIVER (TEST)</button><button class="btn ghost" id="m-x">PLUS TARD</button></div>');
  bind('m-x', fermerSheet); bind('m-ok', () => { fermerSheet(); ok(); });
}
function attente(t, s) { let el = $('attente'); if (!el) { el = document.createElement('div'); el.id = 'attente'; document.body.appendChild(el); } el.innerHTML = '<div class="att-box"><div class="att-rond"></div><b>' + esc(t) + '</b><span>' + esc(s || '') + '</span></div>'; el.hidden = false; }
function fermerAttente() { const el = $('attente'); if (el) el.hidden = true; }

function departChoisi(ll) { // appelé par la carte quand on place son départ
  const id = ANA.choixDepart; ANA.choixDepart = null;
  const z = terre.zones.find((x) => x.id === id) || (id === 'terre-' + terreId ? terreCommeTerritoire() : id.startsWith('lot-') ? territoireDuLot(id.slice(4)) : null); if (!z) return;
  store.set('depart.analyse.' + id, ll); analyserTerritoire(z);
}
