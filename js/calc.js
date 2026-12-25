// Rechenkern: reine Funktionen ohne Oberfläche.
// Jede Rechnung liefert { werte:{}, ergebnisse:[{name,wert,einheit}], formeln:[], schritte:[], hinweise:[] }
// oder wirft einen RechenFehler mit deutscher Meldung.

export class RechenFehler extends Error {}
const W3 = Math.sqrt(3);

// Deutsche Eingabe: Komma ist Dezimalzeichen, ein einzelner Punkt auch.
export function zahl(text) {
  if (typeof text === 'number') return text;
  let s = String(text ?? '').trim().replace(/[\s\u00a0\u202f]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s) ? Number(s) : NaN;
}

export function fmt(n, stellen = 4) {
  if (n === Infinity) return '∞';
  if (!Number.isFinite(n)) return '–';
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e9 || a < 1e-6) return n.toExponential(3).replace('.', ',').replace('e', ' · 10^').replace('+', '');
  const ganz = Math.floor(Math.log10(a)) + 1;
  return n.toLocaleString('de-AT', { maximumFractionDigits: Math.max(0, Math.min(10, stellen - ganz)), useGrouping: a >= 10000 });
}

const da = x => x !== undefined && x !== null && !Number.isNaN(x);
function positiv(o) {
  for (const [name, w] of Object.entries(o)) {
    if (!da(w)) throw new RechenFehler(`Bitte ${name} eingeben.`);
    if (!(w > 0) || !Number.isFinite(w)) throw new RechenFehler(`${name} muss größer als 0 sein.`);
  }
}
function pruefCos(c) {
  if (!da(c)) throw new RechenFehler('Bitte cos φ eingeben.');
  if (!(c > 0 && c <= 1)) throw new RechenFehler('cos φ muss zwischen 0 und 1 liegen.');
}

// ---------- Ohmsches Gesetz: genau zwei von U, I, R, P ----------
export function ohm(e) {
  const g = ['U', 'I', 'R', 'P'].filter(k => da(e[k]));
  if (g.length !== 2) throw new RechenFehler(g.length < 2 ? 'Bitte zwei Werte eingeben, der Rest wird berechnet.' : 'Bitte nur zwei Werte eingeben und die anderen leer lassen.');
  positiv(Object.fromEntries(g.map(k => [k, e[k]])));
  let { U, I, R, P } = e;
  const f = [], s = [];
  const r = (formel, schritt) => { f.push(formel); s.push(schritt); };
  switch (g.join('')) {
    case 'UI': R = U / I; P = U * I;
      r('R = U / I', `R = ${fmt(U)} V / ${fmt(I)} A = ${fmt(R)} Ω`);
      r('P = U · I', `P = ${fmt(U)} V · ${fmt(I)} A = ${fmt(P)} W`); break;
    case 'UR': I = U / R; P = U * U / R;
      r('I = U / R', `I = ${fmt(U)} V / ${fmt(R)} Ω = ${fmt(I)} A`);
      r('P = U² / R', `P = (${fmt(U)} V)² / ${fmt(R)} Ω = ${fmt(P)} W`); break;
    case 'UP': I = P / U; R = U * U / P;
      r('I = P / U', `I = ${fmt(P)} W / ${fmt(U)} V = ${fmt(I)} A`);
      r('R = U² / P', `R = (${fmt(U)} V)² / ${fmt(P)} W = ${fmt(R)} Ω`); break;
    case 'IR': U = R * I; P = I * I * R;
      r('U = R · I', `U = ${fmt(R)} Ω · ${fmt(I)} A = ${fmt(U)} V`);
      r('P = I² · R', `P = (${fmt(I)} A)² · ${fmt(R)} Ω = ${fmt(P)} W`); break;
    case 'IP': U = P / I; R = P / (I * I);
      r('U = P / I', `U = ${fmt(P)} W / ${fmt(I)} A = ${fmt(U)} V`);
      r('R = P / I²', `R = ${fmt(P)} W / (${fmt(I)} A)² = ${fmt(R)} Ω`); break;
    case 'RP': U = Math.sqrt(P * R); I = Math.sqrt(P / R);
      r('U = √(P · R)', `U = √(${fmt(P)} W · ${fmt(R)} Ω) = ${fmt(U)} V`);
      r('I = √(P / R)', `I = √(${fmt(P)} W / ${fmt(R)} Ω) = ${fmt(I)} A`); break;
  }
  const alle = { U: [U, 'V', 'Spannung U'], I: [I, 'A', 'Strom I'], R: [R, 'Ω', 'Widerstand R'], P: [P, 'W', 'Leistung P'] };
  return {
    werte: { U, I, R, P }, formeln: f, schritte: s,
    ergebnisse: Object.keys(alle).filter(k => !g.includes(k)).map(k => ({ name: alle[k][2], wert: alle[k][0], einheit: alle[k][1] })),
    hinweise: ['Gilt für Gleichstrom und rein ohmsche Last.']
  };
}

