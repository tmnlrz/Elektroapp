// Simulation eines gezeichneten Schaltplans: rechnet Spannungen und Ströme in einem Widerstandsnetz aus.
// Vereinfacht: feste Ersatzwiderstände, keine Anlaufströme, keine Leitungslängen, keine Schaltzeiten. Zum Verstehen, nicht zum Auslegen.
// Spannungen sind Dreiergruppen [Realteil, Imaginärteil, Gleichanteil], damit Wechsel-, Dreh- und Gleichstrom zusammen gehen.
import { def, pins, weg, SPULEN, normiere, ueberbrueckt } from './schaltzeichen.js';
import { fmt } from './calc.js';

const W3 = Math.sqrt(3) / 2, G_DRAHT = 100, G_LECK = 1e-8, KURZ = 100, FLUSS = 1e-4;
const AC = { L1: [230, 0, 0], L2: [-115, -230 * W3, 0], L3: [-115, 230 * W3, 0] }, NULL = [0, 0, 0];
const betrag = v => Math.hypot(v[0], v[1], v[2]), minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
// Name eines Potenzials in eine Spannung übersetzen
export function spannungVon(name) {
  const n = String(name || '').trim().toUpperCase().replace(',', '.'); let m;
  if ((m = /^([123])?L([123])$/.exec(n))) return AC['L' + m[2]]; if (n === 'L') return AC.L1; if (/^(\d?N|PE|PEN|0 ?V|M|L-|GND|\d?M|-)$/.test(n)) return NULL; if (n === 'L+' || n === '+') return [0, 0, 24];
  if ((m = /^L?\+?\s*(\d+(?:\.\d+)?)\s*V?\s*(DC|=)?$/.exec(n))) { const u = Number(m[1]); return u >= 100 && !m[2] && !n.includes('+') ? [u, 0, 0] : [0, 0, u]; } if ((m = /^(\d+(?:\.\d+)?)\s*V?\s*(AC|~)$/.exec(n))) return [Number(m[1]), 0, 0]; return null;
}
const EIN = { ein230: ['L1', 'N', 'PE'], ein400: ['L1', 'L2', 'L3', 'N', 'PE'], dc24: ['+24 V', '0 V'] };
const TASTER = ['tasters', 'tastero'], RAST = ['nothalt', 'schalter', 'schluessel', 'ends', 'endo', 'druck', 'thermostat', 'schwimmer', 'naeherung', 'licht'], SCHUTZ = ['sicherung1', 'sicherung3', 'ls1', 'ls2', 'ls3', 'ls4', 'fils', 'mss3', 'fi2', 'fi4', 'haupts3'], AUSLOESER = ['sicherung1', 'sicherung3', 'ls1', 'ls2', 'ls3', 'ls4', 'fils', 'mss3'];
const LAST = { lampe: 1000, hupe: 1000, heizung: 200, ventil: 800, widerstand: 1000, drossel: 500 };
export const bedienbar = t => TASTER.includes(t) ? 'taster' : RAST.includes(t) ? 'rast' : SCHUTZ.includes(t) ? 'schutz' : t === 'ueberlast3' ? 'ausloesen' : t === 'spsa' ? 'sps' : '';

