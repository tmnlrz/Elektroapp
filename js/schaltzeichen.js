// Schaltzeichen und Zeichnung: Aussehen, Anschlüsse, Leitungen, Ausgabe als SVG und PDF, Auswertung für die Messpunkte.
// Zeichnung: { blaetter: [{ name, teile: [{ t, x, y, n, b, a }], leit: [{ a, b, v }], texte: [{ x, y, s, g }] }] }
// n = Kennzeichen, b = Bezeichnung, a = Anschlussnummern, v = Leitung zuerst senkrecht. Raster 20, Blatt 1188 × 840.
import { h, roh, esc } from './ui.js';
import { Pdf, breite } from './pdf.js';

export const R = 20, B = 1188, H = 840, MIME = 'application/x-elektro-zeichnung';
// Grundformen: l Linie, d gestrichelt, p Linienzug, f gefüllt, r Rechteck, t Text [x, y, Text, Größe, Ausrichtung, fett]
const l = (a, b, c, d) => ['l', a, b, c, d], str = (a, b, c, d) => ['d', a, b, c, d], p = (...q) => ['p', q], r = (x, y, b, hh) => ['r', x, y, b, hh], t = (x, y, s, g = 11, a = 'start', f = false) => ['t', x, y, s, g, a, f];
const bogen = (cx, cy, ra, von, bis, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const w = (von + (bis - von) * i / n) * Math.PI / 180; return [cx + ra * Math.cos(w), cy + ra * Math.sin(w)]; });
const kreis = (x, y, ra) => ['p', bogen(x, y, ra, 0, 360, 24)], punkt = (x, y, ra = 3.5) => ['f', bogen(x, y, ra, 0, 360, 12)];
const no = (x = 0) => [l(x, 0, x, 18), l(x, 42, x - 13, 16), l(x, 42, x, 60)], nc = (x = 0) => [l(x, 0, x, 18), l(x, 18, x + 13, 18), l(x, 42, x + 11, 13), l(x, 42, x, 60)];
const taste = zu => [str(-50, 29, zu ? 4 : -7, 29), p([-44, 20], [-50, 20], [-50, 38], [-44, 38])], sich = x => [r(x - 6, 12, 12, 36), l(x, 0, x, 60)];
const verz = zu => [l(-24, 27, zu ? 4 : -8, 27), l(-24, 31, zu ? 5 : -6, 31), ['p', bogen(-14, 29, 12, 130, 230)]], drei = f => [0, 40, 80].flatMap(f);
const halb = x => ['p', bogen(x, 14, 4, -90, 90)], kreuz = x => [l(x - 4, 14, x + 4, 22), l(x + 4, 14, x - 4, 22)], thermo = x => [p([x, 0], [x, 18], [x - 10, 18], [x - 10, 42], [x, 42], [x, 60])];
const P2 = [[0, 0], [0, 60]], P6 = [[0, 0], [0, 60], [40, 0], [40, 60], [80, 0], [80, 60]], HK = ['1', '2', '3', '4', '5', '6'], PA = [[0, 1], [2, 3], [4, 5]];
const wickl = (y, s) => ['p', [0, 1, 2].flatMap(i => bogen(10 + i * 20, y, 10, 180, s ? 360 : 0, 8))];

