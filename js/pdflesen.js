// Liest den Text samt Position aus einem PDF. Ohne fremde Bibliothek, alles bleibt auf dem Gerät.
// Ergebnis: [{ nr, texte: [{ t, x, y, g, b }] }]  (x nach rechts, y nach unten, g = Schriftgröße, b = Breite)
export class PdfFehler extends Error {}

const LEER = ' \t\r\n\f\0', TRENN = '()<>[]{}/%';
const istLeer = c => LEER.includes(c), ende = c => c === undefined || istLeer(c) || TRENN.includes(c);
function roh(b) { const t = []; for (let i = 0; i < b.length; i += 32768) t.push(String.fromCharCode.apply(null, b.subarray(i, i + 32768))); return t.join(''); }
const bytes = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };

// ---------- Werte lesen ----------
// Name: '/X', Text: {s}, Verweis: {r}, Befehl: {o}, Wörterbuch: Objekt ohne Prototyp
class Leser {
  constructor(s, i = 0) { this.s = s; this.i = i; }
  weiter() { const s = this.s; for (;;) { while (this.i < s.length && istLeer(s[this.i])) this.i++; if (s[this.i] !== '%') return; while (this.i < s.length && s[this.i] !== '\n' && s[this.i] !== '\r') this.i++; } }
  wert(verweise = true) {
    this.weiter(); const s = this.s, c = s[this.i]; if (c === undefined) return undefined;
    if (c === '/') { let j = this.i + 1; while (!ende(s[j])) j++; const n = s.slice(this.i, j).replace(/#([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); this.i = j; return n; }
    if (c === '(') return this.text();
    if (c === '<') { if (s[this.i + 1] === '<') { this.i += 2; const d = Object.create(null); for (;;) { this.weiter(); if (this.i >= s.length) return d; if (s.startsWith('>>', this.i)) { this.i += 2; return d; } const k = this.wert(); if (typeof k !== 'string') { if (k === undefined) return d; continue; } this.weiter(); if (s.startsWith('>>', this.i)) { this.i += 2; return d; } d[k.slice(1)] = this.wert(); } }
      const j = s.indexOf('>', this.i); let h = s.slice(this.i + 1, j < 0 ? s.length : j).replace(/[^0-9A-Fa-f]/g, ''); if (h.length % 2) h += '0'; this.i = j < 0 ? s.length : j + 1; let t = ''; for (let k = 0; k < h.length; k += 2) t += String.fromCharCode(parseInt(h.substr(k, 2), 16)); return { s: t }; }
    if (c === '[') { this.i++; const a = []; for (;;) { this.weiter(); if (this.i >= s.length) return a; if (s[this.i] === ']') { this.i++; return a; } a.push(this.wert(verweise)); } }
    if (')>]{}'.includes(c)) { this.i++; return { o: c }; }
    let j = this.i; while (!ende(s[j])) j++; const w = s.slice(this.i, j); this.i = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) { if (verweise && /^\d+$/.test(w)) { const m = /^\s+(\d+)\s+R(?![A-Za-z0-9])/.exec(s.substr(j, 24)); if (m) { this.i = j + m[0].length; return { r: Number(w) }; } } return Number(w); }
    return w === 'true' ? true : w === 'false' ? false : w === 'null' ? null : /^[+-]?[\d.]+-/.test(w) ? parseFloat(w) : { o: w };
  }
  text() { const s = this.s; let t = '', tief = 1, i = this.i + 1; for (; i < s.length; i++) { const c = s[i];
    if (c === '\\') { const n = s[++i], e = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[n]; if (e) t += e; else if (n >= '0' && n <= '7') { const m = /^[0-7]{1,3}/.exec(s.substr(i, 3))[0]; t += String.fromCharCode(parseInt(m, 8) & 255); i += m.length - 1; } else if (n === '\r') { if (s[i + 1] === '\n') i++; } else if (n !== '\n') t += n; continue; }
    if (c === '(') tief++; else if (c === ')' && --tief === 0) { i++; break; } t += c; } this.i = i; return { s: t }; }
}

// ---------- Datenströme ----------
async function entpacke(b) {
  for (const art of ['deflate', 'deflate-raw']) {
    const teile = []; let n = 0;
    try { const ds = new DecompressionStream(art), w = ds.writable.getWriter(), r = ds.readable.getReader(); w.write(art === 'deflate' ? b : b.subarray(2)).catch(() => {}); w.close().catch(() => {}); for (;;) { const { done, value } = await r.read(); if (done) break; teile.push(value); n += value.length; if (n > 3e8) throw new PdfFehler('Das PDF ist zu groß zum Auslesen.'); } }
    catch (e) { if (e instanceof PdfFehler) throw e; /* Rest hinter dem Strom oder beschädigt: Gelesenes behalten */ }
    if (n) { const o = new Uint8Array(n); let p = 0; for (const t of teile) { o.set(t, p); p += t.length; } return o; }
  }
  return new Uint8Array(0);
}
function praediktor(b, p) {
  const art = p?.Predictor || 1; if (art < 10) return b; const bpp = Math.max(1, ((p.Colors || 1) * (p.BitsPerComponent || 8)) >> 3), z = Math.ceil((p.Columns || 1) * (p.Colors || 1) * (p.BitsPerComponent || 8) / 8), n = Math.floor(b.length / (z + 1)), o = new Uint8Array(n * z);
  for (let r = 0; r < n; r++) { const f = b[r * (z + 1)]; for (let i = 0; i < z; i++) { const x = b[r * (z + 1) + 1 + i], a = i >= bpp ? o[r * z + i - bpp] : 0, u = r ? o[(r - 1) * z + i] : 0, c = r && i >= bpp ? o[(r - 1) * z + i - bpp] : 0; let v = x;
    if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } o[r * z + i] = v; } }
  return o;
}
function ascii85(s) { const o = []; s = s.replace(/\s/g, '').replace(/^<~/, '').replace(/~>[^]*$/, ''); let g = []; const aus = n => { let v = 0; for (let i = 0; i < 5; i++) v = v * 85 + (g[i] ?? 84); for (let i = 0; i < n; i++) o.push(Math.floor(v / 256 ** (3 - i)) & 255); g = []; }; for (const c of s) { if (c === 'z' && !g.length) { o.push(0, 0, 0, 0); continue; } g.push(c.charCodeAt(0) - 33); if (g.length === 5) aus(4); } if (g.length > 1) aus(g.length - 1); return Uint8Array.from(o); }