// ---------- Leistung DC / 1~ / 3~ ----------
// eta (0..1] optional: P ist dann die abgegebene (mechanische) Leistung.
export function leistung({ netz, gesucht, U, I, P, cos = 1, eta = 1 }) {
  if (netz === 'dc') cos = 1; else pruefCos(cos);
  if (!da(eta)) eta = 1;
  if (!(eta > 0 && eta <= 1)) throw new RechenFehler('Der Wirkungsgrad muss zwischen 0 und 100 % liegen.');
  const k = netz === '3' ? W3 : 1;
  const kT = netz === '3' ? '√3 · ' : '', cT = netz === 'dc' ? '' : ' · cos φ', eT = eta < 1 ? ' · η' : '';
  const kZ = kT, cZ = netz === 'dc' ? '' : ` · ${fmt(cos)}`, eZ = eta < 1 ? ` · ${fmt(eta)}` : '';
  let formel, schritt;
  if (gesucht === 'P') { positiv({ 'Spannung U': U, 'Strom I': I });
    P = k * U * I * cos * eta; formel = `P = ${kT}U · I${cT}${eT}`;
    schritt = `P = ${kZ}${fmt(U)} V · ${fmt(I)} A${cZ}${eZ} = ${fmt(P)} W`;
  } else if (gesucht === 'I') { positiv({ 'Leistung P': P, 'Spannung U': U });
    I = P / (k * U * cos * eta); formel = `I = P / (${kT}U${cT}${eT})`;
    schritt = `I = ${fmt(P)} W / (${kZ}${fmt(U)} V${cZ}${eZ}) = ${fmt(I)} A`;
  } else { positiv({ 'Leistung P': P, 'Strom I': I });
    U = P / (k * I * cos * eta); formel = `U = P / (${kT}I${cT}${eT})`;
    schritt = `U = ${fmt(P)} W / (${kZ}${fmt(I)} A${cZ}${eZ}) = ${fmt(U)} V`;
  }
  const formeln = [formel], schritte = [schritt];
  const Pzu = P / eta, S = k * U * I, Q = Math.sqrt(Math.max(0, S * S - Pzu * Pzu));
  const erg = [{ P: { name: eta < 1 ? 'Abgegebene Leistung P' : 'Wirkleistung P', wert: P, einheit: 'W' }, I: { name: 'Strom I', wert: I, einheit: 'A' }, U: { name: netz === '3' ? 'Spannung U (Leiter–Leiter)' : 'Spannung U', wert: U, einheit: 'V' } }[gesucht]];
  if (eta < 1) { formeln.push('Pzu = P / η'); schritte.push(`Pzu = ${fmt(P)} W / ${fmt(eta)} = ${fmt(Pzu)} W`); erg.push({ name: 'Aufgenommene Leistung Pzu', wert: Pzu, einheit: 'W' }); }
  if (netz !== 'dc') {
    formeln.push(`S = ${kT}U · I`, 'Q = √(S² − P²)');
    schritte.push(`S = ${kZ}${fmt(U)} V · ${fmt(I)} A = ${fmt(S)} VA`, `Q = √(${fmt(S)}² − ${fmt(Pzu)}²) = ${fmt(Q)} var`);
    erg.push({ name: 'Scheinleistung S', wert: S, einheit: 'VA' }, { name: 'Blindleistung Q', wert: Q, einheit: 'var' });
  }
  const hinweise = [];
  if (netz === '3') hinweise.push('U ist die Spannung zwischen zwei Außenleitern (z. B. 400 V). Gilt für symmetrische Last.');
  if (eta < 1) hinweise.push('P ist die abgegebene Leistung, z. B. laut Motor-Typenschild.');
  return { werte: { P, I, U, S, Q, Pzu }, ergebnisse: erg, formeln, schritte, hinweise };
}