// g Gruppe, name Bezeichnung, kz Kennbuchstabe, pins Anschlüsse, paar zusammengehörige Anschlüsse, box Umriss, z Aussehen, eig Hauptteil (bestimmt den Namen), art Kontaktart
export const ZEICHEN = {
  potenzial: { g: 'Anschluss', name: 'Potenzial', kurz: 'L1 / +24 V', pins: [[0, 0]], box: [-10, -10, 10, 10], z: () => [kreis(0, 0, 4)] },
  klemme: { g: 'Anschluss', name: 'Klemme', kz: 'X', pins: [[0, 0]], nr: ['1'], box: [-10, -10, 10, 10], z: () => [kreis(0, 0, 5)] },
  erde: { g: 'Anschluss', name: 'Schutzleiter', pins: [[0, 0]], box: [-14, 0, 14, 32], z: () => [l(0, 0, 0, 16), l(-14, 16, 14, 16), l(-9, 22, 9, 22), l(-4, 28, 4, 28)] },
  sicherung3: { g: 'Schutz', name: 'Sicherung 3-polig', kz: 'F', eig: true, pins: P6, nr: HK, paar: PA, box: [-10, 0, 90, 60], z: () => drei(sich) },
  sicherung1: { g: 'Schutz', name: 'Sicherung', kz: 'F', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-10, 0, 10, 60], z: () => sich(0) },
  ls3: { g: 'Schutz', name: 'Leistungsschalter 3-polig', kurz: 'LS 3-polig', kz: 'F', eig: true, pins: P6, nr: HK, paar: PA, box: [-16, 0, 90, 60], z: () => [...drei(x => [...no(x), ...kreuz(x)]), str(-7, 29, 73, 29)] },
  ls1: { g: 'Schutz', name: 'LS-Schalter', kz: 'F', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-16, 0, 10, 60], z: () => [...no(), ...kreuz(0)] },
  ueberlast3: { g: 'Schutz', name: 'Motorschutzrelais', kz: 'F', eig: true, pins: P6, nr: HK, paar: PA, box: [-20, 6, 98, 54], z: () => [...drei(thermo), r(-20, 8, 118, 44)] },
  ueberlastk: { g: 'Schutz', name: 'Kontakt vom Motorschutz', kurz: 'Motorschutz-Kontakt', folgt: 'ueberlast3', kz: 'F', art: 'oeffner', pins: P2, nr: ['95', '96'], paar: [[0, 1]], box: [-42, 0, 16, 60], z: () => [...nc(), str(-30, 29, 4, 29), p([-30, 22], [-42, 22], [-42, 36], [-30, 36], [-30, 29])] },
  haupt3: { g: 'Schütz', name: 'Hauptkontakte', folgt: 'spule', kz: 'K', pins: P6, nr: HK, paar: PA, box: [-16, 0, 90, 60], z: () => [...drei(x => [...no(x), halb(x)]), str(-7, 29, 73, 29)] },
  spule: { g: 'Schütz', name: 'Schütz', kurz: 'Schützspule', kz: 'K', eig: true, pins: P2, nr: ['A1', 'A2'], paar: [[0, 1]], box: [-20, 0, 20, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), l(0, 44, 0, 60)] },
  schliesser: { g: 'Schütz', name: 'Schließer', folgt: 'spule', kz: 'K', art: 'schliesser', zi: '34', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-16, 0, 10, 60], z: () => no() },
  oeffner: { g: 'Schütz', name: 'Öffner', folgt: 'spule', kz: 'K', art: 'oeffner', zi: '12', pins: P2, nr: ['21', '22'], paar: [[0, 1]], box: [-10, 0, 16, 60], z: () => nc() },
  spulev: { g: 'Zeitrelais', name: 'Zeitrelais', kurz: 'Zeitrelais-Spule', kz: 'K', eig: true, pins: P2, nr: ['A1', 'A2'], paar: [[0, 1]], box: [-36, 0, 20, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), r(-36, 16, 16, 28), l(-36, 16, -20, 44), l(-20, 16, -36, 44), l(0, 44, 0, 60)] },
  schliesserv: { g: 'Zeitrelais', name: 'Schließer verzögert', folgt: 'spulev', kz: 'K', art: 'schliesser', zi: '78', pins: P2, nr: ['17', '18'], paar: [[0, 1]], box: [-28, 0, 10, 60], z: () => [...no(), ...verz(false)] },
  oeffnerv: { g: 'Zeitrelais', name: 'Öffner verzögert', folgt: 'spulev', kz: 'K', art: 'oeffner', zi: '56', pins: P2, nr: ['15', '16'], paar: [[0, 1]], box: [-28, 0, 16, 60], z: () => [...nc(), ...verz(true)] },
  tasters: { g: 'Taster', name: 'Taster', kurz: 'Taster Schließer', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-52, 0, 10, 60], z: () => [...no(), ...taste(false)] },
  tastero: { g: 'Taster', name: 'Taster', kurz: 'Taster Öffner', kz: 'S', eig: true, art: 'oeffner', pins: P2, nr: ['11', '12'], paar: [[0, 1]], box: [-52, 0, 16, 60], z: () => [...nc(), ...taste(true)] },
  nothalt: { g: 'Taster', name: 'Not-Halt-Taster', kz: 'S', eig: true, art: 'oeffner', pins: P2, nr: ['11', '12'], paar: [[0, 1]], box: [-58, 0, 16, 60], z: () => [...nc(), str(-46, 29, 4, 29), ['p', bogen(-46, 29, 12, 90, 270)], l(-46, 17, -46, 41)] },
  schalter: { g: 'Taster', name: 'Schalter', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-52, 0, 10, 60], z: () => [...no(), str(-44, 29, -7, 29), p([-50, 20], [-44, 20], [-44, 38], [-38, 38])] },
  motor: { g: 'Verbraucher', name: 'Drehstrommotor', kz: 'M', eig: true, pins: [[0, 0], [40, 0], [80, 0], [100, 60]], nr: ['U1', 'V1', 'W1', 'PE'], box: [-6, 0, 100, 106], z: () => [l(0, 0, 0, 40), l(40, 0, 40, 15), l(80, 0, 80, 40), kreis(40, 60, 45), l(85, 60, 100, 60), t(40, 59, 'M', 20, 'middle', true), t(40, 79, '3 ~', 14, 'middle')] },
  lampe: { g: 'Verbraucher', name: 'Meldeleuchte', kz: 'H', eig: true, pins: P2, nr: ['X1', 'X2'], paar: [[0, 1]], box: [-16, 0, 16, 60], z: () => [l(0, 0, 0, 16), kreis(0, 30, 14), l(-10, 20, 10, 40), l(10, 20, -10, 40), l(0, 44, 0, 60)] },
  ventil: { g: 'Verbraucher', name: 'Magnetventil', kz: 'Y', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-20, 0, 36, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), l(-20, 44, 20, 16), l(0, 44, 0, 60)] },
  trafo: { g: 'Versorgung', name: 'Trafo', kz: 'T', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['1', '2', '3', '4'], box: [-10, 0, 70, 80], z: () => [l(0, 0, 0, 28), l(60, 0, 60, 28), wickl(28, false), l(-4, 41, 64, 41), wickl(54, true), l(0, 54, 0, 80), l(60, 54, 60, 80)] },
  netzteil: { g: 'Versorgung', name: 'Netzteil', kz: 'T', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['L', 'N', '+', '−'], box: [-20, 0, 80, 80], z: () => [l(0, 0, 0, 14), l(60, 0, 60, 14), r(-20, 14, 100, 52), l(-20, 66, 80, 14), t(6, 34, '~', 16, 'middle'), t(56, 58, '=', 16, 'middle'), l(0, 66, 0, 80), l(60, 66, 60, 80)] },
  gleichrichter: { g: 'Versorgung', name: 'Gleichrichter', kz: 'V', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['~', '~', '+', '−'], box: [-20, 0, 80, 80], z: () => [l(0, 0, 0, 14), l(60, 0, 60, 14), r(-20, 14, 100, 52), l(10, 40, 50, 40), ['f', [[22, 31], [22, 49], [37, 40]]], l(37, 30, 37, 50), l(0, 66, 0, 80), l(60, 66, 60, 80)] },
  geraet: { g: 'Versorgung', name: 'Gerät', kurz: 'Gerät (Kasten)', kz: 'A', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['1', '2', '3', '4'], box: [-20, 0, 80, 80], z: () => [l(0, 0, 0, 14), l(60, 0, 60, 14), r(-20, 14, 100, 52), l(0, 66, 0, 80), l(60, 66, 60, 80)] }
};
export const def = e => Object.hasOwn(ZEICHEN, e?.t) ? ZEICHEN[e.t] : null;
export const pins = e => (def(e)?.pins || []).map(([x, y]) => [e.x + x, e.y + y]);
const gleich = (a, b) => a[0] === b[0] && a[1] === b[1];
export function weg(w) { const k = w.v ? [w.a[0], w.b[1]] : [w.b[0], w.a[1]]; return [w.a, k, w.b].filter((q, i, l) => !i || !gleich(q, l[i - 1])); }
const strecken = w => { const q = weg(w); return q.slice(1).map((b, i) => [q[i], b]); };
const auf = (q, [a, b]) => a[0] === b[0] ? q[0] === a[0] && q[1] >= Math.min(a[1], b[1]) && q[1] <= Math.max(a[1], b[1]) : a[1] === b[1] && q[1] === a[1] && q[0] >= Math.min(a[0], b[0]) && q[0] <= Math.max(a[0], b[0]);