// Fehlersuche: spielt die Schaltung durch und meldet, was sicher nicht gehen kann. Einträge: { text, blatt, i }
export function pruefeSchaltung(z) {
  const m = [], neu = () => { const s = new Simulation(z); s.tick(); return s; }; let s; try { s = neu(); } catch (x) { return [{ text: x.message, blatt: 0 }]; } const ort = x => ({ blatt: x.i, i: z.blaetter[x.i].teile.indexOf(x.e) });
  for (const x of ueberbrueckt(z)) m.push({ text: x.text, blatt: x.blatt, i: x.i });
  if (!s.netz().fest.size) return [...m,{ text: 'Es gibt keine Einspeisung. Ohne sie bekommt nichts Spannung, zum Beispiel „Einspeisung 230 V“ oder ein Potenzial L1 und N setzen.', blatt: 0 }];
  for (const n of s.unbekannt) { const x = s.teile.find(q => q.e.t === 'potenzial' && q.e.n === n); m.push({ text: `Das Potenzial „${n}“ kennt die App nicht, es hat keine Spannung.`, ...ort(x) }); }
  const kurz = q => q.kurz || q.meld.find(y => /Kurzschluss|FI|an ihm vorbei/.test(y.t))?.t, wo = q => { const x = q.k.find(y => y.x && betrag(y.I || NULL) > KURZ)?.x || q.teile.find(y => q.aus[y.e.n]); return x ? { blatt: x.i, i: z.blaetter[x.i].teile.indexOf(x.e) } : { blatt: 0 }; }, sofort = kurz(s); if (sofort) m.push({ text: `Sofort beim Einschalten: ${sofort}`, ...wo(s) });
  for (const x of s.verbraucher()) { if (s.zustand(x.e).an) continue; const w = s.kurz ? { art: '' } : s.warum(x); if (['keinWeg', 'gleich'].includes(w.art)) m.push({ text: `${x.e.n || def(x.e).name}: ${w.text}`, ...ort(x) }); const v = s.zustand(x.e); if (v.warn && v.text) m.push({ text: `${x.e.n || def(x.e).name}: ${v.text}`, ...ort(x) }); }
  // Alle Bedienteile einzeln und in Folge drücken, dabei auf Kurzschlüsse achten (zum Beispiel fehlende Verriegelung)
  if (!sofort) { const b = [...new Map(s.teile.filter(x => ['taster', 'rast'].includes(bedienbar(x.e.t)) && x.e.n).map(x => [x.e.n, x.e])).values()].slice(0, 7), da = new Set(), tipp = (q, n) => { const e = q.teile.find(x => x.e.n === n && bedienbar(x.e.t)).e; q.bediene(e, true); q.tick(0.1); const k = kurz(q); q.bediene(e, false); q.tick(0.1); return k || kurz(q); };
    for (const a of b) { const q = neu(), k = tipp(q, a.n); if (k) { da.add(a.n); m.push({ text: `Wenn ${a.n} betätigt wird: ${k}`, ...wo(q) }); } } for (const a of b) for (const c of b) { if (a === c || da.has(a.n) || da.has(c.n) || da.has([a.n, c.n].sort().join())) continue; const q = neu(); tipp(q, a.n); const k = tipp(q, c.n); if (k) { da.add([a.n, c.n].sort().join()); m.push({ text: `Wenn zuerst ${a.n} und dann ${c.n} betätigt wird: ${k} Fehlt eine Verriegelung?`, ...wo(q) }); } } }
  return m;
}