export const kappaBei = (kappa20, temp, alpha) => kappa20 / (1 + alpha * (temp - 20));

// ---------- Leiterwiderstand ----------
export function leiterwiderstand({ L, A, kappa, temp = 20, alpha = 0.00393 }) {
  positiv({ 'Länge': L, 'Querschnitt': A, 'Leitfähigkeit': kappa });
  if (!Number.isFinite(temp) || temp < -50 || temp > 250) throw new RechenFehler('Bitte eine Leitertemperatur zwischen −50 und 250 °C eingeben.');
  const R20 = L / (kappa * A), R = R20 * (1 + alpha * (temp - 20));
  const formeln = ['R20 = L / (κ · A)'], schritte = [`R20 = ${fmt(L)} m / (${fmt(kappa)} · ${fmt(A)} mm²) = ${fmt(R20)} Ω`];
  const ergebnisse = [{ name: temp === 20 ? 'Widerstand bei 20 °C' : `Widerstand bei ${fmt(temp)} °C`, wert: R, einheit: 'Ω' }];
  if (temp !== 20) {
    formeln.push('R = R20 · (1 + α · (T − 20 °C))');
    schritte.push(`R = ${fmt(R20)} Ω · (1 + ${fmt(alpha)} · (${fmt(temp)} − 20)) = ${fmt(R)} Ω`);
    ergebnisse.push({ name: 'Widerstand bei 20 °C', wert: R20, einheit: 'Ω' });
  }
  ergebnisse.push({ name: 'Hin- und Rückleiter zusammen', wert: 2 * R, einheit: 'Ω' });
  return { werte: { R, R20 }, ergebnisse, formeln, schritte, hinweise: ['L ist die einfache Leitungslänge. Klemmen und Übergänge sind nicht enthalten.'] };
}

export function widerstandsnetz({ art, liste }) {
  const r = liste.filter(da);
  if (r.length < 2) throw new RechenFehler('Bitte mindestens zwei Widerstände eingeben.');
  r.forEach((x, i) => positiv({ [`R${i + 1}`]: x }));
  const reihe = art === 'reihe';
  const R = reihe ? r.reduce((a, b) => a + b, 0) : 1 / r.reduce((a, b) => a + 1 / b, 0);
  return {
    werte: { R }, ergebnisse: [{ name: 'Gesamtwiderstand', wert: R, einheit: 'Ω' }],
    formeln: [reihe ? 'R = R1 + R2 + …' : '1/R = 1/R1 + 1/R2 + …'],
    schritte: [reihe ? `R = ${r.map(x => fmt(x)).join(' + ')} = ${fmt(R)} Ω` : `R = 1 / (${r.map(x => '1/' + fmt(x)).join(' + ')}) = ${fmt(R)} Ω`], hinweise: []
  };
}

// ---------- Spannungsfall ----------
const duText = netz => netz === '3'
  ? { f: 'ΔU = √3 · L · I · cos φ / (κ · A)', k: W3, t: '√3', c: true }
  : { f: `ΔU = 2 · L · I${netz === '1' ? ' · cos φ' : ''} / (κ · A)`, k: 2, t: '2', c: netz === '1' };