class Dokument {
  constructor(s) { this.s = s; this.o = new Map(); }
  hol(v) { for (let i = 0; i < 20 && v && typeof v === 'object' && 'r' in v; i++) v = this.o.get(v.r)?.v; return v; }
  async daten(v) { // entpackter Strom als Zeichenfolge, null = nicht lesbar
    for (let i = 0; i < 20 && v && 'r' in v; i++) { const x = this.o.get(v.r); if (!x) return null; if (x.von !== undefined) { v = x; break; } v = x.v; } if (v?.von === undefined) return null;
    if (v.fertig !== undefined) return v.fertig; const d = v.v; let b = bytes(this.s.slice(v.von, v.bis)); const f = [this.hol(d.Filter)].flat().filter(Boolean).map(x => this.hol(x)), p = [this.hol(d.DecodeParms)].flat().map(x => this.hol(x));
    for (let i = 0; i < f.length; i++) { if (f[i] === '/FlateDecode' || f[i] === '/Fl') b = praediktor(await entpacke(b), p[i]); else if (f[i] === '/ASCII85Decode' || f[i] === '/A85') b = ascii85(roh(b)); else if (f[i] === '/ASCIIHexDecode' || f[i] === '/AHx') b = bytes(new Leser('<' + roh(b) + '>').wert().s); else return v.fertig = null; }
    return v.fertig = roh(b);
  }
  async lade() {
    const s = this.s, re = /(\d+)[ \t\r\n]+(\d+)[ \t\r\n]+obj(?![A-Za-z])/g; let m, wurzel;
    const merkeTrailer = d => { if (!d || typeof d !== 'object') return; if (d.Encrypt) throw new PdfFehler('Das PDF ist geschützt (verschlüsselt) und lässt sich nicht auslesen.'); if (d.Root) wurzel = d.Root; };
    while ((m = re.exec(s))) {
      const nr = Number(m[1]), l = new Leser(s, re.lastIndex), v = l.wert(), e = { v }; l.weiter();
      if (s.startsWith('stream', l.i) && v && typeof v === 'object') { let a = l.i + 6; if (s[a] === '\r') a++; if (s[a] === '\n') a++; let z = typeof v.Length === 'number' ? a + v.Length : -1; if (z < 0 || !/^\s*endstream/.test(s.substr(z, 14))) { z = s.indexOf('endstream', a); if (z < 0) z = s.length; } e.von = a; e.bis = z; re.lastIndex = z; if (v.Type === '/XRef') merkeTrailer(v); }
      else re.lastIndex = Math.max(re.lastIndex, l.i);
      this.o.set(nr, e);
      if (v?.Type === '/ObjStm') { const t = await this.daten(e); if (t) { const k = new Leser(t), n = v.N || 0, paare = []; for (let i = 0; i < n; i++) paare.push([k.wert(false), k.wert(false)]); for (const [q, off] of paare) if (Number.isInteger(q)) this.o.set(q, { v: new Leser(t, (this.hol(v.First) || 0) + off).wert() }); } }
    }
    for (const t of s.matchAll(/trailer\s*(?=<<)/g)) merkeTrailer(new Leser(s, t.index + t[0].length).wert());
    let w = this.hol(wurzel); if (!w?.Pages) for (const x of this.o.values()) if (x.v?.Type === '/Catalog') w = x.v; if (!w?.Pages) throw new PdfFehler('Das ist kein lesbares PDF.');
    this.seiten = []; const gesehen = new Set(); const geh = (ref, erbe) => { if (ref?.r !== undefined) { if (gesehen.has(ref.r)) return; gesehen.add(ref.r); } const d = this.hol(ref); if (!d || typeof d !== 'object') return; const x = { Resources: d.Resources ?? erbe.Resources, MediaBox: d.MediaBox ?? erbe.MediaBox, Rotate: d.Rotate ?? erbe.Rotate }; const k = this.hol(d.Kids); if (Array.isArray(k)) k.forEach(q => geh(q, x)); else this.seiten.push({ ...x, Contents: d.Contents }); }; geh(w.Pages, {});
    return this;
  }
}