// Verbindungspunkte: wo sich mindestens drei Wege treffen und einer davon dort endet
export function knoten(bl) {
  const st = bl.leit.flatMap(strecken), z = new Map(), pi = bl.teile.filter(e => def(e)).flatMap(pins);
  for (const q of bl.leit.flatMap(w => [w.a, w.b])) { const k = q.join(); if (z.has(k)) continue; let n = pi.filter(x => gleich(x, q)).length; for (const s of st) if (auf(q, s)) n += gleich(q, s[0]) || gleich(q, s[1]) ? 1 : 2; z.set(k, [q, n]); }
  const kl = bl.teile.filter(e => e.t === 'klemme' || e.t === 'potenzial').map(e => [e.x, e.y]);
  return [...z.values()].filter(([q, n]) => n > 2 && !kl.some(p => gleich(p, q))).map(([q]) => q);
}
// Setzt man ein Zeichen auf eine durchgehende Leitung, wird sie dazwischen aufgetrennt
export function trenneLeitung(bl, e) {
  for (const [i, j] of def(e)?.paar || []) { const [a, b] = [pins(e)[i], pins(e)[j]];
    bl.leit = bl.leit.flatMap(w => { const st = strecken(w), k = st.findIndex(s => s[0][0] === s[1][0] && auf(a, s) && auf(b, s)); if (k < 0) return [w];
      const [s, z] = st[k], runter = s[1] < z[1]; return [...st.slice(0, k), [s, runter ? a : b], [runter ? b : a, z], ...st.slice(k + 1)].filter(([u, v]) => !gleich(u, v)).map(([u, v]) => ({ a: [...u], b: [...v], v: false })); }); }
}
// Verschiebt ein Zeichen, angeschlossene Leitungsenden gehen mit
export function verschiebe(bl, e, dx, dy) { const vor = pins(e); e.x += dx; e.y += dy; for (const w of bl.leit) for (const k of ['a', 'b']) if (vor.some(q => gleich(q, w[k]))) w[k] = [w[k][0] + dx, w[k][1] + dy]; }