const HINWEIS_DU = [
  'Nur der ohmsche Anteil ist gerechnet. Bei großen Querschnitten kommt der induktive Anteil der Leitung dazu.',
  'Laut OVE-Fachinformation E10 (Stand OVE E 8101:2019) wird mit dem Nennstrom der vorgeschalteten Sicherung gerechnet, bei fest bekannter Last ist unter Bedingungen der dokumentierte Betriebsstrom möglich. Neue Ausgabe 2025 beachten.'
];
export function spannungsfall({ netz, U, I, L, A, cos = 1, kappa, temp = 20, alpha = 0.00393, grenze }) {
  positiv({ 'Spannung U': U, 'Strom I': I, 'Länge L': L, 'Querschnitt A': A, 'Leitfähigkeit': kappa });
  if (netz === 'dc') cos = 1; else pruefCos(cos);
  const kT = kappaBei(kappa, temp, alpha), t = duText(netz);
  const dU = t.k * L * I * cos / (kT * A), proz = dU / U * 100;
  const formeln = [t.f, 'Δu = ΔU / U · 100 %'], schritte = [];
  if (temp !== 20) { formeln.unshift('κ = κ20 / (1 + α · (T − 20 °C))'); schritte.push(`κ = ${fmt(kappa)} / (1 + ${fmt(alpha)} · (${fmt(temp)} − 20)) = ${fmt(kT)} m/(Ω·mm²)`); }
  schritte.push(`ΔU = ${t.t} · ${fmt(L)} m · ${fmt(I)} A${t.c ? ' · ' + fmt(cos) : ''} / (${fmt(kT)} · ${fmt(A)} mm²) = ${fmt(dU)} V`,
    `Δu = ${fmt(dU)} V / ${fmt(U)} V · 100 % = ${fmt(proz)} %`);
  const ergebnisse = [{ name: 'Spannungsfall ΔU', wert: dU, einheit: 'V' }, { name: 'Spannungsfall Δu', wert: proz, einheit: '%' }, { name: 'Spannung am Leitungsende', wert: U - dU, einheit: 'V' }];
  let bewertung;
  if (da(grenze)) bewertung = proz <= grenze + 1e-9
    ? { ok: true, text: `Innerhalb der eingestellten ${fmt(grenze)} %.` }
    : { ok: false, text: `Über den eingestellten ${fmt(grenze)} %.` };
  return { werte: { dU, proz, Uende: U - dU }, ergebnisse, formeln, schritte, bewertung, hinweise: HINWEIS_DU };
}

