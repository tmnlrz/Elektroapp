// Sehr kleiner PDF-Schreiber: A4, Helvetica, Text, Linien, Rechtecke. Ohne fremde Bibliothek.
const EXTRA = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
const ERSATZ = { 'Ω': 'Ohm', '−': '-', '≤': '<=', '≥': '>=', 'Δ': 'Delta ', '√': 'Wurzel ', '›': '>', '\u00ad': '', '\u202f': ' ' };
// Text in die Zeichentabelle der PDF-Standardschrift bringen (WinAnsi)
export const winAnsi = s => [...String(s ?? '')].flatMap(c => [...(ERSATZ[c] ?? c)]).map(c => { const n = c.codePointAt(0); return n === 9 || n === 10 || n === 13 ? ' ' : (n >= 32 && n < 127) || (n >= 160 && n < 256) ? String.fromCharCode(n) : EXTRA[c] ? String.fromCharCode(EXTRA[c]) : '?'; }).join('');
const maskiert = s => winAnsi(s).replace(/[\\()]/g, '\\$&');
const n2 = x => Number(x.toFixed(2));

let ctx = null;
export function breite(text, gr, fett) { ctx ||= document.createElement('canvas').getContext('2d'); ctx.font = `${fett ? 'bold ' : ''}100px Helvetica, Arial, "Liberation Sans", sans-serif`; return ctx.measureText(String(text)).width * gr / 100; }
export function umbrechen(text, gr, max) {
  const out = []; for (const absatz of String(text).split('\n')) { let z = ''; for (let w of absatz.split(/\s+/)) { while (breite(w, gr) > max) { let i = w.length - 1; while (i > 1 && breite(w.slice(0, i), gr) > max) i--; if (z) { out.push(z); z = ''; } out.push(w.slice(0, i)); w = w.slice(i); } const t = z ? z + ' ' + w : w; if (breite(t, gr) > max) { out.push(z); z = w; } else z = t; } out.push(z); }
  return out;
}

// Koordinaten: Punkt, Ursprung oben links
export class Pdf {
  constructor(titel, quer) { this.B = quer ? 841.89 : 595.28; this.H = quer ? 595.28 : 841.89; this.titel = titel; this.seiten = []; this.neueSeite(); }
  neueSeite() { this.s = []; this.seiten.push(this.s); return this; }
  text(x, y, t, gr = 9, { fett, max } = {}) { if (max) { const b = breite(t, gr, fett); if (b > max) gr *= max / b; } this.s.push(`BT /F${fett ? 2 : 1} ${n2(gr)} Tf ${n2(x)} ${n2(this.H - y)} Td (${maskiert(t)}) Tj ET`); return this; }
  linie(x1, y1, x2, y2, d = 0.5, strich) { this.s.push(`${strich ? '[4 3] 0 d ' : ''}${d} w ${n2(x1)} ${n2(this.H - y1)} m ${n2(x2)} ${n2(this.H - y2)} l S${strich ? ' [] 0 d' : ''}`); return this; }
  farbe(hex) { const f = [1, 3, 5].map(i => n2(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' '); this.s.push(`${f} RG`); return this; }
  flaeche(p) { this.s.push(`${p.map(([x, y], i) => `${n2(x)} ${n2(this.H - y)} ${i ? 'l' : 'm'}`).join(' ')} h f`); return this; }
  kasten(x, y, b, h, d = 0.8) { this.s.push(`${d} w ${n2(x)} ${n2(this.H - y - h)} ${n2(b)} ${n2(h)} re S`); return this; }
  zug(p, d = 1, strich) { if (strich) { const [m, v] = strich, g = m.reduce((a, b) => a + b, 0); this.s.push(`[${m.map(n2).join(' ')}] ${n2(((-v % g) + g) % g)} d`); this.s.push(`${d} w ${p.map(([x, y], i) => `${n2(x)} ${n2(this.H - y)} ${i ? 'l' : 'm'}`).join(' ')} S [] 0 d`); return this; } if (p.length === 1) p = [p[0], [p[0][0] + 0.6, p[0][1]]]; this.s.push(`${d} w 1 J 1 j ${p.map(([x, y], i) => `${n2(x)} ${n2(this.H - y)} ${i ? 'l' : 'm'}`).join(' ')} S 0 J 0 j`); return this; }
  blob() {
    const o = [], n = this.seiten.length; o[1] = '<< /Type /Catalog /Pages 2 0 R /Lang (de-AT) >>'; o[2] = `<< /Type /Pages /Count ${n} /Kids [${this.seiten.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`;
    const F = x => `<< /Type /Font /Subtype /Type1 /BaseFont /${x} /Encoding /WinAnsiEncoding >>`; o[3] = F('Helvetica'); o[4] = F('Helvetica-Bold'); o[5] = `<< /Title (${maskiert(this.titel)}) /Producer (Elektro-App) >>`;
    this.seiten.forEach((s, i) => { const t = s.join('\n'); o[6 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.B} ${this.H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`; o[7 + i * 2] = `<< /Length ${t.length} >>\nstream\n${t}\nendstream`; });
    let d = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const ab = []; for (let i = 1; i < o.length; i++) { ab[i] = d.length; d += `${i} 0 obj\n${o[i]}\nendobj\n`; }
    const x = d.length; d += `xref\n0 ${o.length}\n0000000000 65535 f \n${ab.slice(1).map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${o.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF\n`;
    return new Blob([Uint8Array.from(d, c => c.charCodeAt(0))], { type: 'application/pdf' });
  }
}