// ---------- Ausgabe ----------
const zahl = x => Number.isFinite(Number(x)) ? Number(x) : 0;
export function formen(e, bl) {
  const d = def(e); if (!d) return []; const x = zahl(e.x), y = zahl(e.y), f = [...d.z()], [x0, y0, , y1] = d.box, m = (y0 + y1) / 2, // Klemmen in einer Reihe: der Name der Leiste steht nur einmal links
    reihe = e.t === 'klemme' && bl?.teile.some(o => o !== e && o.t === 'klemme' && o.n === e.n && o.y === e.y && o.x < e.x && e.x - o.x <= 80), name = reihe ? '' : e.n; if (e.t === 'klemme' && e.a?.[0]) f.push(t(9, -5, e.a[0], 11));
  if (name) f.push(t(x0 - 6, m + (e.b ? 0 : 5), name, 14, 'end', true)); if (e.b) f.push(t(x0 - 6, m + 14, e.b, 10, 'end'));
  if (e.t !== 'klemme') d.pins.forEach(([px, py], i) => { const s = e.a?.[i]; if (s) f.push(t(px + 5, py === 0 ? py + 11 : e.t === 'motor' ? py - 5 : py - 3, s, 10)); });
  return f.map(q => q[0] === 'p' || q[0] === 'f' ? [q[0], q[1].map(([a, b]) => [a + x, b + y])] : q[0] === 't' || q[0] === 'r' ? [q[0], q[1] + x, q[2] + y, ...q.slice(3)] : [q[0], q[1] + x, q[2] + y, q[3] + x, q[4] + y]);
}
// Rahmen mit Pfadnummern und Schriftfeld
export function rahmen(z, i, name) {
  const f = [['r', 20, 20, 1148, 800], l(20, 36, 1168, 36), r(20, 768, 1148, 52), ...[640, 860, 1020].map(x => l(x, 768, x, 820)), t(32, 790, name, 15, 'start', true), t(32, 808, z.zusatz || '', 11), t(652, 799, z.blaetter[i].name || '', 13, 'start', true), t(872, 799, z.datum || '', 12), t(1032, 799, `Blatt ${i + 1} von ${z.blaetter.length}`, 13, 'start', true)];
  for (let k = 0; k < 10; k++) { const x = 20 + 114.8 * k; if (k) f.push(l(x, 20, x, 36)); f.push(t(x + 57, 33, String(k + 1), 11, 'middle')); } return f;
}
const n1 = x => Math.round(zahl(x) * 10) / 10;
export const svg = f => f.map(q => q[0] === 't' ? `<text x="${n1(q[1])}" y="${n1(q[2])}" font-size="${n1(q[4])}" text-anchor="${q[5]}"${q[6] ? ' font-weight="700"' : ''}>${esc(q[3])}</text>` : q[0] === 'r' ? `<rect x="${n1(q[1])}" y="${n1(q[2])}" width="${n1(q[3])}" height="${n1(q[4])}"/>` : q[0] === 'p' ? `<polyline points="${q[1].map(a => a.map(n1).join()).join(' ')}"/>` : q[0] === 'f' ? `<polygon points="${q[1].map(a => a.map(n1).join()).join(' ')}"/>` : `<line x1="${n1(q[1])}" y1="${n1(q[2])}" x2="${n1(q[3])}" y2="${n1(q[4])}"${q[0] === 'd' ? ' stroke-dasharray="6 4"' : ''}/>`).join('');
export const mini = k => { const [a, b, c, d] = ZEICHEN[k].box; return h`<svg class="mini" viewBox="${a - 6} ${b - 6} ${c - a + 12} ${d - b + 12}" aria-hidden="true">${roh(svg(ZEICHEN[k].z()))}</svg>`; };
export function zeichnungPdf(z, name) {
  const d = new Pdf(name, true), s = d.B / B, u = f => { for (const q of f) { if (q[0] === 't') { const g = q[4] * s, b = breite(q[3], g, q[6]); d.text(q[1] * s - (q[5] === 'end' ? b : q[5] === 'middle' ? b / 2 : 0), q[2] * s, q[3], g, { fett: q[6] }); } else if (q[0] === 'r') d.kasten(q[1] * s, q[2] * s, q[3] * s, q[4] * s, 1.1); else if (q[0] === 'p') d.zug(q[1].map(a => a.map(x => x * s)), 1.1); else if (q[0] === 'f') d.flaeche(q[1].map(a => a.map(x => x * s))); else d.linie(q[1] * s, q[2] * s, q[3] * s, q[4] * s, 1.1, q[0] === 'd'); } };
  z.blaetter.forEach((bl, i) => { if (i) d.neueSeite(); u(rahmen(z, i, name)); for (const w of bl.leit) u([['p', weg(w)]]); u(knoten(bl).map(([x, y]) => punkt(x, y))); for (const e of bl.teile) u(formen(e, bl)); for (const x of bl.texte) u([t(x.x, x.y, x.s, x.g || 14)]); });
  return d.blob();
}