export const QUERSCHNITTE = [0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240, 300];
export function querschnitt({ netz, U, I, L, cos = 1, kappa, temp = 20, alpha = 0.00393, grenze }) {
  positiv({ 'Spannung U': U, 'Strom I': I, 'Länge L': L, 'Zulässiger Spannungsfall': grenze, 'Leitfähigkeit': kappa });
  if (grenze >= 100) throw new RechenFehler('Der zulässige Spannungsfall muss unter 100 % liegen.');
  if (netz === 'dc') cos = 1; else pruefCos(cos);
  const kT = kappaBei(kappa, temp, alpha), t = duText(netz), dU = U * grenze / 100;
  const Amin = t.k * L * I * cos / (kT * dU);
  const Anorm = QUERSCHNITTE.find(q => q >= Amin - 1e-9);
  const formeln = ['ΔU = U · Δu / 100 %', t.f.replace('ΔU = ', 'A = ').replace('(κ · A)', '(κ · ΔU)')], schritte = [];
  if (temp !== 20) { formeln.unshift('κ = κ20 / (1 + α · (T − 20 °C))'); schritte.push(`κ = ${fmt(kappa)} / (1 + ${fmt(alpha)} · (${fmt(temp)} − 20)) = ${fmt(kT)} m/(Ω·mm²)`); }
  schritte.push(`ΔU = ${fmt(U)} V · ${fmt(grenze)} / 100 = ${fmt(dU)} V`,
    `A = ${t.t} · ${fmt(L)} m · ${fmt(I)} A${t.c ? ' · ' + fmt(cos) : ''} / (${fmt(kT)} · ${fmt(dU)} V) = ${fmt(Amin)} mm²`);
  const ergebnisse = [{ name: 'Rechnerischer Mindestquerschnitt', wert: Amin, einheit: 'mm²' }];
  if (Anorm) {
    const e = t.k * L * I * cos / (kT * Anorm);
    schritte.push(`Nächster Normquerschnitt: ${fmt(Anorm)} mm² → ΔU = ${fmt(e)} V = ${fmt(e / U * 100)} %`);
    ergebnisse.unshift({ name: 'Nächster Normquerschnitt', wert: Anorm, einheit: 'mm²' });
  }
  return { werte: { Amin, Anorm }, ergebnisse, formeln, schritte,
    warnung: 'Das ist nur der Querschnitt für den Spannungsfall. Strombelastbarkeit (Verlegeart, Häufung, Temperatur), Überlast- und Kurzschlussschutz, Abschaltbedingung und Mindestquerschnitte sind extra zu prüfen.',
    hinweise: [...(Anorm ? [] : ['Kein einzelner Normquerschnitt bis 300 mm² reicht aus.']), ...HINWEIS_DU] };
}

// ---------- Einheiten ----------
const vor = (e, liste) => Object.fromEntries(liste.map(p => [p + e, { p: 1e-12, n: 1e-9, 'µ': 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6, G: 1e9 }[p]]));
export const EINHEITEN = {
  'Spannung': vor('V', ['µ', 'm', '', 'k']),
  'Strom': vor('A', ['µ', 'm', '', 'k']),
  'Widerstand': vor('Ω', ['m', '', 'k', 'M', 'G']),
  'Leistung': { ...vor('W', ['m', '', 'k', 'M']), PS: 735.49875 },
  'Energie': { J: 1, kJ: 1e3, Wh: 3600, kWh: 3.6e6, MWh: 3.6e9 },
  'Kapazität': vor('F', ['p', 'n', 'µ', 'm', '']),
  'Induktivität': vor('H', ['µ', 'm', '']),
  'Frequenz': vor('Hz', ['', 'k', 'M']),
  'Länge': { mm: 1e-3, cm: 1e-2, m: 1, km: 1e3, Zoll: 0.0254 },
  'Zeit': { ms: 1e-3, s: 1, min: 60, h: 3600 },
  'Drehmoment': { 'Nm': 1, 'Ncm': 0.01, 'kNm': 1000 }
};
// Auswahl je Eingabefeld: Grundeinheit -> wählbare Einheiten
export const EINHEIT_WAHL = { V: ['mV', 'V', 'kV'], A: ['mA', 'A', 'kA'], mA: ['mA', 'A'], 'Ω': ['mΩ', 'Ω', 'kΩ', 'MΩ'], 'MΩ': ['kΩ', 'MΩ', 'GΩ'], W: ['W', 'kW', 'MW', 'PS'], m: ['cm', 'm', 'km'], mm: ['mm', 'cm', 'm'], ms: ['ms', 's'] };
export function faktor(von, nach) { for (const t of Object.values(EINHEITEN)) if (von in t && nach in t) return t[von] / t[nach]; return 1; }
// Rundet Rechenrauschen weg, das beim Umrechnen entsteht (0,2 * 1000 usw.)
export const umrechnen = (w, von, nach) => von === nach ? w : Number((w * faktor(von, nach)).toPrecision(12));

