// Beispielprojekt zum Ausprobieren. Alle Werte sind erfunden.
import * as db from './db.js';

const T = 86400000, w = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? { v: Number(v.slice(1)), op: '>' } : { v, op: '=' }]));
export async function beispielAnlegen() {
  const jetzt = Date.now(), p = await db.speichere('projekte', { name: 'Beispiel: Förderanlage', kunde: 'Musterbetrieb', ort: 'Halle 2', notiz: 'Erfundene Daten zum Ausprobieren. Kann jederzeit gelöscht werden.' }), pid = p.id;
  const kn = d => db.speichere('knoten', { projektId: pid, elternId: '', ...d });
  const m = await kn({ art: 'maschine', name: 'Förderband', bmk: '=A1' });
  const s = await kn({ art: 'schrank', name: 'Hauptschrank', bmk: '+S1', elternId: m.id, hoehe: 2000, breite: 800, tiefe: 400, aufstellung: 'wand', tu: 28 });
  const k1 = await kn({ art: 'kreis', name: 'Bandmotor', bmk: '-F1', elternId: s.id, system: '3', netz: 'TN-C-S', schutz: 'C', in: 16, laenge: 35, a: 2.5, material: 'cu', verbraucher: 'Motor 5,5 kW' });
  const k2 = await kn({ art: 'kreis', name: 'Servicesteckdose', bmk: '-F2', elternId: s.id, system: '1', netz: 'TN-C-S', schutz: 'B', in: 16, laenge: 8, a: 2.5, material: 'cu', idn: 30, rcdTyp: 'A' });
  const k3 = await kn({ art: 'kreis', name: 'Steuerspannung', bmk: '-F3', elternId: s.id, system: 'dc', netz: 'TN-C-S', u0: 24, selv: true });
  const me = (k, typ, vor, werte, d = {}) => ({ projektId: pid, kreisId: k.id, typ, ts: jetzt - vor * T, pos: 'ende', ort: '', zustand: '', geraet: '', notiz: '', extra: {}, werte: w(werte), ...d });
  const iso = (vor, l, z = 'an') => me(k1, 'iso', vor, { 'L1-PE': l, 'L2-PE': l * 1.04, 'L3-PE': l * 0.97 }, { zustand: z, extra: { testU: '500' } });
  await db.speichere('messungen', [iso(720, 210), iso(540, 190), iso(360, 175), iso(180, 38), iso(1, 0.62), iso(1, 320, 'ab'),
    me(k1, 'zs', 1.02, { 'L1-PE': 0.31, 'L2-PE': 0.32, 'L3-PE': 0.31 }, { pos: 'anfang' }), me(k1, 'zs', 1, { 'L1-PE': 0.84, 'L2-PE': 0.83, 'L3-PE': 1.52, 'L1-N': 0.82, 'L2-N': 0.83, 'L3-N': 1.49 }),
    me(k2, 'rcd', 1, { ia: 22, t1: 24, t5: 12 }, { extra: { ausgeloest: 'ja', form: 'ac', taste: 'ja' } }), me(k2, 'zs', 1, { 'L1-PE': 0.52, 'L1-N': 0.5 }), me(k3, 'spannung', 1, { 'P-M': 24.1 }, { zustand: 'ein' })]);
  const e = (art, d) => ({ projektId: pid, knotenId: s.id, art, ...d });
  await db.speichere('eintraege', [e('bauteil', { bmk: '-Q1', name: 'Hauptschalter', menge: 1, pv: 9 }), e('bauteil', { bmk: '-T1', name: 'Netzteil 24 V DC', menge: 1, pv: 28 }), e('bauteil', { bmk: '-K1', name: 'Leistungsschütz', menge: 2, pv: 6 }), e('bauteil', { bmk: '-U1', name: 'Frequenzumrichter', menge: 1, pv: 160 }),
    ...[1, 2, 3, 4].map(i => e('klemme', { leiste: '-X1', nr: String(i), potenzial: ['L1', 'L2', 'L3', 'PE'][i - 1], aussen: `-W1:${i === 4 ? 'PE' : i}`, innen: i < 4 ? `-K1:${i * 2}` : 'PE-Schiene', a: 4 })),
    e('kabel', { nr: '-W1', typ: 'YMM-J', anz: 4, a: 2.5, laenge: 35, von: '-X1', nach: 'Motor -M1', adern: ['1', '2', '3', 'PE'].map((nr, i) => ({ nr, von: `-X1:${i + 1}`, nach: `-M1:${['U', 'V', 'W', 'PE'][i]}` })) })]);
  return p;
}