// ---------- Auswertung ----------
const KENN = /^-?\d{0,3}[A-Z]{1,3}\d/;
// Potenzial je Anschlusspunkt: alles, was über Leitungen direkt mit einem Potenzial verbunden ist
function potenziale(bl) {
  const st = bl.leit.map(strecken), pot = new Map(); for (const e of bl.teile.filter(x => x.t === 'potenzial' && x.n)) { const offen = [[e.x, e.y]], da = new Set(); while (offen.length) { const q = offen.pop(), k = q.join(); if (da.has(k)) continue; da.add(k); pot.set(k, e.n); bl.leit.forEach((w, i) => { if (st[i].some(s => auf(q, s))) { offen.push(w.a, w.b); for (const v of bl.leit) for (const p of [v.a, v.b]) if (st[i].some(s => auf(p, s))) offen.push(p); for (const x of bl.teile) if (x.t === 'klemme' && st[i].some(s => auf([x.x, x.y], s))) offen.push([x.x, x.y]); } }); } } return pot;
}
export function ausZeichnung(z) {
  const teile = new Map(), kl = new Map();
  z.blaetter.forEach((bl, i) => { const pot = potenziale(bl);
    for (const e of bl.teile) { const d = def(e), n = String(e.n || '').trim(); if (!d?.kz || !KENN.test(n)) continue; const bmk = n.startsWith('-') ? n : '-' + n;
      if (e.t === 'klemme') { const nr = String(e.a?.[0] || '').trim(); if (nr && !kl.has(bmk + ':' + nr)) kl.set(bmk + ':' + nr, { leiste: bmk, nr, potenzial: pot.get([e.x, e.y].join()) || '', sicher: true, seiten: [i + 1] }); continue; }
      const b = teile.get(bmk) || { bmk, name: '', rang: -1, artikel: '', menge: 1, kontakte: [], sicher: true, seiten: [] }, rang = (d.eig ? 2 : 0) + (e.b ? 1 : 0); if (rang > b.rang) { b.rang = rang; b.name = d.eig ? [d.name, e.b].filter(Boolean).join(' ') : e.b || ''; }
      for (const [p, q] of d.paar || []) { const u = [e.a?.[p], e.a?.[q]]; if (u.every(x => /^(\d{1,2}|A[12])$/.test(x || '')) && !b.kontakte.includes(u.join('-'))) b.kontakte.push(u.join('-')); } if (!b.seiten.includes(i + 1)) b.seiten.push(i + 1); teile.set(bmk, b); } });
  return { bauteile: [...teile.values()].map(({ rang, ...b }) => ({ ...b, name: b.name || 'Bauteil (vermutet)', vermutet: !b.name })).sort((a, b) => a.bmk.localeCompare(b.bmk, 'de', { numeric: true })), klemmen: [...kl.values()].sort((a, b) => (a.leiste + a.nr).localeCompare(b.leiste + b.nr, 'de', { numeric: true })), kabel: [] };
}
// Einfache Kontrolle der Zeichnung. Sagt nichts darüber, ob die Schaltung richtig funktioniert.
export function kontrolle(z) {
  const m = [], spule = new Set(), kon = new Map(), haupt = new Map();
  z.blaetter.forEach((bl, i) => { const wo = `Blatt ${i + 1}`, st = bl.leit.flatMap(strecken), alle = bl.teile.filter(def);
    for (const e of alle) { const d = def(e), n = e.n || '', w = n || d.name; if (d.kz && !n) m.push(`${wo}: ${d.name} hat kein Kennzeichen.`);
      const offen = pins(e).filter((q, k) => !(e.t === 'motor' && k === 3) && !st.some(s => auf(q, s)) && !alle.some(o => o !== e && pins(o).some(p => gleich(p, q)))).length; if (offen) m.push(`${wo}: ${w} hat ${offen === 1 ? 'einen offenen Anschluss' : offen + ' offene Anschlüsse'}.`);
      if (e.t === 'motor' && !st.some(s => auf(pins(e)[3], s)) && !alle.some(o => o !== e && pins(o).some(p => gleich(p, pins(e)[3])))) m.push(`${wo}: ${w} hat keinen Schutzleiter.`);
      if (!n || !d.kz) continue; if (['spule', 'spulev'].includes(e.t)) { if (spule.has(n)) m.push(`${wo}: Die Spule ${n} gibt es doppelt.`); spule.add(n); }
      if (d.eig && !['tasters', 'tastero', 'nothalt', 'schalter'].includes(e.t)) { if (haupt.has(n) && !spule.has(n)) m.push(`${wo}: Das Kennzeichen ${n} ist doppelt vergeben.`); haupt.set(n, 1); }
      if (e.t === 'klemme') { const k = `${n}:${e.a?.[0]}`; kon.set(k, (kon.get(k) || 0) + 1); if (kon.get(k) === 2) m.push(`${wo}: Die Klemme ${k} gibt es doppelt.`); continue; }
      for (const [a, b] of d.paar || []) { const u = `${e.a?.[a] || ''}-${e.a?.[b] || ''}`; if (u === '-') continue; const k = n + ' ' + u; kon.set(k, (kon.get(k) || 0) + 1); if (kon.get(k) === 2) m.push(`${wo}: Der Kontakt ${u} von ${n} ist doppelt verwendet.`);
        const x = Number(e.a?.[a]) % 10; if (d.art && x && (d.art === 'oeffner' ? ![1, 5].includes(x) : ![3, 7].includes(x))) m.push(`${wo}: ${n} ${u} ist als ${d.art === 'oeffner' ? 'Öffner' : 'Schließer'} gezeichnet, die Nummer passt üblicherweise nicht dazu.`); } } });
  z.blaetter.forEach((bl, i) => { for (const e of bl.teile) if (['schliesser', 'oeffner', 'haupt3', 'schliesserv', 'oeffnerv'].includes(e.t) && e.n && !spule.has(e.n)) { m.push(`Blatt ${i + 1}: Zu ${e.n} ist keine Spule gezeichnet.`); spule.add(e.n); } });
  return m;
}