export function einheiten({ groesse, von, nach, wert }) {
  const t = EINHEITEN[groesse];
  if (!Number.isFinite(wert)) throw new RechenFehler('Bitte einen Wert eingeben.');
  const e = wert * t[von] / t[nach], f = t[von] / t[nach];
  return {
    werte: { e }, ergebnisse: [{ name: 'Ergebnis', wert: e, einheit: nach }],
    formeln: [`1 ${von} = ${fmt(f, 7)} ${nach}`], schritte: [`${fmt(wert, 7)} ${von} · ${fmt(f, 7)} = ${fmt(e, 7)} ${nach}`],
    hinweise: [], alle: Object.keys(t).map(k => ({ einheit: k, wert: wert * t[von] / t[k] }))
  };
}

// ---------- Schaltschrank: Erwärmung und Kühlbedarf ----------
// Maße in mm, Formeln für die wirksame Oberfläche nach IEC 890 (laut Rittal-Unterlage)
export function schrankklima({ H, B, T, aufstellung = 'frei', Pv, tu, ti, k }) {
  positiv({ 'Höhe': H, 'Breite': B, 'Tiefe': T, 'Verlustleistung': Pv, 'Wärmedurchgang k': k });
  if (!Number.isFinite(tu)) throw new RechenFehler('Bitte Umgebungstemperatur eingeben.');
  const h = H / 1000, b = B / 1000, t = T / 1000, wand = aufstellung === 'wand';
  const A = wand ? 1.4 * b * (h + t) + 1.8 * t * h : 1.8 * h * (b + t) + 1.4 * b * t;
  const dT = Pv / (k * A), tInnen = tu + dT;
  const formeln = [wand ? 'A = 1,4 · B · (H + T) + 1,8 · T · H' : 'A = 1,8 · H · (B + T) + 1,4 · B · T', 'ΔT = Pv / (k · A)'];
  const schritte = [
    (wand ? `A = 1,4 · ${fmt(b)} · (${fmt(h)} + ${fmt(t)}) + 1,8 · ${fmt(t)} · ${fmt(h)}` : `A = 1,8 · ${fmt(h)} · (${fmt(b)} + ${fmt(t)}) + 1,4 · ${fmt(b)} · ${fmt(t)}`) + ` = ${fmt(A)} m²`,
    `ΔT = ${fmt(Pv)} W / (${fmt(k)} · ${fmt(A)} m²) = ${fmt(dT)} K`, `Innen = ${fmt(tu)} °C + ${fmt(dT)} K = ${fmt(tInnen)} °C`];
  const ergebnisse = [{ name: 'Mittlere Innentemperatur ohne Kühlung', wert: tInnen, einheit: '°C' }, { name: 'Erwärmung ΔT', wert: dT, einheit: 'K' }, { name: 'Wirksame Oberfläche', wert: A, einheit: 'm²' }];
  let Qe, bewertung;
  if (Number.isFinite(ti)) {
    Qe = Pv - k * A * (ti - tu);
    formeln.push('Qk = Pv − k · A · (Ti − Tu)');
    schritte.push(`Qk = ${fmt(Pv)} − ${fmt(k)} · ${fmt(A)} · (${fmt(ti)} − ${fmt(tu)}) = ${fmt(Qe)} W`);
    if (Qe > 0) ergebnisse.push({ name: `Nötige Kühlleistung für ${fmt(ti)} °C`, wert: Qe, einheit: 'W' });
    bewertung = Qe > 0 ? { ok: false, text: 'Ohne Lüftung oder Kühlung wird die gewünschte Innentemperatur rechnerisch überschritten.' }
      : { ok: true, text: 'Die Wärme geht rechnerisch über die Schrankoberfläche ab.' };
  }
  return { werte: { A, dT, tInnen, Qe }, ergebnisse, formeln, schritte, bewertung,
    hinweise: ['Näherung für einen geschlossenen, lackierten Stahlblechschrank ohne Sonne. Wärmenester direkt über Geräten sind heißer als der Mittelwert.', 'Zulässige Temperatur der Geräte im Datenblatt nachsehen.'] };
}