// ---------- Schriften ----------
const GLYPH = Object.assign(Object.create(null), { space: ' ', hyphen: '-', minus: '-', sfthyphen: '-', period: '.', comma: ',', colon: ':', semicolon: ';', plus: '+', equal: '=', slash: '/', backslash: '\\', underscore: '_', parenleft: '(', parenright: ')', bracketleft: '[', bracketright: ']', percent: '%', numbersign: '#', asterisk: '*', ampersand: '&', at: '@', quotesingle: "'", quotedbl: '"', degree: '°', mu: 'µ', Omega: 'Ω', multiply: '×', adieresis: 'ä', odieresis: 'ö', udieresis: 'ü', Adieresis: 'Ä', Odieresis: 'Ö', Udieresis: 'Ü', germandbls: 'ß', twosuperior: '²', endash: '–', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' });
const glyph = n => GLYPH[n] ?? (n.length === 1 ? n : /^uni[0-9A-Fa-f]{4}/.test(n) ? String.fromCharCode(parseInt(n.substr(3, 4), 16)) : '');
const WIN = new TextDecoder('windows-1252'), utf16 = s => { let t = ''; for (let i = 0; i + 1 < s.length; i += 2) t += String.fromCharCode(s.charCodeAt(i) << 8 | s.charCodeAt(i + 1)); return t; };
const zahlAus = s => { let n = 0; for (const c of s) n = n * 256 + c.charCodeAt(0); return n; };
function cmap(t) {
  const m = new Map(); let lang = 0; const l = new Leser(t), st = [];
  for (let v; (v = l.wert(false)) !== undefined;) { if (!v?.o) { st.push(v); continue; }
    if (v.o === 'endcodespacerange') { for (const x of st) if (x?.s) lang = Math.max(lang, x.s.length); }
    else if (v.o === 'endbfchar') { const a = st.filter(x => typeof x === 'object' && x); for (let i = 0; i + 1 < a.length; i += 2) m.set(zahlAus(a[i].s), utf16(a[i + 1].s || '')); }
    else if (v.o === 'endbfrange') { const a = st.filter(x => typeof x === 'object' && x); for (let i = 0; i + 2 < a.length; i += 3) { const von = zahlAus(a[i].s), bis = Math.min(zahlAus(a[i + 1].s), von + 65535), z = a[i + 2]; for (let c = von; c <= bis; c++) { if (Array.isArray(z)) m.set(c, utf16(z[c - von]?.s || '')); else { const u = utf16(z.s); m.set(c, u.slice(0, -1) + String.fromCharCode(u.charCodeAt(u.length - 1) + c - von)); } } } }
    st.length = 0; }
  return { m, lang };
}
async function schrift(dok, ref) {
  const d = dok.hol(ref); if (!d) return null; const tu = d.ToUnicode && await dok.daten(d.ToUnicode), cm = tu ? cmap(tu) : null, zwei = d.Subtype === '/Type0', br = new Map(); let std = 500;
  if (zwei) { const f = dok.hol(dok.hol(d.DescendantFonts)?.[0]) || {}; std = dok.hol(f.DW) ?? 1000; const w = dok.hol(f.W) || []; for (let i = 0; i < w.length;) { const a = dok.hol(w[i]), b = dok.hol(w[i + 1]); if (Array.isArray(b)) { b.forEach((x, k) => br.set(a + k, dok.hol(x))); i += 2; } else { for (let c = a; c <= Math.min(b, a + 65535); c++) br.set(c, dok.hol(w[i + 2])); i += 3; } }
    return { br, std, zwei: true, z: c => cm?.m.get(c) ?? '' }; }
  const f0 = dok.hol(d.FirstChar) || 0; (dok.hol(d.Widths) || []).forEach((x, i) => br.set(f0 + i, dok.hol(x))); const enc = dok.hol(d.Encoding), dif = new Map(); if (enc?.Differences) { let c = 0; for (const x of dok.hol(enc.Differences)) if (typeof x === 'number') c = x; else dif.set(c++, glyph(String(x).slice(1))); }
  const mass = d.Subtype === '/Type3' ? (dok.hol(d.FontMatrix)?.[0] || 0.001) : 0.001;
  return { br, std, mass, zwei: false, z: c => cm?.m.get(c) || dif.get(c) || WIN.decode(Uint8Array.of(c)) };
}

// ---------- Seite auswerten ----------
const mal = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
async function laufe(dok, inhalt, res, ctm, aus, tiefe, fonts) {
  const l = new Leser(inhalt), st = [], stapel = []; let g = { ctm, f: null, gr: 1, c: 0, w: 0, h: 1, tl: 0, ts: 0 }, tm = [1, 0, 0, 1, 0, 0], tlm = tm; const R = dok.hol(res) || {};
  const zeige = s => { const f = g.f; if (!f) return; let t = '', b = 0; const start = mal([g.gr * g.h, 0, 0, g.gr, 0, g.ts], mal(tm, g.ctm)); for (let i = 0; i < s.length; i += f.zwei ? 2 : 1) { const c = f.zwei ? s.charCodeAt(i) << 8 | s.charCodeAt(i + 1) : s.charCodeAt(i); t += f.z(c); b += ((f.br.get(c) ?? f.std) * (f.mass || 0.001) * g.gr + g.c + (!f.zwei && c === 32 ? g.w : 0)) * g.h; }
    const e = mal([1, 0, 0, 1, b, 0], mal(tm, g.ctm)), a = mal(tm, g.ctm); tm = mal([1, 0, 0, 1, b, 0], tm); if (t) aus.push({ t, x: start[4], y: start[5], dx: start[0], dy: start[1], g: Math.hypot(start[2], start[3]), b: Math.hypot(e[4] - a[4], e[5] - a[5]) }); };
  const zeile = (x, y) => { tlm = mal([1, 0, 0, 1, x, y], tlm); tm = tlm; };
  for (let v; (v = l.wert(false)) !== undefined;) { if (!v?.o) { st.push(v); if (st.length > 300) st.shift(); continue; } const n = i => typeof st[i] === 'number' ? st[i] : 0;
    switch (v.o) {
      case 'q': stapel.push({ ...g }); break; case 'Q': if (stapel.length) g = stapel.pop(); break;
      case 'cm': if (st.length >= 6) g.ctm = mal(st.slice(-6), g.ctm); break;
      case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; break;
      case 'Tf': { const ref = dok.hol(R.Font)?.[String(st[0]).slice(1)], k = ref?.r ?? ref; if (!fonts.has(k)) fonts.set(k, await schrift(dok, ref)); g.f = fonts.get(k); g.gr = n(1); break; }
      case 'Td': zeile(n(0), n(1)); break; case 'TD': g.tl = -n(1); zeile(n(0), n(1)); break; case 'Tm': if (st.length >= 6) tm = tlm = st.slice(-6); break; case 'T*': zeile(0, -g.tl); break;
      case 'TL': g.tl = n(0); break; case 'Tc': g.c = n(0); break; case 'Tw': g.w = n(0); break; case 'Tz': g.h = n(0) / 100; break; case 'Ts': g.ts = n(0); break;
      case 'Tj': if (st[0]?.s) zeige(st[0].s); break; case "'": zeile(0, -g.tl); if (st[0]?.s) zeige(st[0].s); break; case '"': g.w = n(0); g.c = n(1); zeile(0, -g.tl); if (st[2]?.s) zeige(st[2].s); break;
      case 'TJ': for (const x of Array.isArray(st[0]) ? st[0] : []) if (typeof x === 'number') tm = mal([1, 0, 0, 1, -x / 1000 * g.gr * g.h, 0], tm); else if (x?.s) zeige(x.s); break;
      case 'BI': { const m = /\sEI(?=\s|$)/g; m.lastIndex = Math.max(l.i, inhalt.indexOf('ID', l.i)); const e = m.exec(inhalt); l.i = e ? e.index + 3 : inhalt.length; break; }
      case 'Do': { const ref = dok.hol(R.XObject)?.[String(st[0]).slice(1)], x = dok.hol(ref); if (x?.Subtype === '/Form' && tiefe < 8) { const t = await dok.daten(ref); if (t) await laufe(dok, t, x.Resources ?? res, mal(dok.hol(x.Matrix) || [1, 0, 0, 1, 0, 0], g.ctm), aus, tiefe + 1, fonts); } break; }
    } st.length = 0; }
}
// Einzelne Zeichen und Bruchstücke auf derselben Zeile zu Wörtern zusammensetzen
function verbinde(aus) {
  const z = aus.filter(a => a.g > 0.5 && a.t.trim()).map(a => { const l = Math.hypot(a.dx, a.dy) || 1, ux = a.dx / l, uy = a.dy / l; return { ...a, ux, uy, lage: a.x * ux + a.y * uy, quer: -a.x * uy + a.y * ux }; }), gr = new Map();
  for (const a of z) { const k = `${Math.round(Math.atan2(a.uy, a.ux) * 18 / Math.PI)}`; (gr.get(k) || gr.set(k, []).get(k)).push(a); } const erg = [];
  for (const l of gr.values()) { l.sort((a, b) => b.quer - a.quer); const zeilen = []; for (const a of l) { const q = zeilen[zeilen.length - 1]; if (q && Math.abs(q.quer - a.quer) < Math.min(q.g, a.g) * 0.3) q.l.push(a); else zeilen.push({ quer: a.quer, g: a.g, l: [a] }); }
    for (const q of zeilen) { q.l.sort((a, b) => a.lage - b.lage); let w = null; for (const a of q.l) { const abst = w ? a.lage - w.lage - w.b : 0; if (w && w.t === a.t && Math.abs(a.lage - w.lage) < a.g * 0.1) continue; if (w && abst < a.g * 0.9 && abst > -a.g * 0.6 && Math.abs(w.g - a.g) < a.g * 0.35) { w.t += (abst > a.g * 0.18 && !/\s$/.test(w.t) && !/^\s/.test(a.t) ? ' ' : '') + a.t; w.b = a.lage + a.b - w.lage; } else { w = { ...a }; erg.push(w); } } } }
  return erg.map(a => ({ t: a.t.replace(/\s+/g, ' ').trim(), x: a.x, y: a.y, g: a.g, b: a.b })).filter(a => a.t);
}
export async function liesPdf(blob, melde = () => {}) {
  if (typeof DecompressionStream === 'undefined') throw new PdfFehler('Dieser Browser ist zu alt zum Auslesen. Bitte aktualisieren.');
  const s = roh(new Uint8Array(await blob.arrayBuffer())); if (!s.slice(0, 1024).includes('%PDF-')) throw new PdfFehler('Die Datei ist kein PDF.');
  const dok = await new Dokument(s).lade(), seiten = [], fonts = new Map(); let nr = 0;
  for (const p of dok.seiten) {
    melde(++nr, dok.seiten.length); if (nr % 3 === 0) await new Promise(r => setTimeout(r)); const mb = (dok.hol(p.MediaBox) || [0, 0, 595, 842]).map(x => dok.hol(x)), rot = ((dok.hol(p.Rotate) || 0) % 360 + 360) % 360, H = mb[3] - mb[1], B = mb[2] - mb[0];
    // Nach unten zeigende y-Achse entsteht erst am Schluss; bis dahin PDF-Koordinaten
    const dreh = { 0: [1, 0, 0, 1, -mb[0], -mb[1]], 90: [0, -1, 1, 0, -mb[1], mb[2]], 180: [-1, 0, 0, -1, mb[2], mb[3]], 270: [0, 1, -1, 0, mb[3], -mb[0]] }[rot] || [1, 0, 0, 1, 0, 0], hoehe = rot % 180 ? B : H;
    let inhalt = ''; const c = dok.hol(p.Contents); for (const x of Array.isArray(c) ? c : [p.Contents]) inhalt += (x && await dok.daten(x) || '') + '\n'; const aus = []; await laufe(dok, inhalt, p.Resources, dreh, aus, 0, fonts);
    seiten.push({ nr, texte: verbinde(aus).map(a => ({ ...a, y: hoehe - a.y })) });
  }
  return seiten;
}