// ---------- Neue Zeichen vorbelegen ----------
export function beschrifte(z, e, zuletzt) {
  const d = def(e), alle = z.blaetter.flatMap(b => b.teile).filter(x => x !== e && def(x)); if (!d) return e; e.a = [...(d.nr || [])];
  if (e.t === 'potenzial') { const f = ['L1', 'L2', 'L3', 'N', 'PE', '+24 V', '0 V'], da = alle.filter(x => x.t === 'potenzial').map(x => x.n); e.n = f.find(x => !da.includes(x)) || 'L1'; return e; } if (!d.kz) return e;
  if (e.t === 'klemme') { e.n = alle.filter(x => x.t === 'klemme').at(-1)?.n || '-X1'; const nr = alle.filter(x => x.t === 'klemme' && x.n === e.n).map(x => parseInt(x.a?.[0], 10) || 0); e.a = [String(Math.max(0, ...nr) + 1)]; return e; }
  if (d.folgt) { const s = alle.filter(x => x.t === d.folgt); e.n = (zuletzt && s.some(x => x.n === zuletzt) ? zuletzt : s.at(-1)?.n) || `-${d.kz}1`; } else { const re = new RegExp(`^-${d.kz}(\\d+)$`), nr = alle.map(x => Number(re.exec(x.n || '')?.[1] || 0)); e.n = `-${d.kz}${Math.max(0, ...nr) + 1}`; }
  if (d.zi) { const da = new Set(alle.filter(x => x.n === e.n).flatMap(x => x.a || []).filter(x => /^\d\d$/.test(x)).map(x => x[0])); let o = 1; while (da.has(String(o)) && o < 9) o++; e.a = [o + d.zi[0], o + d.zi[1]]; }
  return e;
}
export const leeresBlatt = name => ({ name, teile: [], leit: [], texte: [] });
export function vorlageMotor() {
  const w = (a, b, v = false) => ({ a, b, v }), e = (t, x, y, n, a, b) => ({ t, x, y, n, ...(b ? { b } : {}), a: a || [...(ZEICHEN[t].nr || [])] });
  const h3 = leeresBlatt('Hauptstromkreis'), s = leeresBlatt('Steuerstromkreis');
  ['L1', 'L2', 'L3'].forEach((n, i) => { h3.teile.push(e('potenzial', 100, 80 + i * 20, n, [])); h3.leit.push(w([100, 80 + i * 20], [300 + i * 40, 160]), w([300 + i * 40, 220], [300 + i * 40, 260]), w([300 + i * 40, 320], [300 + i * 40, 360]), w([300 + i * 40, 420], [300 + i * 40, 480]), w([300 + i * 40, 480], [300 + i * 40, 540])); h3.teile.push(e('klemme', 300 + i * 40, 480, '-X1', [String(i + 1)])); });
  h3.teile.push(e('sicherung3', 300, 160, '-F1'), e('haupt3', 300, 260, '-K1'), e('ueberlast3', 300, 360, '-F2'), e('motor', 300, 540, '-M1'), e('potenzial', 100, 700, 'PE', [])); h3.leit.push(w([100, 700], [400, 600]));
  s.teile.push(e('potenzial', 120, 80, '+24 V', []), e('sicherung1', 120, 100, '-F3'), e('ueberlastk', 120, 180, '-F2'), e('tastero', 320, 280, '-S1', null, 'Aus'), e('tasters', 320, 380, '-S2', null, 'Ein'), e('schliesser', 440, 380, '-K1'), e('spule', 320, 540, '-K1'), e('potenzial', 120, 700, '0 V', []));
  s.leit.push(w([120, 80], [120, 100]), w([120, 160], [120, 180]), w([120, 240], [320, 280]), w([320, 340], [320, 380]), w([320, 360], [440, 380]), w([320, 440], [320, 540]), w([440, 440], [320, 480], true), w([120, 700], [320, 600]));
  return [h3, s];
}
