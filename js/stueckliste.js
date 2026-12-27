// Stückliste als PDF: Bauteile mit gleicher Artikelnummer zusammengefasst, Klemmen je Leiste gezählt, Kabel mit Länge.
import * as db from './db.js';
import { dialog, meldung, ladeHerunter, dateiname } from './ui.js';
import { vergl } from './kern.js';
import { fmt } from './calc.js';
import { datum } from './diagnose.js';
import { Pdf, umbrechen } from './pdf.js';

// Zeilen: { menge, einheit, bmk, name, hersteller, artikel }. Menge 0 heißt: nicht in die Stückliste.
// Zusammengefasst wird nur bei gleicher Artikelnummer. Gleicher Name allein reicht nicht, zwei Schütze können verschieden groß sein.
export function stueckZeilen(ei) {
  const z = new Map(), t = ei.filter(e => e.art === 'bauteil' && e.menge !== 0).sort((a, b) => vergl(a.bmk, b.bmk) || vergl(a.name, b.name));
  for (const e of t) { const art = (e.artikel || '').trim(), k = art ? `${art}|${(e.hersteller || '').trim()}`.toLowerCase() : '#' + e.id + z.size, a = z.get(k); if (a) { a.menge += e.menge || 1; if (e.bmk) a.bmk.push(e.bmk); } else z.set(k, { menge: e.menge || 1, einheit: 'Stk', bmk: e.bmk ? [e.bmk] : [], name: e.name || '', hersteller: e.hersteller || '', artikel: art }); }
  const kl = new Map(); for (const e of ei.filter(e => e.art === 'klemme')) { const k = `${e.leiste}|${e.typ || ''}|${e.a || ''}`, a = kl.get(k); if (a) a.menge++; else kl.set(k, { menge: 1, einheit: 'Stk', bmk: [e.leiste], name: ['Klemme', e.typ, e.a ? `${fmt(e.a)} mm²` : ''].filter(Boolean).join(' '), hersteller: '', artikel: '' }); }
  const ka = ei.filter(e => e.art === 'kabel').sort((a, b) => vergl(a.nr, b.nr)).map(e => ({ menge: e.laenge || 1, einheit: e.laenge ? 'm' : 'Stk', bmk: [e.nr], name: ['Kabel', e.typ, e.anz && e.a ? `${e.anz} × ${fmt(e.a)} mm²` : ''].filter(Boolean).join(' '), hersteller: '', artikel: '' }));
  return [...z.values(), ...[...kl.values()].sort((a, b) => vergl(a.bmk[0], b.bmk[0])), ...ka].map(x => ({ ...x, bmk: x.bmk.join(', ') }));
}
export function stuecklistePdf(kopf, ei) {
  const d = new Pdf('Stückliste ' + kopf.titel), X = 42, E = 553, SP = [[X, 22], [66, 42], [112, 84], [200, 160], [364, 82], [450, 103]], zeilen = stueckZeilen(ei); let y = 48;
  d.text(X, y, 'Stückliste', 18, { fett: true }); y += 24;
  [['Schaltplan', kopf.titel], ['Datum', datum(kopf.ts || Date.now())], ['Auftrag', kopf.auftrag], ['Erstellt von', kopf.von]].forEach(([a, b], i) => { const x = i % 2 ? 315 : X, yy = y + Math.floor(i / 2) * 17; d.text(x, yy, a + ':', 9.5).text(x + 62, yy, b || '', 9.5, { fett: true, max: 166 }).linie(x + 62, yy + 3, x + 228, yy + 3); }); y += 44;
  const kopfzeile = () => { ['Pos', 'Menge', 'Kennzeichen', 'Bezeichnung', 'Hersteller', 'Artikelnummer'].forEach((t, i) => d.text(SP[i][0], y, t, 8.5, { fett: true })); y += 5; d.linie(X, y, E, y, 0.8); }; kopfzeile();
  zeilen.forEach((z, n) => { const l = [String(n + 1), `${fmt(z.menge)} ${z.einheit}`, z.bmk, z.name, z.hersteller, z.artikel].map((t, i) => t ? umbrechen(t, 8.8, SP[i][1] - 4) : ['']), hh = Math.max(...l.map(q => q.length)) * 11 + 5; if (y + hh > 790) { d.neueSeite(); y = 48; kopfzeile(); } l.forEach((q, i) => q.forEach((t, k) => d.text(SP[i][0], y + 12 + k * 11, t, 8.8, { fett: i === 2 }))); y += hh; d.linie(X, y, E, y, 0.25); });
  const n = d.seiten.length; d.seiten.forEach((s, i) => { d.s = s; d.text(X, 822, `Seite ${i + 1} von ${n}`, 7).text(455, 822, 'Erstellt mit Elektro-App', 7); }); return d.blob();
}
export const aktionen = {
  async stueckPdf({ pid, kid }) {
    const [p, kn, alle] = await Promise.all([db.hole('projekte', pid), db.wo('knoten', 'projektId', pid), db.wo('eintraege', 'projektId', pid)]), ids = kid && db.nachfahren(kn, kid), ei = alle.filter(e => !ids || ids.has(e.knotenId)); if (!stueckZeilen(ei).length) { meldung('Die Stückliste ist noch leer.', true); return; }
    const ohne = ei.filter(e => e.art === 'bauteil' && e.menge !== 0 && !e.artikel).length, w = await dialog({ titel: 'Stückliste als PDF', ok: 'PDF speichern', felder: [{ k: 'auftrag', name: 'Auftrag oder Anlage' }, { k: 'von', name: 'Erstellt von', wert: await db.einstellung('pruefer') }] }); if (!w) return;
    ladeHerunter(stuecklistePdf({ ...w, titel: p.name }, ei), dateiname('Stückliste ' + p.name) + '.pdf'); meldung(ohne ? `Gespeichert. Bei ${ohne} ${ohne === 1 ? 'Bauteil' : 'Bauteilen'} fehlt noch die Artikelnummer.` : 'Stückliste gespeichert');
  }
};