export class Simulation {
  constructor(z) {
    normiere(z); this.z = z; this.t = 0; this.bet = {}; this.aus = {}; this.rel = {}; this.akt = new Map(); this.sps = new Map(); this.meld = []; this.kurz = ''; this.unbekannt = new Set();
    this.punkt = new Map(); this.n = 0; this.draht = []; this.teile = []; this.name = [];
    const kn = (i, q) => { const k = i + '|' + q[0] + ',' + q[1]; if (!this.punkt.has(k)) this.punkt.set(k, this.n++); return this.punkt.get(k); };
    z.blaetter.forEach((bl, i) => {
      for (const e of bl.teile) if (def(e)) this.teile.push({ e, i, id: `${i}/${bl.teile.indexOf(e)}`, p: pins(e).map(q => kn(i, q)) }); for (const w of bl.leit) { kn(i, w.a); kn(i, w.b); }
      const alle = [...new Map([...bl.teile.filter(e => def(e)).flatMap(pins), ...bl.leit.flatMap(w => [w.a, w.b])].map(q => [q.join(), q])).values()];
      bl.leit.forEach((w, wi) => { const q = weg(w); let von = w.a, zug = [w.a]; for (let s = 1; s < q.length; s++) { const [a, b] = [q[s - 1], q[s]], len = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]);
        const drauf = alle.map(x => [(x[0] - a[0]) * dx + (x[1] - a[1]) * dy, x]).filter(([d, x]) => d > 0 && d <= len && x[0] === a[0] + dx * d && x[1] === a[1] + dy * d).sort((x, y) => x[0] - y[0]);
        for (const [, x] of drauf) { zug.push(x); this.draht.push({ a: kn(i, von), b: kn(i, x), i, wi, zug, I: NULL }); von = x; zug = [x]; } if (zug.at(-1) !== b && zug.at(-1).join() !== b.join()) zug.push(b); } });
    });
    // Gleiche Klemme oder gleicher Verweis auf mehreren Blättern ist derselbe Punkt
    this.gleich = []; const g = new Map(); for (const x of this.teile) { const k = x.e.t === 'klemme' && x.e.n ? `k${x.e.n}:${x.e.a?.[0]}` : x.e.t === 'verweis' && x.e.n && !/^blatt/i.test(x.e.n) ? 'v' + x.e.n : x.e.t === 'potenzial' && x.e.n && !spannungVon(x.e.n) ? 'p' + x.e.n : null; if (!k) continue; if (x.e.t === 'potenzial') this.unbekannt.add(x.e.n); if (g.has(k)) this.gleich.push([g.get(k), x.p[0]]); else g.set(k, x.p[0]); }
    for (const x of this.teile) { if (x.e.t === 'motor') x.stern = this.n++; if (SPULEN.includes(x.e.t)) this.rel[x.e.n] ||= { an: false, out: false, seit: 0, t: x.e.t, zeit: Number(x.e.z) > 0 ? Number(x.e.z) : 5 }; }
    // Klemmen, die L1, L2, L3, N oder PE heißen, gelten als Einspeisung, wenn sie sonst von keiner Einspeisung erreicht werden,
    // auch nicht über Kontakte. Eine Abgangsklemme hinter einem Schütz speist damit keine Spannung ins Netz zurück.
    const PN = n => { const k = String(n || '').trim().toUpperCase(); return k === 'L' ? 'L1' : ['L1', 'L2', 'L3', 'N', 'PE'].includes(k) ? k : ''; }; this.klemmQ = new Map();
    const nach = new Map(), rein = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) (nach.get(p) || nach.set(p, []).get(p)).push(q); }, erreicht = new Set(), lauf = p => { const o = [p]; while (o.length) { const q = o.pop(); if (erreicht.has(q)) continue; erreicht.add(q); o.push(...(nach.get(q) || [])); } };
    for (const d of this.draht) rein(d.a, d.b); for (const [a, b] of this.gleich) rein(a, b);
    for (const x of this.teile) { const t = x.e.t; if (SPULEN.includes(t) || LAST[t]) continue; for (const [a, b] of t === 'sanft' ? [[0, 3], [1, 4], [2, 5]] : ['fi2', 'fils', 'ls2'].includes(t) ? [[0, 1], [2, 3]] : ['fi4', 'ls4'].includes(t) ? [[0, 1], [2, 3], [4, 5], [6, 7]] : ['amperemeter', 'stromwandler'].includes(t) ? [[0, 1]] : def(x.e).paar || []) rein(x.p[a], x.p[b]); }
    for (const x of this.teile) { const t = x.e.t; if (t === 'potenzial' ? spannungVon(x.e.n) : t === 'erde' || EIN[t] || t === 'batterie') x.p.forEach(lauf); else if (['trafo', 'netzteil', 'gleichrichter'].includes(t)) x.p.slice(2).forEach(lauf); else if (t === 'fu') x.p.slice(3, 6).forEach(lauf); }
    for (const x of this.teile) { const k = x.e.t === 'klemme' ? PN(x.e.a?.[0]) : ''; if (!k || erreicht.has(x.p[0]) || !this.draht.some(d => d.a === x.p[0] || d.b === x.p[0])) continue; this.klemmQ.set(x.e, k); lauf(x.p[0]); }
    if (this.n > 900) throw new Error('Der Plan ist für die Simulation zu groß.');
  }
  // Schaltzustand: betätigt im Sinn von "anders als gezeichnet"
  betaetigt(e) {
    const r = this.rel[e.n], d = def(e), t = e.t; if (SCHUTZ.includes(t)) return !this.aus[e.n || this.schluessel(e)]; if (t === 'ueberlastk') return !!this.aus[e.n]; if (r && d?.kz === 'S') return ['spuleb', 'spules'].includes(r.t) ? r.out : r.an; if (TASTER.includes(t) || RAST.includes(t)) return !!this.bet[e.n || this.schluessel(e)];
    if (d?.folgt && r) return /[vr]$/.test(t) && t !== 'wechsler' ? r.out : ['spuleb', 'spules'].includes(r.t) ? r.out : r.an; return !!(d?.folgt && e.n && this.bet[e.n]); // Kontakt mit dem Namen eines Tasters schaltet mit ihm
  }
  schluessel(e) { return '#' + this.teile.find(x => x.e === e)?.id; }
  bediene(e, an) { const k = e.n || this.schluessel(e), b = bedienbar(e.t); if (b === 'taster') this.bet[k] = an; else if (!an) return; else if (b === 'rast') this.bet[k] = !this.bet[k]; else if (b === 'schutz' || b === 'ausloesen') { this.aus[k] = !this.aus[k]; this.kurz = ''; } this.stabil = false; }
  schalteSps(e, i) { const s = this.sps.get(e) || []; s[i] = !s[i]; this.sps.set(e, s); this.stabil = false; }

  netz() {
    const k = [], fest = new Map(), leit = (x, a, b, G = G_DRAHT, rolle = '') => k.push({ x, a: x ? x.p[a] : a, b: x ? x.p[b] ?? b : b, G, rolle, pol: a }), quelle = (p, u, name) => { const v = fest.get(p); if (v && betrag(minus(v.u, u)) > 1) this.doppelt = [v.name, name]; if (!v) fest.set(p, { u, name }); };
    this.doppelt = null; for (const d of this.draht) k.push({ d, a: d.a, b: d.b, G: G_DRAHT }); for (const [a, b] of this.gleich) k.push({ a, b, G: G_DRAHT });
    for (const x of this.teile) { const e = x.e, t = e.t, bt = this.betaetigt(e), akt = this.akt.get(e), d = def(e), last = (a, b, R) => k.push({ x, a: x.p[a], b: x.p[b], G: 1 / R, rolle: 'last', pol: a });
      if (t === 'potenzial') { const u = spannungVon(e.n); if (u) quelle(x.p[0], u, e.n); } else if (this.klemmQ.has(e)) quelle(x.p[0], spannungVon(this.klemmQ.get(e)), this.klemmQ.get(e)); else if (t === 'erde') quelle(x.p[0], NULL, 'PE'); else if (EIN[t]) EIN[t].forEach((n, i) => quelle(x.p[i], spannungVon(n), n)); else if (t === 'batterie') { quelle(x.p[0], [0, 0, Number(e.u) || 24], `${e.n || 'Batterie'} +`); quelle(x.p[1], NULL, `${e.n || 'Batterie'} −`); }
      else if (SPULEN.includes(t)) last(0, 1, 1000); else if (LAST[t]) last(0, 1, LAST[t]);
      else if (['schliesser', 'haupt1', 'schliesserv', 'schliesserr', 'tasters', 'schalter', 'schluessel', 'ends', 'druck', 'schwimmer', 'sicherung1', 'ls1'].includes(t)) { if (bt) leit(x, 0, 1); } else if (['oeffner', 'oeffnerv', 'oeffnerr', 'tastero', 'nothalt', 'endo', 'thermostat', 'ueberlastk'].includes(t)) { if (!bt) leit(x, 0, 1); }
      else if (t === 'wechsler') leit(x, 0, bt ? 2 : 1); else if (['haupt3', 'sicherung3', 'ls2', 'ls3', 'ls4', 'fils', 'mss3', 'fi2', 'fi4', 'haupts3'].includes(t)) { if (bt) for (let i = 0; i < d.pins.length; i += 2) leit(x, i, i + 1); } else if (t === 'ueberlast3') for (let i = 0; i < 6; i += 2) leit(x, i, i + 1);
      else if (t === 'amperemeter' || t === 'stromwandler') leit(x, 0, 1); else if (t === 'voltmeter') last(0, 1, 1e7); else if (t === 'motor') for (let i = 0; i < 3; i++) k.push({ x, a: x.p[i], b: x.stern, G: 0.01, rolle: 'last', pol: i }); else if (t === 'motor6') { last(0, 4, 100); last(1, 5, 100); last(2, 3, 100); } else if (t === 'motor1' || t === 'motorg') last(0, 1, 100);
      else if (t === 'halbleiter') { last(0, 1, 2000); if (akt) leit(x, 2, 3); } else if (t === 'naeherung' || t === 'licht') { last(0, 1, 5000); if (akt && bt) leit(x, 0, 2); } else if (t === 'diode' || t === 'led') { if (akt) t === 'led' ? last(0, 1, 1000) : leit(x, 0, 1); }
      else if (['trafo', 'netzteil', 'gleichrichter'].includes(t)) { last(0, 1, 500); if (akt) { const U = t === 'gleichrichter' ? akt : Number(e.u) || 24; quelle(x.p[2], t === 'trafo' ? [U, 0, 0] : [0, 0, U], `${e.n || d.name} Ausgang`); quelle(x.p[3], NULL, `${e.n || d.name} Ausgang`); } }
      else if (t === 'fu') { last(0, 1, 500); last(1, 2, 500); last(2, 0, 500); if (akt) ['L1', 'L2', 'L3'].forEach((n, i) => quelle(x.p[3 + i], AC[n], `${e.n || d.name} Ausgang`)); } else if (t === 'sanft') { for (let i = 0; i < 3; i++) leit(x, i, i + 3); }
      else if (t === 'spse') x.p.forEach(p => k.push({ x, a: p, b: -1, G: 1 / 5000, rolle: 'last' })); else if (t === 'spsa') { const s = this.sps.get(e) || []; x.p.forEach((p, i) => { if (s[i]) quelle(p, [0, 0, 24], `${e.n || 'SPS'} ${e.a?.[i] || ''}`); }); }
    }
    return { k, fest };
  }
  loese() {
    const { k, fest } = this.netz(), n = this.n, V = Array.from({ length: n }, () => NULL); for (const [p, q] of fest) V[p] = q.u; const frei = []; for (let i = 0; i < n; i++) if (!fest.has(i)) frei.push(i);
    const pos = new Int32Array(n).fill(-1), m = frei.length; frei.forEach((p, i) => { pos[p] = i; }); const A = Array.from({ length: m }, () => new Float64Array(m + 3)); for (let i = 0; i < m; i++) A[i][i] = G_LECK;
    for (const q of k) for (const [a, b] of [[q.a, q.b], [q.b, q.a]]) { const i = a < 0 ? -1 : pos[a]; if (i < 0) continue; A[i][i] += q.G; if (b < 0) continue; if (pos[b] >= 0) A[i][pos[b]] -= q.G; else for (let s = 0; s < 3; s++) A[i][m + s] += q.G * V[b][s]; }
    for (let c = 0; c < m; c++) { const Z = A[c]; for (let i = c + 1; i < m; i++) { const f = A[i][c] / Z[c]; if (!f) continue; const Y = A[i]; for (let j = c; j < m + 3; j++) if (Z[j]) Y[j] -= f * Z[j]; } }
    const X = Array.from({ length: m }, () => [0, 0, 0]); for (let i = m - 1; i >= 0; i--) for (let s = 0; s < 3; s++) { let v = A[i][m + s]; for (let j = i + 1; j < m; j++) if (A[i][j]) v -= A[i][j] * X[j][s]; X[i][s] = v / A[i][i]; } frei.forEach((p, i) => { V[p] = X[i]; });
    const strom = new Map(); for (const q of k) { const u = minus(V[q.a], q.b < 0 ? NULL : V[q.b]); q.I = [u[0] * q.G, u[1] * q.G, u[2] * q.G]; if (q.d) q.d.I = q.I; for (const [p, s] of [[q.a, 1], [q.b, -1]]) if (fest.has(p)) { const o = strom.get(p) || [0, 0, 0]; strom.set(p, o.map((x, i) => x + s * q.I[i])); } }
    this.V = V; this.k = k; this.quellen = [...fest].map(([p, q]) => ({ ...q, I: betrag(strom.get(p) || NULL) }));
  }
  U(x, a, b) { return betrag(minus(this.V[x.p[a]], this.V[x.p[b]])); }
  melde(t) { if (this.meld[0]?.t !== t) this.meld.unshift({ t, ts: this.t }); this.meld.length = Math.min(this.meld.length, 6); }
  // Folgen der Rechnung: Schutzgeräte, Spulen, Zeiten, Netzteile. Liefert true, wenn sich etwas geändert hat.
  folge() {
    let neu = false; const setze = (e, w) => { if ((this.akt.get(e) || 0) !== w) { this.akt.set(e, w); neu = true; } };
    const zuviel = this.quellen.filter(q => q.I > KURZ); if (this.doppelt || zuviel.length) { const wer = this.doppelt || [...new Set(zuviel.map(q => q.name))], weg = [...new Set(this.k.filter(q => q.x && AUSLOESER.includes(q.x.e.t) && betrag(q.I) > KURZ).map(q => q.x.e))];
      if (weg.length) { for (const e of weg) this.aus[e.n || this.schluessel(e)] = true; this.melde(`Kurzschluss zwischen ${wer.slice(0, 3).join(' und ')}: ${weg.map(e => e.n || def(e).name).join(', ')} hat ausgelöst.`); return true; } this.kurz = `Kurzschluss zwischen ${wer.slice(0, 3).join(' und ')}. Keine Sicherung im Weg, die Simulation hat angehalten.`; this.melde(this.kurz); return false; }
    for (const x of this.teile) { const e = x.e, t = e.t; if (!['fi2', 'fi4', 'fils'].includes(t)) continue; const s = this.k.filter(q => q.x === x).reduce((a, q) => a.map((v, i) => v + q.I[i]), [0, 0, 0]); if (betrag(s) > 0.02) { this.aus[e.n || this.schluessel(e)] = true; this.melde(`${e.n || 'FI'} hat ausgelöst: Es fließt Strom an ihm vorbei, zum Beispiel über PE.`); return true; } }
    for (const x of this.teile) { const e = x.e, t = e.t;
      if (SPULEN.includes(t)) { const r = this.rel[e.n], u = this.U(x, 0, 1), un = Number(e.u) || 0, an = u >= (un ? un * (r.an ? 0.4 : 0.7) : r.an ? 9 : 15); if (un && u > un * 1.2) this.melde(`${e.n}: ${fmt(u, 3)} V sind zu viel für die Spule (${un} V).`); if (an !== r.an) { r.an = an; r.seit = this.t; neu = true; if (an && t === 'spules') r.out = !r.out; }
        const d = this.t - r.seit + 1e-9, out = t === 'spulev' ? r.an && d >= r.zeit : t === 'spuler' ? r.an || (r.out && d < r.zeit) : t === 'spuleb' ? r.an && Math.floor(d / r.zeit) % 2 === 0 : t === 'spules' ? r.out : r.an; if (out !== r.out) { r.out = out; neu = true; } }
      else if (t === 'halbleiter') setze(e, this.U(x, 0, 1) >= 4 ? 1 : 0); else if (t === 'naeherung' || t === 'licht') setze(e, this.V[x.p[0]][2] - this.V[x.p[1]][2] >= 10 ? 1 : 0); else if (t === 'trafo' || t === 'netzteil') setze(e, this.U(x, 0, 1) >= 90 ? 1 : 0); else if (t === 'gleichrichter') { const u = this.U(x, 0, 1); setze(e, u >= 5 ? Math.round(u) : 0); }
      else if (t === 'fu') setze(e, Math.min(this.U(x, 0, 1), this.U(x, 1, 2), this.U(x, 2, 0)) >= 300 ? 1 : 0); else if (t === 'diode' || t === 'led') { const u = this.V[x.p[0]][2] - this.V[x.p[1]][2]; if (!this.akt.get(e)) setze(e, u > 0.7 ? 1 : 0); else { const q = this.k.find(y => y.x === x); if (q && q.I[2] < -1e-9) setze(e, 0); } } }
    return neu;
  }
  tick(dt = 0) {
    this.t += dt; if (this.kurz) return; const wartet = Object.values(this.rel).some(r => (r.t === 'spulev' && r.an && !r.out) || (r.t === 'spuler' && !r.an && r.out) || (r.t === 'spuleb' && r.an)); if (this.stabil && !wartet) return;
    let i = 0; if (!this.stabil || !this.V) this.loese(); while (i++ < 12) { const neu = this.folge(); if (this.kurz) { this.V = this.V.map(() => NULL); this.draht.forEach(d => { d.I = NULL; }); this.k = []; return; } if (!neu) { this.stabil = true; return; } this.loese(); } this.stabil = false;
  }
  // Zustand eines Teils für die Anzeige: { an, text }
  zustand(e) {
    const x = this.teile.find(q => q.e === e), t = e.t; if (!x || !this.V) return { an: false, text: '' }; const u = (a, b) => this.U(x, a, b), V3 = [0, 1, 2].map(i => this.V[x.p[i]] || NULL);
    if (SPULEN.includes(t)) { const r = this.rel[e.n], d = this.t - r.seit, rest = Math.max(0, r.zeit - d); return { an: r.an, text: t === 'spulev' && r.an && !r.out || t === 'spuler' && !r.an && r.out ? `noch ${fmt(Math.ceil(rest * 10) / 10)} s` : t === 'spules' ? (r.out ? 'ein' : 'aus') : '' }; }
    if (t === 'lampe' || t === 'hupe' || t === 'heizung' || t === 'ventil') { const v = u(0, 1), un = Number(e.u) || 0, an = v >= (un ? un * 0.6 : 15); return { an, text: !an && v > 3 ? 'zu wenig Spannung' : '' }; } if (t === 'led') return { an: !!this.akt.get(e), text: '' };
    if (t === 'voltmeter') return { an: false, text: `${fmt(Math.round(u(0, 1)))} V` }; if (t === 'amperemeter') return { an: this.k.some(q => q.x === x && betrag(q.I) > FLUSS), text: this.k.some(q => q.x === x && betrag(q.I) > FLUSS) ? 'Strom fließt' : 'kein Strom' };
    if (t === 'steckdose' || t === 'motor1') { const v = u(0, 1); return { an: v >= 180, text: t === 'steckdose' ? `${fmt(Math.round(v))} V` : v >= 180 ? 'läuft' : '' }; } if (t === 'motorg') { const v = this.V[x.p[0]][2] - this.V[x.p[1]][2]; return { an: Math.abs(v) >= 10, text: v >= 10 ? 'läuft' : v <= -10 ? 'läuft rückwärts' : '' }; }
    if (t === 'motor' || t === 'motor6') {
      const paar = [[0, 1], [1, 2], [2, 0]], ac = paar.map(([a, b]) => Math.hypot(V3[a][0] - V3[b][0], V3[a][1] - V3[b][1])), dc = Math.max(...paar.map(([a, b]) => Math.abs(V3[a][2] - V3[b][2]))), da = ac.filter(v => v > 150).length; if (dc > 5 && !da) return { an: false, brems: true, text: 'Gleichstrom bremst' }; if (Math.min(...ac) < 330) return { an: false, text: da ? 'Phase fehlt!' : '', warn: !!da };
      const rechts = V3[0][0] * V3[1][1] - V3[0][1] * V3[1][0] < 0; let art = ''; if (t === 'motor6') { const w = [[0, 4], [1, 5], [2, 3]].map(([a, b]) => u(a, b)), lo = Math.min(...w); if (lo < 200) return { an: false, text: Math.max(...w) > 50 ? 'Wicklung falsch verbunden' : 'W2, U2, V2 offen', warn: true }; art = lo > 330 ? ', Dreieck' : ', Stern'; } return { an: true, text: `läuft ${rechts ? 'rechts' : 'links'}${art}` }; }
    if (['trafo', 'netzteil', 'gleichrichter', 'fu', 'naeherung', 'licht', 'halbleiter'].includes(t)) return { an: !!this.akt.get(e), text: '' }; if (t === 'spse') return { an: false, text: x.p.map((p, i) => this.V[p][2] > 15 ? e.a?.[i] : '').filter(Boolean).join(' ') }; if (t === 'spsa') return { an: false, text: (e.a || []).filter((_, i) => this.sps.get(e)?.[i]).join(' ') };
    if (SCHUTZ.includes(t) || t === 'ueberlast3') { const a = this.aus[e.n || this.schluessel(e)]; return { an: false, warn: a, text: a ? (t === 'ueberlast3' ? 'ausgelöst' : 'aus') : '' }; } return { an: false, text: '' };
  }
  // Warum bekommt ein Verbraucher keine Spannung? Sucht den Weg mit den wenigsten offenen Kontakten.
  // Liefert { art: 'offen'|'keinWeg'|'gleich'|'', text }
  warum(x) {
    const nach = new Map(), rein = (a, b, w) => { for (const [p, q] of [[a, b], [b, a]]) { if (!nach.has(p)) nach.set(p, []); nach.get(p).push([q, w]); } }, { k, fest } = this.netz();
    for (const q of k) if (q.rolle !== 'last' && q.b >= 0) rein(q.a, q.b, null);
    for (const y of this.teile) { const e = y.e, d = def(e), t = e.t, zu = (a, b) => k.some(q => q.x === y && q.rolle === '' && ((q.a === y.p[a] && q.b === y.p[b]) || (q.a === y.p[b] && q.b === y.p[a]))); const paare = SPULEN.includes(t) || LAST[t] ? [] : t === 'naeherung' || t === 'licht' ? [[0, 2]] : t === 'halbleiter' ? [[2, 3]] : (d.paar || []); for (const [a, b] of paare) if (!zu(a, b)) rein(y.p[a], y.p[b], `${e.n || d.name}${e.a?.[a] && e.a?.[b] ? ` ${e.a[a]}-${e.a[b]}` : ''}`); }
    const suche = p => { const best = new Map([[p, { n: 0, auf: [] }]]), offen = [[0, p]], ziel = new Map(); while (offen.length) { offen.sort((a, b) => b[0] - a[0]); const [n, q] = offen.pop(), b = best.get(q); if (n > b.n) continue; if (fest.has(q)) { ziel.set(q, b); continue; } for (const [r, w] of nach.get(q) || []) { const m = n + (w ? 1 : 0); if (!best.has(r) || best.get(r).n > m) { best.set(r, { n: m, auf: w ? [...b.auf, w] : b.auf }); offen.push([m, r]); } } } return ziel; };
    const an = ['motor', 'motor6'].includes(x.e.t) ? [0, 1, 2] : [0, 1], z = an.map(i => suche(x.p[i])), kein = an.filter((_, i) => !z[i].size), nr = i => x.e.a?.[i] || i + 1; if (kein.length) return { art: 'keinWeg', text: `${kein.length > 1 ? 'Die Anschlüsse' : 'Der Anschluss'} ${kein.map(nr).join(', ')} ${kein.length > 1 ? 'haben' : 'hat'} keine Verbindung zu einer Einspeisung. Leitung vergessen oder unterbrochen?` };
    let wahl = null; for (const [p, a] of z[0]) for (const [q, b] of z[1]) { if (betrag(minus(fest.get(p).u, fest.get(q).u)) < 3) continue; const n = a.n + b.n; if (!wahl || n < wahl.n) wahl = { n, auf: [...a.auf, ...b.auf] }; } if (!wahl) return { art: 'gleich', text: `Beide Anschlüsse hängen am selben Potenzial (${[...new Set([...z[0].keys(), ...z[1].keys()].map(p => fest.get(p).name))].join(', ')}). So kann keine Spannung anliegen.` };
    if (an.length === 3) { let m = null; for (const [p, a] of z[2]) if (!m || a.n < m.n) m = a; wahl.auf.push(...m.auf); } const auf = [...new Set(wahl.auf)]; return auf.length ? { art: 'offen', text: `offen ist ${auf.join(', ')}` } : { art: '', text: '' };
  }
  verbraucher() { return this.teile.filter(x => SPULEN.includes(x.e.t) || ['lampe', 'hupe', 'heizung', 'ventil', 'motor', 'motor6', 'motor1', 'motorg'].includes(x.e.t)); }
  // Leitungsstücke eines Blatts: Spannung und Richtung des Stroms
  strecken(i) { return this.draht.filter(d => d.i === i).map(d => { const u = this.V ? Math.max(betrag(this.V[d.a]), betrag(this.V[d.b])) : 0, m = d.I.reduce((a, v) => Math.abs(v) > Math.abs(a) ? v : a, 0); return { zug: m < 0 ? [...d.zug].reverse() : d.zug, u, fluss: betrag(d.I) > FLUSS }; }); }
}
