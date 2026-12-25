// Diagnose-Regeln: reine Funktionen, keine Oberfläche, keine Datenbank.
// Eingabe: Stromkreis-Daten, alle Messungen des Stromkreises, Grenzwerte.
// Ausgabe: Befunde. Ein Befund ist ein HINWEIS, nie eine Bestätigung oder Freigabe.
//
// Befund: { stufe, typ, titel, wert, vergleich, ursachen[], ort{klar,text}, weiter[], limits[], keys[], ts }
// stufe: 3 = dringend prüfen, 2 = auffällig, 1 = Hinweis, 0 = Messung selbst prüfen (unplausibel)
import { fmt } from './calc.js';
import { MESSARTEN, feldName, feldEinheit, posName } from './messarten.js';

const TAG = 86400000, W3 = Math.sqrt(3);
export const zahlVon = m => !m ? undefined : m.op === 'OL' ? Infinity : Number.isFinite(m.v) ? m.v : undefined;
const da = x => x !== undefined && x !== null && !Number.isNaN(x);
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
export const messText = (m, einheit) => !m ? '–' : m.op === 'OL' ? 'kein Durchgang (OL)' : `${m.op === '>' ? '> ' : ''}${fmt(m.v)} ${einheit}`;
const liste = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];

// Neuester Stand je Messart, Messpunkt und Zustand. Fehlende Werte werden aus älteren
// Messungen am selben Punkt ergänzt, damit eine Nachmessung nicht andere Fehler verdeckt.
export function gruppen(messungen, tage) {
  const m = new Map();
  for (const x of [...messungen].sort((a, b) => b.ts - a.ts)) {
    const ort = (x.ort || '').trim().toLowerCase();
    const id = [x.typ, x.pos || '', x.pos === 'zwischen' || !x.pos ? ort : '', x.zustand || ''].join('|');
    let g = m.get(id);
    if (!g) m.set(id, g = { id, typ: x.typ, pos: x.pos || '', ort: x.ort || '', zustand: x.zustand || '', ts: x.ts, w: {}, von: {}, extra: {}, extraTs: {} });
    for (const [k, w] of Object.entries(x.werte || {})) if (!(k in g.w) && da(zahlVon(w))) { g.w[k] = w; g.von[k] = x; }
    const ex = { ...(x.extra || {}) };
    if (x.typ === 'rcd' && !ex.ausgeloest && ['ia', 't1', 't5'].some(k => da(zahlVon(x.werte?.[k])))) ex.ausgeloest = 'ja';
    for (const [k, w] of Object.entries(ex)) if (!(k in g.extra) && da(w) && w !== '') { g.extra[k] = w; g.extraTs[k] = x.ts; }
  }
  for (const g of m.values()) {
    g.z = k => zahlVon(g.w[k]);
    // Nur Werte, die zeitlich zusammenpassen, dürfen miteinander verglichen werden.
    g.n = k => g.von[k] && Math.abs(g.ts - g.von[k].ts) <= tage * TAG ? zahlVon(g.w[k]) : undefined;
    g.gt = k => g.w[k]?.op === '>';
    g.wo = g.ort ? `${g.ort}${g.pos ? ` (${posName(g.pos)})` : ''}` : g.pos ? posName(g.pos) : 'ohne Ortsangabe';
  }
  return [...m.values()];
}

export function sollwerte(kreis, L) {
  const k = kreis || {}, sys = k.system || '3';
  const kappa = k.material === 'al' ? L.kappaAl : L.kappaCu;
  const U0 = k.u0 || (sys === 'dc' ? 24 : 230);
  const r = A => k.laenge > 0 && A > 0 ? k.laenge / (kappa * A) : undefined;
  const Ape = k.ape || k.a;
  const verteil = !!k.verteilung || k.in > 32;
  const mId = { B: 'mB', C: 'mC', D: 'mD', G: 'mG' }[k.schutz], m = mId && (verteil ? L.mV : L[mId]);
  const Ia = k.ia > 0 ? k.ia : m && k.in > 0 ? m * k.in : undefined;
  const mLimit = k.ia > 0 || !mId ? null : verteil ? 'mV' : mId;
  const Ull = sys === '3' ? U0 * W3 : U0;
  const selv = !!k.selv;
  const isoId = selv ? 'isoMinSelv' : Ull > 505 ? 'isoMin1000' : 'isoMin';
  return { verteil, sys, U0, Ull, Rl: r(k.a), Rpe: r(Ape), Ia, mLimit, ZsRoh: Ia ? U0 / Ia : undefined, Zs: Ia ? U0 / Ia * L.zsFaktor : undefined, iso: L[isoId], isoId, testU: selv ? 250 : Ull > 505 ? 1000 : 500 };
}

// Eingrenzung über mehrere Messpunkte. schlecht(g) => true | false | undefined
function eingrenzen(alle, typ, schlecht, tage, bezug) {
  const g = alle.filter(x => x.typ === typ && Math.abs(x.ts - bezug.ts) <= tage * TAG).map(x => ({ g: x, s: schlecht(x) })).filter(x => x.s !== undefined);
  const an = g.filter(x => x.g.pos === 'anfang'), zw = g.filter(x => x.g.pos === 'zwischen'), en = g.filter(x => x.g.pos === 'ende');
  const gut = a => a.length > 0 && a.every(x => !x.s), schl = a => a.some(x => x.s);
  if (schl(an)) return { klar: true, davor: true, text: 'Der Wert ist schon am Schrankabgang auffällig. Die Ursache liegt eher davor oder direkt am Abgang: Einspeisung, Vorsicherung, Schutzgerät, Klemmen im Schrank.' };
  if (gut(an) && schl(zw)) {
    const z = zw.filter(x => x.s).map(x => x.g.wo);
    return { klar: true, text: `Am Schrankabgang ist der Wert gut, bei „${z[0]}“ nicht mehr. Der Fehler liegt am ehesten auf der Strecke dazwischen.` };
  }
  if (gut(zw) && schl(en)) return { klar: true, text: `Bei „${zw[0].g.wo}“ ist der Wert noch gut, am Verbraucher nicht mehr. Der Fehler liegt am ehesten auf dem letzten Stück oder am Anschluss des Verbrauchers.` };
  if (gut(an) && schl(en)) return { klar: true, text: 'Am Schrankabgang ist der Wert gut, am Verbraucher nicht mehr. Der Fehler liegt am ehesten auf der Strecke dazwischen: Abgangsklemme, Kabel, Zwischenklemmen oder Anschlusskasten.' };
  return null;
}
const ORT_OFFEN = 'Aus den vorhandenen Messungen ist der genaue Ort nicht bestimmbar.';
const offen = (t = '') => ({ klar: false, text: ORT_OFFEN + (t ? ' ' + t : '') });

export function diagnose(kreis, messungen, L) {
  const alle = gruppen(messungen || [], L.tage), S = sollwerte(kreis, L), out = [];
  const nah = (a, b) => a && b && Math.abs(a.ts - b.ts) <= L.tage * TAG;
  const add = (g, b) => out.push({
    typ: g.typ, ts: Math.max(...(b.keys || []).map(k => g.von[k]?.ts || 0), 0) || g.ts, wo: g.wo, zustand: g.zustand, ursachen: [], weiter: [], limits: [], keys: [], vergleich: '', ort: offen(), ...b
  });
  const N = (typ, k) => feldName(typ, k, S.sys);
  const M = (g, k) => messText(g.w[k], feldEinheit(g.typ, k));
  const werte = (g, ks) => ks.map(k => `${N(g.typ, k)}: ${M(g, k)}`).join(' · ');
  const ph = S.sys === '3' ? ['L1', 'L2', 'L3'] : ['L1'];
  const pName = p => S.sys === '1' && p === 'L1' ? 'L' : p;
  const finde = (typ, filter = () => true) => alle.filter(g => g.typ === typ && filter(g));

  const REGELN = { iso, durchgang, pe, zs, spannung, drehfeld, rcd, widerstand, strom };
  for (const g of alle) REGELN[g.typ]?.(g);
  trend();
  return out.sort((a, b) => (b.stufe || 0.5) - (a.stufe || 0.5) || b.ts - a.ts);

  // ================= Isolation =================
  function iso(g) {
    const gegenPE = (S.sys === 'dc' ? ['P-PE', 'M-PE'] : [...ph.map(p => p + '-PE'), 'N-PE']).filter(k => da(g.z(k)));
    const unter = S.sys === 'dc' ? ['P-M'] : ['L1-L2', 'L2-L3', 'L1-L3', ...ph.map(p => p + '-N')];
    const untereinander = unter.filter(k => da(g.z(k)));
    // Prüfspannung
    const tu = Number(g.extra.testU);
    if (tu && tu < S.testU) add(g, { stufe: 0, titel: `Mit ${tu} V geprüft, üblich wären hier ${S.testU} V`, wert: `Prüfspannung ${tu} V`, keys: [...gegenPE, ...untereinander], limits: [S.isoId],
      ursachen: ['Prüfspannung am Messgerät zu niedrig gewählt', 'Absichtlich reduziert, z. B. wegen Überspannungsableitern (SPD) oder Elektronik'],
      weiter: [`Wenn möglich mit ${S.testU} V wiederholen. Vorher SPD und empfindliche Geräte abklemmen.`], ort: { klar: false, text: 'Betrifft die Messung, nicht die Anlage.' } });
    // ">" unterhalb des Grenzwerts sagt nichts aus
    for (const k of [...gegenPE, ...untereinander]) if (g.gt(k) && g.z(k) < S.iso) add(g, { stufe: 0, titel: 'Messbereich reicht für eine Bewertung nicht aus', wert: `${N('iso', k)}: ${M(g, k)}`, vergleich: `Mindestwert ${fmt(S.iso)} MΩ`, keys: [k], limits: [S.isoId], weiter: ['Höheren Messbereich wählen und neu messen.'], ort: { klar: false, text: 'Betrifft die Messung.' } });

    const tief = gegenPE.filter(k => !g.gt(k) && g.z(k) < S.iso);
    const partner = finde('iso', x => x !== g && x.pos === g.pos && nah(x, g) && x.zustand && x.zustand !== g.zustand)[0];
    if (tief.length) {
      const min = Math.min(...tief.map(k => g.z(k))), max = Math.max(...tief.map(k => g.z(k)));
      const b = { stufe: 3, keys: tief, limits: [S.isoId], wert: werte(g, tief), vergleich: `Eingestellter Mindestwert ${fmt(S.iso)} MΩ` };
      const next = ['Verbraucher allpolig abklemmen und dieselbe Messung wiederholen.', 'Kabel an beiden Enden abklemmen und jede Ader einzeln gegen PE messen.', 'An Zwischenklemmen auftrennen und abschnittsweise messen, bis der schlechte Abschnitt übrig bleibt.'];
      const pGut = partner && tief.every(k => da(partner.z(k)) && partner.z(k) >= S.iso), pSchlecht = partner && tief.some(k => da(partner.z(k)) && partner.z(k) < S.iso);
      let ort = null;
      if (g.zustand === 'an' && pGut) ort = { klar: true, text: 'Ohne Verbraucher ist die Isolation gut, mit Verbraucher schlecht. Der Fehler liegt am ehesten im Verbraucher oder in seinem Anschlusskasten.' };
      else if (g.zustand === 'ab' || pSchlecht) ort = { klar: true, text: 'Der Wert ist auch mit abgeklemmtem Verbraucher schlecht. Der Fehler liegt am ehesten in Leitung, Klemmen oder Schrankverdrahtung. Welche Stelle genau, zeigt erst das Auftrennen.' };
      const nurN = tief.length === 1 && tief[0] === 'N-PE';
      const alleTief = gegenPE.length > 1 && tief.length === gegenPE.length;
      if (nurN) { b.titel = min < 0.01 ? 'N und PE sind praktisch verbunden' : 'Isolation N gegen PE zu niedrig';
        b.ursachen = ['N nicht vom PE getrennt (Brücke im Schrank, PEN-Aufteilung noch geschlossen)', 'N und PE an einer Klemme oder im Verbraucher vertauscht bzw. verbunden', 'N-Ader beschädigt oder eingeklemmt', 'N anderer Stromkreise hängt noch an derselben Schiene'];
        next.unshift('N des Stromkreises einzeln von der N-Schiene lösen und neu messen.');
      } else if (alleTief && max / Math.max(min, 1e-6) < 3) { b.titel = 'Alle Leiter haben schlechte Isolation gegen PE';
        b.ursachen = [...(g.zustand !== 'ab' ? ['Fehler im angeschlossenen Verbraucher (Wicklungen und Heizkörper verbinden die Leiter, darum zeigen alle denselben Wert)'] : []), 'Feuchtigkeit in Klemmkasten, Stecker oder Kabel', 'Überspannungsableiter, Netzfilter oder Elektronik noch angeschlossen', 'Kabel gequetscht oder verschmort'];
        if (!ort) ort = offen('Weil der Verbraucher die Leiter verbindet, kann ein einzelner Fehler auf allen Leitern sichtbar sein.');
        next.splice(1, 0, 'SPD, Netzfilter und Elektronik abklemmen.');
      } else { const n = tief.map(k => N('iso', k).split(' ')[0]);
        b.titel = `Isolation zu niedrig: ${liste(n)} gegen PE`;
        b.ursachen = [`Ader ${liste(n)} beschädigt, eingeklemmt oder zu weit abisoliert`, 'Feuchtigkeit oder Schmutz an der Klemme', 'Verbindung zum Gehäuse, z. B. durch Litzendrähtchen oder Schraube'];
        if (g.zustand === 'an' && gegenPE.length > tief.length && !ort) ort = { klar: false, text: 'Nur ein Teil der Leiter ist betroffen, obwohl der Verbraucher angeklemmt ist. Das spricht eher für Leitung, Klemme oder ein offenes Schaltgerät als für den Verbraucher. Sicher ist das erst nach dem Abklemmen.' };
      }
      if (min < 0.001) b.ursachen.unshift('Nahezu satter Erdschluss, oder PE-Verbindung über die Messschaltung');
      if (g.zustand === 'ab') next.shift();
      add(g, { ...b, ort: ort || offen(), weiter: next });
    }
    // deutlich schlechter als die Nachbarn, aber noch über dem Mindestwert
    const okK = gegenPE.filter(k => !tief.includes(k) && da(g.n(k)));
    if (okK.length >= 2) {
      const ref = Math.max(...okK.map(k => g.n(k)));
      const aus = okK.filter(k => !g.gt(k) && g.n(k) * 10 < ref && g.n(k) < S.iso * 100);
      if (aus.length && aus.length < okK.length) add(g, { stufe: 2, titel: `${liste(aus.map(k => N('iso', k)))} deutlich schlechter als die anderen Leiter`, wert: werte(g, okK), vergleich: `Über dem Mindestwert ${fmt(S.iso)} MΩ, aber weniger als ein Zehntel des besten Leiters`, keys: aus, limits: [S.isoId],
        ursachen: ['Beginnende Feuchtigkeit oder Verschmutzung an einer Klemme', 'Aderisolierung angekratzt', 'Bauteil hängt nur an diesem Leiter (z. B. Lampe, Relais, Filter)'], weiter: ['Klemmen dieses Leiters ansehen und säubern.', 'Angeschlossene Bauteile abklemmen und neu messen.', 'Messung später wiederholen und den Verlauf beobachten.'] });
    }
    // Leiter untereinander
    const u = untereinander.filter(k => !g.gt(k) && g.z(k) < S.iso);
    if (u.length) {
      if (g.zustand === 'an') add(g, { stufe: 0, titel: 'Leiter gegeneinander: Messung geht durch den Verbraucher', wert: werte(g, u), keys: u, limits: [S.isoId], ursachen: ['Wicklung, Heizung oder Netzteil verbindet die Leiter. Der niedrige Wert ist dann normal.'], weiter: ['Verbraucher abklemmen, Schalter schließen und neu messen.'], ort: { klar: false, text: 'So nicht bewertbar.' } });
      else add(g, { stufe: 3, titel: `Isolation zwischen den Leitern zu niedrig: ${liste(u.map(k => N('iso', k)))}`, wert: werte(g, u), vergleich: `Eingestellter Mindestwert ${fmt(S.iso)} MΩ`, keys: u, limits: [S.isoId],
        ursachen: [...(g.zustand !== 'ab' ? ['Ein Verbraucher, eine Lampe oder ein Netzteil ist noch angeschlossen'] : []), 'Kabel gequetscht oder verschmort', 'Falsche Brücke in der Klemmleiste', 'Feuchtigkeit zwischen den Klemmen'],
        ort: g.zustand === 'ab' ? { klar: true, text: 'Verbraucher ist abgeklemmt: Fehler am ehesten in Leitung, Klemmleiste oder Schrankverdrahtung.' } : offen('Zuerst klären, ob noch ein Verbraucher angeschlossen ist.'), weiter: ['Kabel beidseitig abklemmen und nur das Kabel messen.', 'Klemmleiste auf falsche Brücken prüfen.'] });
    }
  }

  // ================= Durchgang =================
  function leiterErwartet(R) { return R === undefined ? undefined : R * L.rFaktor + L.rZuschlag; }
  function durchgang(g) {
    const ks = Object.keys(g.w), off = ks.filter(k => g.z(k) === Infinity), zu = ks.filter(k => g.z(k) !== Infinity);
    if (off.length) {
      const loc = eingrenzen(alle, 'durchgang', x => { const v = off.map(k => x.z(k)).filter(da); return v.length ? v.some(y => y === Infinity) : undefined; }, L.tage, g);
      add(g, { stufe: 3, titel: `Kein Durchgang: ${liste(off.map(k => N('durchgang', k)))}`, wert: werte(g, ks), keys: off,
        ursachen: off.length === ks.length && ks.length > 1 ? ['Falsches Kabel oder falsche Klemme gemessen', 'Schalter, Schütz oder Sicherung im Weg offen', 'Kabel komplett unterbrochen'] : ['Ader gebrochen oder nicht aufgelegt', 'Ader auf falscher Klemme (vertauscht)', 'Klemme klemmt auf der Isolierung', 'Schaltkontakt oder Sicherung im Weg offen'],
        ort: loc || offen(), weiter: ['Leitungsweg an der nächsten Zwischenklemme halbieren: von dort in beide Richtungen messen.', 'Aderbeschriftung mit dem Schaltplan vergleichen.', 'Alle Schaltgeräte im Weg schließen oder überbrücken (nur spannungsfrei).'] });
    }
    const vergl = zu.filter(k => da(g.n(k)) && !(k === 'N' && kreis.an && kreis.an !== kreis.a));
    if (vergl.length >= 2) {
      const med = vergl.length === 2 ? Math.min(...vergl.map(g.n)) : median(vergl.map(g.n)), hoch = vergl.filter(k => g.n(k) > med * L.rFaktor + L.rZuschlag);
      if (hoch.length) add(g, { stufe: 2, titel: `${liste(hoch.map(k => N('durchgang', k)))} hochohmiger als die anderen Leiter`, wert: werte(g, vergl), vergleich: `Vergleichswert der übrigen Leiter ${fmt(med)} Ω`, keys: hoch, limits: ['rFaktor', 'rZuschlag'],
        ursachen: ['Lockere oder oxidierte Klemme in diesem Leiter', 'Aderendhülse schlecht gepresst, einzelne Litzen abgerissen', 'Schaltkontakt mit Übergangswiderstand', 'Messspitze schlecht aufgesetzt'], weiter: ['Messung mit blanker Kontaktstelle wiederholen.', 'Klemmen dieses Leiters nachziehen und einzeln überbrückend messen.'] });
    }
    const soll = leiterErwartet(S.Rl);
    if (soll && zu.length && g.pos === 'ende') {
      const h = zu.filter(k => g.z(k) > soll);
      if (h.length === zu.length) add(g, { stufe: 2, titel: 'Leiterwiderstand höher als Länge und Querschnitt erwarten lassen', wert: werte(g, h), vergleich: `Gerechnet ${fmt(S.Rl)} Ω, auffällig ab ${fmt(soll)} Ω`, keys: h, limits: ['kappaCu', 'rFaktor', 'rZuschlag'],
        ursachen: ['Leitung länger oder dünner als eingetragen', 'Messleitungen nicht abgeglichen', 'Gemeinsame Übergangsstelle, z. B. Steckverbinder', 'Hin- und Rückleiter zusammen gemessen'], weiter: ['Messleitungen kurzschließen und Nullabgleich machen.', 'Länge und Querschnitt im Stromkreis kontrollieren.'] });
    }
  }

  // ================= Schutzleiter =================
  function pe(g) {
    const r = g.z('PE'); if (!da(r)) return;
    const soll = leiterErwartet(S.Rpe), lim = soll ?? L.peRicht;
    const vgl = soll ? `Gerechnet ${fmt(S.Rpe)} Ω, auffällig ab ${fmt(soll)} Ω` : `Allgemeiner Richtwert ${fmt(L.peRicht)} Ω, weil Länge oder Querschnitt fehlt`;
    const limits = soll ? [kreis.material === 'al' ? 'kappaAl' : 'kappaCu', 'rFaktor', 'rZuschlag'] : ['peRicht'];
    const loc = eingrenzen(alle, 'pe', x => { const v = x.z('PE'); return !da(v) ? undefined : v === Infinity || v > (x.pos === 'ende' ? lim : Math.max(L.rZuschlag, lim)); }, L.tage, g);
    const next = ['Vom Schrank aus Punkt für Punkt messen: PE-Schiene, Abgangsklemme, Zwischenklemme, Gehäuse.', 'PE-Klemmen auf festen Sitz, Lack und Korrosion ansehen.', 'Danach Schleifenimpedanz L gegen PE und L gegen N vergleichen.'];
    if (r === Infinity) return add(g, { stufe: 3, titel: 'Schutzleiter ohne Durchgang', wert: M(g, 'PE'), vergleich: vgl, keys: ['PE'], limits, ort: loc || offen(), weiter: next,
      ursachen: ['PE nicht aufgelegt oder Ader unterbrochen', 'Messspitze auf Lack oder Eloxal', 'Gemessenes Teil gar nicht mit PE verbunden (z. B. Schutzklasse II)'] });
    if (g.gt('PE') || r > lim) return add(g, { stufe: r > lim * 3 ? 3 : 2, titel: 'Schutzleiterwiderstand auffällig hoch', wert: M(g, 'PE'), vergleich: vgl, keys: ['PE'], limits, ort: loc || offen(), weiter: ['Messleitungen abgleichen und auf blankem Metall neu messen.', ...next],
      ursachen: ['Lockere oder korrodierte PE-Klemme', 'Lack unter der Erdungsschraube, Kontaktscheibe fehlt', 'PE-Querschnitt kleiner oder Leitung länger als eingetragen', 'Messleitungswiderstand nicht abgezogen'] });
    if (S.Rpe > 0.1 && r < S.Rpe * 0.5 && g.pos === 'ende') add(g, { stufe: 0, titel: 'Schutzleiterwert niedriger als das Kabel allein haben kann', wert: M(g, 'PE'), vergleich: `Gerechnet nur für das Kabel ${fmt(S.Rpe)} Ω`, keys: ['PE'], limits: ['kappaCu'],
      ursachen: ['Parallelweg über Maschinengestell, Potentialausgleich, Schirm oder Rohre', 'Eingetragene Länge oder Querschnitt stimmt nicht'], weiter: ['Wenn der PE im Kabel selbst nachgewiesen werden soll: PE an einem Ende abklemmen und nur die Ader messen (nur spannungsfrei!).'], ort: { klar: false, text: 'Achtung: Ein Parallelweg kann einen unterbrochenen PE im Kabel verdecken.' } });
  }

  // ================= Schleifenimpedanz =================
  function zs(g) {
    const pk = ph.map(p => p + '-PE').filter(k => da(g.z(k))), nk = ph.map(p => p + '-N').filter(k => da(g.z(k)));
    const next = ['Am Schrankabgang direkt hinter dem Schutzgerät messen und vergleichen.', 'Zi (L gegen N) mitmessen, um PE-Weg und Außenleiter zu trennen.', 'Klemmen im Fehlerweg prüfen: Außenleiter, PE-Schiene, Zwischenklemmen.'];
    const zsLimits = [...(S.mLimit ? [S.mLimit] : []), 'zsFaktor'];
    const istTT = kreis.netz === 'TT';
    if (pk.length && istTT && kreis.idn > 0) {
      // Österreich: Zs <= U0 / (5 * IΔn) und <= 100 Ω, der kleinere Wert zählt
      const r5 = S.U0 / (L.ttFaktor * kreis.idn / 1000), ra = Math.min(r5, L.ttMax), h = pk.filter(k => g.z(k) > ra);
      if (h.length) add(g, { stufe: 3, titel: 'TT-Netz: Schleife zu hochohmig für den eingetragenen RCD', wert: werte(g, h), vergleich: `U0 / (${fmt(L.ttFaktor)} · IΔn) = ${fmt(r5)} Ω, höchstens aber ${fmt(L.ttMax)} Ω. Es zählt der kleinere Wert: ${fmt(ra)} Ω`, keys: h, limits: ['ttFaktor', 'ttMax'], ursachen: ['Erder schlecht oder ausgetrocknet', 'Erdungsleitung oder PE unterbrochen', 'Lockere Klemme an der Haupterdungsschiene'], weiter: ['Erdungswiderstand messen.', 'PE vom Verbraucher bis zur Haupterdungsschiene prüfen.'] });
    } else if (pk.length && istTT) add(g, { stufe: 1, titel: 'TT-Netz: RCD-Daten fehlen für die Bewertung', wert: werte(g, pk), keys: pk, weiter: ['IΔn des RCD im Stromkreis eintragen.'], ort: { klar: false, text: 'Noch nicht bewertbar.' } });
    else if (pk.length && kreis.netz === 'IT') add(g, { stufe: 1, titel: 'IT-Netz: automatische Bewertung nicht möglich', wert: werte(g, pk), keys: pk, weiter: ['Isolationsüberwachung und Bedingungen für den zweiten Fehler nach Anlagendokumentation prüfen.'], ort: { klar: false, text: 'Diese Version bewertet Zs nur für TN und TT.' } });
    else if (pk.length && !S.Ia) add(g, { stufe: 1, titel: 'Schleifenimpedanz noch nicht bewertbar', wert: werte(g, pk), keys: pk, weiter: ['Schutzgerät (Typ und In) oder den Abschaltstrom Ia laut Datenblatt im Stromkreis eintragen.'], ort: { klar: false, text: 'Ohne Daten des Schutzgeräts gibt es keinen Vergleichswert.' } });

    const lim = !istTT && kreis.netz !== 'IT' ? S.Zs : undefined;
    const hoch = lim ? pk.filter(k => g.z(k) > lim || g.gt(k)) : [];
    const alleN = nk.length ? nk.map(g.n).filter(da) : [], alleP = pk.map(g.n).filter(da);
    // Wo im Weg? Zs gegen Zi
    const pfad = () => {
      if (!alleN.length || !alleP.length) return null;
      const paar = ph.filter(p => da(g.n(p + '-PE')) && da(g.n(p + '-N')));
      if (!paar.length) return null;
      const d = paar.map(p => g.n(p + '-PE') - g.n(p + '-N')), zi = Math.max(...paar.map(p => g.n(p + '-N')));
      const spielraum = 0.3 + zi * 0.5;
      if (d.every(x => x > spielraum)) return { art: 'pe', text: 'L gegen N ist deutlich besser als L gegen PE. Der Außenleiter ist damit eher in Ordnung, der Fehler liegt am ehesten im Schutzleiterweg.' };
      if (paar.length > 1 && d.some(x => x > spielraum)) return { art: 'mess', text: 'Der Unterschied zwischen Zs und Zi betrifft nicht alle Außenleiter gleich. PE ist für alle derselbe, das passt nicht ganz zusammen: Messung wiederholen.' };
      return { art: 'l', text: 'L gegen N ist ähnlich hoch. Der Fehler liegt eher im Außenleiter, in der Zuleitung oder die Leitung ist einfach lang bzw. dünn.' };
    };
    const strecke = lim && hoch.length ? eingrenzen(alle, 'zs', x => { const v = hoch.map(k => x.z(k)).filter(da); return v.length ? v.some(y => y > lim) : undefined; }, L.tage, g) : null;
    if (hoch.length) {
      const p = pfad(), roh = hoch.some(k => g.z(k) > S.ZsRoh);
      const rcdDa = kreis.idn > 0;
      add(g, { stufe: roh && !rcdDa ? 3 : 2, titel: roh ? 'Schleifenimpedanz zu hoch: Überstromschutz löst evtl. nicht rechtzeitig aus' : 'Schleifenimpedanz über dem Wert mit Sicherheitsreserve', wert: werte(g, hoch), keys: hoch, limits: zsLimits,
        vergleich: `U0 / Ia = ${fmt(S.U0)} V / ${fmt(S.Ia)} A = ${fmt(S.ZsRoh)} Ω, mit Faktor ${fmt(L.zsFaktor, 3)}: ${fmt(lim)} Ω`,
        ursachen: [...(p?.art === 'pe' ? ['Lockere oder korrodierte PE-Verbindung', 'PE-Querschnitt zu klein'] : p?.art === 'l' ? ['Lockere Klemme im Außenleiter', 'Schütz- oder Schalterkontakt mit Übergangswiderstand', 'Hohe Netzimpedanz vor dem Schrank'] : ['Lockere Klemme im Außenleiter oder PE', 'Hohe Netzimpedanz vor dem Schrank']), 'Oft ist es eine schlechte Klemmstelle in diesem Stromkreis', 'Leitung zu lang oder Querschnitt zu klein für dieses Schutzgerät', 'Schutzgerät mit zu trägem Verhalten (z. B. C statt B)', ...(rcdDa ? ['Hinweis: Ein RCD ist eingetragen. Ob er die Abschaltung hier übernehmen darf, musst du anhand der Anlage und Norm beurteilen.'] : [])],
        ort: { klar: !!(p && p.art !== 'mess') || !!strecke, text: [strecke?.text, p?.text].filter(Boolean).join(' ') || ORT_OFFEN }, weiter: next });
    }
    // Außenleiter untereinander
    for (const [ks, name] of [[pk, 'PE'], [nk, 'N']]) {
      const v = ks.filter(k => da(g.n(k)));
      if (v.length < 3) continue;
      const med = median(v.map(g.n)), aus = v.filter(k => g.n(k) > med * 1.3 + 0.1);
      if (aus.length) { const andere = aus.every(k => { const o = k.replace(name === 'PE' ? '-PE' : '-N', name === 'PE' ? '-N' : '-PE'); const x = g.n(o); return !da(x) || x > med * 1.2; });
        add(g, { stufe: 2, titel: `${liste(aus.map(k => k.split('-')[0]))} hat höhere Schleifenimpedanz als die anderen Außenleiter`, wert: werte(g, v), vergleich: `Mittlerer Wert ${fmt(med)} Ω`, keys: aus, limits: [],
          ursachen: ['Lockere Klemme in diesem Außenleiter', 'Kontakt von Schütz, Motorschutz oder Sicherungshalter verschlissen', 'Messspitze schlecht aufgesetzt'],
          ort: andere ? { klar: true, text: `${name} ist für alle Außenleiter gemeinsam, darum liegt die Ursache am ehesten im Weg von ${liste(aus.map(k => k.split('-')[0]))} selbst. An welcher Klemme, zeigt erst die abschnittsweise Messung.` } : offen('Zs und Zi passen nicht zusammen, Messung wiederholen.'),
          weiter: ['Spannungsfall unter Last über jede Klemme und jeden Schaltkontakt dieses Außenleiters messen.', ...next.slice(0, 1)] }); }
    }
    // Zu gut um wahr zu sein
    if (g.pos === 'ende' && S.Rl && S.Rpe && S.Rl + S.Rpe > 0.2) {
      const kl = pk.filter(k => g.z(k) < (S.Rl + S.Rpe) * 0.7);
      if (kl.length) add(g, { stufe: 0, titel: 'Schleifenimpedanz kleiner als die Leitung allein', wert: werte(g, kl), vergleich: `Hin- und Rückweg der Leitung gerechnet ${fmt(S.Rl + S.Rpe)} Ω`, keys: kl, limits: ['kappaCu'], ursachen: ['Länge oder Querschnitt falsch eingetragen', 'Nicht am Leitungsende gemessen', 'Parallelweg über Gestell oder Potentialausgleich'], weiter: ['Messort und Leitungsdaten kontrollieren.'], ort: { klar: false, text: 'Betrifft eher Messung oder Leitungsdaten.' } });
    }
    // Schutzleiterwiderstand passt nicht zur Schleife
    const rp = finde('pe', x => x.pos === g.pos && g.pos && nah(x, g) && da(x.z('PE')))[0];
    if (rp && alleP.length) { const zmin = Math.min(...alleP), r = rp.z('PE');
      if (r > zmin * 1.3 + 0.1) add(g, { stufe: 0, titel: 'Schutzleiter und Schleifenimpedanz widersprechen sich', wert: `RPE ${messText(rp.w.PE, 'Ω')}, Zs ab ${fmt(zmin)} Ω`, vergleich: 'Die Schleife enthält den Schutzleiter und kann nicht kleiner sein', keys: pk, limits: [], ursachen: ['Messspitze bei der Schutzleitermessung schlecht aufgesetzt oder kein Nullabgleich', 'Parallelweg, der bei der Schleifenmessung mitwirkt', 'Unterschiedliche Messpunkte'], weiter: ['Schutzleiter am selben Punkt wie Zs neu messen.'], ort: { klar: false, text: 'Einer der beiden Werte stimmt vermutlich nicht.' } }); }
    // Anfang/Ende gegen gerechnete Leitung
    if (g.pos === 'ende' && S.Rl && S.Rpe) { const a = finde('zs', x => x.pos === 'anfang' && nah(x, g))[0];
      if (a) { const soll = (S.Rl + S.Rpe), zuv = pk.filter(k => da(a.z(k)) && g.z(k) - a.z(k) > soll * L.rFaktor + 2 * L.rZuschlag);
        if (zuv.length) add(g, { stufe: 2, titel: 'Schleifenimpedanz steigt auf der Strecke stärker als erwartet', wert: zuv.map(k => `${N('zs', k)}: ${M(a, k)} → ${M(g, k)}`).join(' · '), vergleich: `Für die Leitung gerechnet etwa ${fmt(soll)} Ω Zuwachs`, keys: zuv, limits: ['kappaCu', 'rFaktor', 'rZuschlag'], ursachen: ['Übergangswiderstand an Zwischenklemme oder Stecker', 'Leitung länger oder dünner als eingetragen'], ort: { klar: true, text: 'Die Ursache liegt am ehesten zwischen Schrankabgang und Messpunkt am Ende.' }, weiter: ['Zwischenklemmen einzeln prüfen.', 'Leitungslänge und Querschnitt kontrollieren.'] }); } }
  }

  // ================= Netzspannung =================
  function spannung(g) {
    const tol = L.uTol / 100, U0 = S.U0, z = g.n;
    if (S.sys === 'dc') { const u = z('P-M');
      if (da(u) && Math.abs(u - U0) > U0 * tol) add(g, { stufe: Math.abs(u) < U0 * 0.5 ? 3 : 2, titel: u < 0 ? 'Plus und Minus vertauscht' : Math.abs(u) < U0 * 0.5 ? 'Steuerspannung fehlt oder bricht ein' : u < U0 ? 'Gleichspannung zu niedrig' : 'Gleichspannung zu hoch', wert: M(g, 'P-M'), vergleich: `Nennspannung ${fmt(U0)} V ± ${fmt(L.uTol)} % (Toleranz hier: Gerätedatenblatt beachten)`, keys: ['P-M'], limits: ['uTol'], ursachen: u < 0 ? ['Messleitungen oder Adern vertauscht'] : u < U0 ? ['Netzteil überlastet oder in Strombegrenzung', 'Kurzschluss in einem Abgang', 'Zu langer oder dünner Leiter', 'Sicherung oder elektronischer Schutz ausgelöst'] : ['Netzteil falsch eingestellt oder defekt', 'Rückspeisung durch einen Antrieb'], ort: eingrenzen(alle, 'spannung', x => da(x.z('P-M')) ? Math.abs(x.z('P-M') - U0) > U0 * tol : undefined, L.tage, g) || offen(), weiter: ['Direkt am Netzteilausgang messen.', 'Abgänge einzeln abschalten und die Spannung beobachten.'] });
      return; }
    const un = ph.map(p => [p, z(p + '-N')]).filter(x => da(x[1])), up = ph.map(p => [p, z(p + '-PE')]).filter(x => da(x[1]));
    const npe = z('N-PE'), LL = S.sys === '3' ? ['L1-L2', 'L2-L3', 'L1-L3'].filter(k => da(z(k))) : [];
    const Ull = S.Ull, fehlt = u => u < U0 * 0.2, okU = u => Math.abs(u - U0) <= U0 * tol, okLL = u => Math.abs(u - Ull) <= Ull * tol;
    const ortFuer = keys => eingrenzen(alle, 'spannung', x => { const v = keys.map(k => x.z(k)).filter(da); if (!v.length) return undefined; return keys.some(k => da(x.z(k)) && !(LL.includes(k) || /^L\d-L\d$/.test(k) ? okLL(x.z(k)) : okU(x.z(k)))); }, L.tage, g);
    let erklaert = new Set();

    // 1~: L und N vertauscht / PE offen
    if (S.sys === '1') {
      const u = z('L1-N'), e = z('L1-PE');
      if (da(u) && da(e) && okU(u) && fehlt(e) && da(npe) && okU(npe)) { erklaert = new Set(['L1-PE', 'N-PE']); add(g, { stufe: 3, titel: 'L und N sind vertauscht', wert: werte(g, ['L1-N', 'L1-PE', 'N-PE']), keys: ['L1-PE', 'N-PE'], ursachen: ['L und N an einer Klemme oder Steckdose getauscht', 'Zuleitung falsch angeschlossen'], ort: ortFuer(['L1-PE']) || offen(), weiter: ['Schrittweise Richtung Einspeisung messen, bis die Zuordnung stimmt.'] }); }
    }
    // PE unterbrochen: L-N gut, L-PE auffällig
    const peAuf = up.filter(([p, u]) => !okU(u) && !erklaert.has(p + '-PE') && da(z(p + '-N')) && okU(z(p + '-N')));
    if (peAuf.length && peAuf.length === up.length && kreis.netz !== 'IT') {
      peAuf.forEach(([p]) => erklaert.add(p + '-PE')); erklaert.add('N-PE');
      add(g, { stufe: 3, titel: 'Schutzleiter hat keine sichere Verbindung', wert: werte(g, [...peAuf.map(([p]) => p + '-PE'), ...(da(npe) ? ['N-PE'] : [])]), vergleich: `L gegen N ist normal, L gegen PE sollte bei geerdetem Netz auch etwa ${fmt(U0)} V sein`, keys: peAuf.map(([p]) => p + '-PE'), limits: ['uTol'],
        ursachen: ['PE unterbrochen oder nicht aufgelegt (hochohmiges Messgerät zeigt dann Zwischenwerte)', 'Messspitze ohne Kontakt zum PE', 'IT-Netz oder Trenntrafo: dann ist das normal, Netzform im Stromkreis prüfen'], ort: ortFuer(peAuf.map(([p]) => p + '-PE')) || offen(), weiter: ['Sofort klären, Gehäuse nicht als sicher annehmen.', 'Schutzleiterdurchgang spannungsfrei messen.', 'Mit niederohmigem zweipoligem Spannungsprüfer gegenprüfen.'] });
    }
    if (S.sys === '3') {
      const n0 = un.filter(([, u]) => fehlt(u)), llOk = LL.length === 3 && LL.every(k => okLL(z(k)));
      // N unterbrochen
      if (un.length === 3 && llOk && un.some(([, u]) => !okU(u))) {
        const s = Math.max(...un.map(x => x[1])) - Math.min(...un.map(x => x[1]));
        if (s > U0 * 0.1) { un.forEach(([p]) => erklaert.add(p + '-N')); erklaert.add('N-PE');
          add(g, { stufe: 3, titel: 'Verdacht auf unterbrochenen Neutralleiter', wert: werte(g, [...un.map(([p]) => p + '-N'), ...LL]), vergleich: 'Außenleiter untereinander sind normal, gegen N aber stark verschoben', keys: un.map(([p]) => p + '-N'), limits: ['uTol'],
            ursachen: ['N-Klemme locker oder N unterbrochen', 'N-Trennklemme offen', 'PEN-Leiter in der Zuleitung unterbrochen (sehr gefährlich)', 'Messspitze ohne Kontakt zu N'], ort: ortFuer(un.map(([p]) => p + '-N')) || offen(), weiter: ['Einphasige Verbraucher sofort abschalten: Es kann Überspannung bis nahe der Leiterspannung anliegen.', 'N am Schrankeingang, an der N-Schiene und an der Abgangsklemme messen.', 'Kein N ohne Last beurteilen: N-Strom und Spannungsfall über die N-Klemme prüfen.'] }); }
      }
      // Außenleiter fehlt / Rückspannung
      const verd = un.filter(([p, u]) => !erklaert.has(p + '-N') && u < U0 * (1 - tol) && LL.length === 3 && LL.filter(k => k.includes(p)).every(k => !okLL(z(k))) && LL.filter(k => !k.includes(p)).every(k => okLL(z(k))));
      const weg = [...new Set([...n0.filter(([p]) => !erklaert.has(p + '-N')).map(x => x[0]), ...verd.map(x => x[0]), ...(!un.length ? up.filter(([p, u]) => fehlt(u) && !erklaert.has(p + '-PE')).map(x => x[0]) : [])])];
      const leicht = weg.length === 1 && da(z(weg[0] + '-N')) && z(weg[0] + '-N') > U0 * 0.8;
      if (weg.length && !leicht) { const ks = weg.flatMap(p => [p + '-N', p + '-PE', ...LL.filter(k => k.includes(p))]).filter(k => da(g.z(k)));
        ks.forEach(k => erklaert.add(k));
        const rueck = weg.some(p => da(z(p + '-N')) && !fehlt(z(p + '-N')));
        const alleWeg = weg.length === 3;
        add(g, { stufe: 3, titel: alleWeg ? 'Alle Außenleiter spannungslos' : `Außenleiter ${liste(weg)} fehlt${rueck ? ' (Rückspannung sichtbar)' : ''}`, wert: werte(g, [...new Set(ks)]), keys: [...new Set(ks)], limits: [],
          ursachen: alleWeg ? ['Schutzgerät oder Hauptschalter aus bzw. ausgelöst', 'Einspeisung fehlt', 'N-Bezug beim Messen fehlt'] : ['Sicherung oder ein Pol des Schutzgeräts ausgelöst', 'Schützkontakt oder Motorschutz-Pol defekt', 'Lockere Klemme oder Aderbruch in diesem Außenleiter', ...(rueck ? ['Die Restspannung kommt vermutlich über Motorwicklungen oder andere Verbraucher zurück'] : []), 'Fehler schon in der Einspeisung'],
          ort: ortFuer(weg.map(p => p + '-N').filter(k => da(z(k)))) || offen(), weiter: ['Vor und nach jedem Schaltgerät messen: Sicherung, Schütz, Motorschutz, Klemme.', 'Antriebe ausschalten: Motoren überhitzen bei zwei Außenleitern.', 'Messpunkt Schrankabgang und Verbraucher vergleichen.'] }); }
      // zwei Klemmen, ein Außenleiter
      for (const k of LL) { const [a, b] = k.split('-'); if (z(k) < Ull * 0.1 && da(z(a + '-N')) && da(z(b + '-N')) && okU(z(a + '-N')) && okU(z(b + '-N'))) { erklaert.add(k);
        add(g, { stufe: 3, titel: `${a} und ${b} führen denselben Außenleiter`, wert: werte(g, [k, a + '-N', b + '-N']), keys: [k], ursachen: ['Brücke oder Klemmfehler zwischen beiden Leitern', 'Einspeisung nur einphasig gebrückt', 'Rückspeisung über einen Verbraucher bei fehlendem Außenleiter'], ort: ortFuer([k]) || offen(), weiter: ['Brücken in Klemmleiste und Kammschiene kontrollieren.', 'Drehfeld prüfen: Es darf dann nicht erkennbar sein.'] }); } }
      // passt √3?
      for (const k of LL) { const [a, b] = k.split('-'), ua = z(a + '-N'), ub = z(b + '-N'); if (!da(ua) || !da(ub) || erklaert.has(k) || erklaert.has(a + '-N') || erklaert.has(b + '-N')) continue;
        const soll = Math.sqrt(ua * ua + ub * ub + ua * ub);
        if (Math.abs(z(k) - soll) > soll * 0.08) { erklaert.add(k); add(g, { stufe: 0, titel: `${N('spannung', k)} passt nicht zu den Werten gegen N`, wert: werte(g, [k, a + '-N', b + '-N']), vergleich: `Bei 120° Versatz wären etwa ${fmt(soll)} V zu erwarten`, keys: [k], ursachen: ['Zahlendreher oder falscher Messpunkt', 'Werte bei unterschiedlicher Last gemessen', 'N-Potential verschoben'], weiter: ['Alle sechs Spannungen direkt nacheinander neu messen.'], ort: { klar: false, text: 'Betrifft zuerst die Messung.' } }); } }
      // Unsymmetrie
      const frei = un.filter(([p, u]) => !erklaert.has(p + '-N') && okU(u));
      if (frei.length === 3) { const mit = frei.reduce((s, x) => s + x[1], 0) / 3, ab = frei.map(([p, u]) => [p, (u - mit) / mit * 100]), aus = ab.filter(x => Math.abs(x[1]) > L.uUnsym);
        if (aus.length) { const t = aus.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0]; add(g, { stufe: 2, titel: `Spannungen ungleich, am stärksten ${t[0]}`, wert: werte(g, frei.map(([p]) => p + '-N')), vergleich: `Mittelwert ${fmt(mit)} V, Abweichung ${fmt(t[1], 2)} %`, keys: [t[0] + '-N'], limits: ['uUnsym'], ursachen: ['Ungleiche einphasige Belastung', 'Übergangswiderstand in einem Außenleiter', 'N-Verbindung mit Übergangswiderstand', 'Ungleichheit kommt schon aus dem Netz'], ort: eingrenzen(alle, 'spannung', x => { const v = ph.map(p => x.z(p + '-N')); if (!v.every(da)) return undefined; const m = (v[0] + v[1] + v[2]) / 3; return v.some(y => Math.abs(y - m) / m * 100 > L.uUnsym); }, L.tage, g) || offen(), weiter: ['Mit und ohne Last messen und vergleichen.', 'Ströme aller Außenleiter und N messen.'] }); } }
    }
    // Toleranz für alles Übrige
    const rest = [...un.map(([p]) => p + '-N'), ...LL, ...up.map(([p]) => p + '-PE')].filter(k => !erklaert.has(k) && !(LL.includes(k) ? okLL(z(k)) : okU(z(k))));
    if (rest.length) { const u = rest.map(k => z(k) / (LL.includes(k) ? Ull : U0)), tief = u.every(x => x < 1), null1 = S.sys === '1' && rest.some(k => fehlt(z(k)));
      const nOff = S.sys === '1' && fehlt(z('L1-N') ?? U0) && okU(z('L1-PE') ?? 0);
      const lOff = null1 && !nOff;
      add(g, { stufe: lOff || nOff || u.some(x => x > 1 + tol) ? 3 : 2, titel: nOff ? 'Neutralleiter vermutlich unterbrochen' : lOff ? 'Außenleiter spannungslos' : tief ? 'Spannung zu niedrig' : u.every(x => x > 1) ? 'Spannung zu hoch' : 'Spannungen außerhalb der Toleranz', wert: werte(g, rest), vergleich: `Nennspannung ${fmt(U0)} V${LL.length ? ` / ${fmt(Ull, 3)} V` : ''} ± ${fmt(L.uTol)} %`, keys: rest, limits: ['uTol'],
        ursachen: nOff ? ['N-Klemme locker oder N unterbrochen', 'N auf falscher Schiene, z. B. vor/nach einem anderen RCD'] : lOff ? ['Schutzgerät ausgelöst oder Schalter offen', 'Klemme locker oder Ader unterbrochen'] : tief ? ['Spannungsfall durch lange oder dünne Leitung', 'Übergangswiderstand an Klemme oder Schaltkontakt', 'Netzspannung schon an der Einspeisung zu niedrig', 'Überlast'] : ['Netzspannung an der Einspeisung zu hoch', 'N verschoben oder unterbrochen', 'Trafoanzapfung falsch', 'Nennspannung im Stromkreis falsch eingetragen'],
        ort: ortFuer(rest) || offen(), weiter: ['Dieselbe Messung an der Einspeisung und am Schrankabgang machen.', 'Mit und ohne Last vergleichen.'] }); }
    // N-PE
    if (da(npe) && Math.abs(npe) > L.nPe && !erklaert.has('N-PE') && kreis.netz !== 'IT') add(g, { stufe: Math.abs(npe) > L.uBeruehr ? 3 : 2, titel: 'Spannung zwischen N und PE', wert: M(g, 'N-PE'), vergleich: `Auffällig ab ${fmt(L.nPe)} V`, keys: ['N-PE'], limits: ['nPe'], ursachen: ['Spannungsfall am N durch hohen Rückstrom oder Oberschwingungen', 'N-Klemme mit Übergangswiderstand', 'PE hochohmig oder unterbrochen', 'TT-Netz: Verschiebung gegen den Anlagenerder'], ort: eingrenzen(alle, 'spannung', x => da(x.z('N-PE')) ? Math.abs(x.z('N-PE')) > L.nPe : undefined, L.tage, g) || offen(), weiter: ['N-Strom messen.', 'Messung ohne Last wiederholen: Verschwindet die Spannung, ist es eher Spannungsfall am N.', 'Schutzleiterdurchgang prüfen.'] });

    // ohne/unter Last
    if (g.zustand === 'ein') { const o = finde('spannung', x => x.zustand === 'aus' && x.pos === g.pos && nah(x, g))[0];
      if (o) { const d = ph.map(p => p + '-N').concat(LL).filter(k => da(z(k)) && da(o.z(k)) && o.z(k) > 0).map(k => [k, (o.z(k) - z(k)) / o.z(k) * 100]), aus = d.filter(x => x[1] > L.duGesamt);
        if (aus.length) { const ein = aus.length < d.length && d.length >= 2; add(g, { stufe: 2, titel: ein ? `Unter Last bricht ${liste(aus.map(x => N('spannung', x[0])))} ein` : 'Spannung bricht unter Last ein', wert: aus.map(x => `${N('spannung', x[0])}: ${M(o, x[0])} → ${M(g, x[0])} (−${fmt(x[1], 2)} %)`).join(' · '), vergleich: `Vergleichswert ${fmt(L.duGesamt)} % (als Orientierung)`, keys: aus.map(x => x[0]), limits: ['duGesamt'], ursachen: [ein ? 'Übergangswiderstand nur in diesem Leiter: Klemme, Schützkontakt, Sicherungshalter' : 'Leitung zu lang oder zu dünn', ...(ein ? [] : ['Gemeinsame Übergangsstelle, z. B. N', 'Schwache Einspeisung oder Überlast'])], ort: eingrenzen(alle, 'spannung', () => undefined, L.tage, g) || offen('Dafür unter gleicher Last am Schrankabgang und am Verbraucher messen.'), weiter: ['Unter Last den Spannungsfall direkt über Klemmen und Kontakte messen (mV-Bereich).', 'Klemmen auf Erwärmung prüfen, z. B. mit Wärmebild.'] }); } } }
    // Anfang/Ende unter gleicher Last
    if (g.pos === 'ende' && g.zustand === 'ein') { const a = finde('spannung', x => x.pos === 'anfang' && x.zustand === 'ein' && nah(x, g))[0];
      if (a) { const d = [...ph.map(p => p + '-N'), ...LL].filter(k => da(z(k)) && da(a.z(k)) && a.z(k) > 0 && !erklaert.has(k)).map(k => [k, (a.z(k) - z(k)) / a.z(k) * 100]), aus = d.filter(x => x[1] > L.duVerbraucher);
        if (aus.length) add(g, { stufe: 2, titel: 'Zu viel Spannungsfall auf der Leitung', wert: aus.map(x => `${N('spannung', x[0])}: ${M(a, x[0])} → ${M(g, x[0])} (−${fmt(x[1], 2)} %)`).join(' · '), vergleich: `Eingestellt nach der Messeinrichtung ${fmt(L.duVerbraucher)} %`, keys: aus.map(x => x[0]), limits: ['duVerbraucher'], ursachen: ['Leitung zu lang oder zu dünn für den Strom', 'Zwischenklemme oder Stecker mit Übergangswiderstand'], ort: { klar: true, text: 'Der Spannungsfall entsteht zwischen Schrankabgang und Verbraucher.' }, weiter: ['Spannungsfall im Rechner nachrechnen und vergleichen.', 'Liegt der Messwert klar über dem Rechenwert: Klemmen suchen.'] }); } }
  }

  // ================= Drehfeld =================
  function drehfeld(g) {
    const r = g.extra.richtung; if (!r || r === 'rechts') return;
    const loc = eingrenzen(alle, 'drehfeld', x => x.extra.richtung ? x.extra.richtung !== 'rechts' : undefined, L.tage, g);
    if (r === 'links') add(g, { stufe: 2, titel: 'Linksdrehfeld', wert: 'Drehfeld links', vergleich: 'In Österreich ist ein Rechtsdrehfeld auszuführen, soweit die Anwendung nichts anderes erfordert (OVE E 8101:2019, Teil 1, 134)', ursachen: ['Zwei Außenleiter vertauscht', 'Absichtlich gedreht, um die Motordrehrichtung anzupassen'], ort: loc || offen(), weiter: ['Vor dem Einschalten von Motoren, Pumpen und Verdichtern Drehrichtung klären.', 'Drehfeld an der Einspeisung und am Abgang messen.', 'Zum Korrigieren zwei Außenleiter tauschen (spannungsfrei).'] });
    else add(g, { stufe: 3, titel: 'Kein Drehfeld erkennbar', wert: 'Drehfeld nicht erkennbar', ursachen: ['Ein Außenleiter fehlt', 'Zwei Klemmen führen denselben Außenleiter', 'Messspitze ohne Kontakt'], ort: loc || offen(), weiter: ['Alle Außenleiter gegeneinander und gegen N messen.'] });
  }

  // ================= RCD =================
  function rcd(g) {
    const idn = kreis.idn, ex = g.extra, ia = g.z('ia'), t1 = g.z('t1'), t5 = g.z('t5'), ub = g.z('ub');
    const peZu = finde('pe', x => nah(x, g) && (x.z('PE') === Infinity || x.z('PE') > 50))[0];
    if (ex.ausgeloest === 'nein') add(g, { stufe: 3, titel: 'RCD löst bei IΔn nicht aus', wert: 'keine Auslösung', keys: [], ursachen: [...(peZu ? ['Schutzleiter ist hochohmig oder unterbrochen: Dann fließt der Prüfstrom gar nicht, der RCD kann trotzdem in Ordnung sein'] : []), 'RCD defekt oder mechanisch fest', 'N und PE hinter dem RCD verbunden', 'Falsche Prüfstromform oder falsches IΔn am Messgerät eingestellt', 'Stromkreis hängt gar nicht an diesem RCD', 'Prüfstrom fließt nicht, weil PE keinen Kontakt hat'], ort: peZu ? { klar: false, text: 'Zuerst den Schutzleiter klären, dann den RCD beurteilen.' } : offen(), weiter: ['Stromkreis bis zur Klärung nicht als geschützt ansehen.', 'Prüfung direkt an den Abgangsklemmen des RCD wiederholen: Löst er dort aus, liegt es an der Installation.', 'Abgänge abklemmen und N-PE-Isolation messen.', 'Prüftaste betätigen.'] });
    if (ex.taste === 'nein') add(g, { stufe: 3, titel: 'Prüftaste löst den RCD nicht aus', wert: 'Prüftaste ohne Funktion', ursachen: ['RCD defekt', 'RCD ohne Spannung oder nicht alle nötigen Pole angeschlossen (Prüfkreis bekommt keine Spannung)'], ort: { klar: true, text: 'Betrifft am ehesten den RCD selbst oder seinen Anschluss.' }, weiter: ['Spannung an den RCD-Klemmen messen.', 'Anschlussbild am Gerät kontrollieren.', 'Mit Messgerät direkt am RCD prüfen, sonst tauschen.'] });
    const form = ex.form || 'ac', [mi, ma] = { ac: ['rcdImin', 'rcdImax'], pdc: ['rcdIminP', 'rcdImaxP'], dc: ['rcdIminD', 'rcdImaxD'] }[form];
    if (form === 'dc' && kreis.rcdTyp && kreis.rcdTyp !== 'B') add(g, { stufe: 0, titel: `Prüfstrom glatt DC passt nicht zu RCD Typ ${kreis.rcdTyp}`, wert: 'Prüfstrom glatt DC', ursachen: ['Messgerät falsch eingestellt', 'RCD-Typ im Stromkreis falsch eingetragen'], weiter: ['Typ am RCD ablesen und Prüfstrom passend wählen.'], ort: { klar: false, text: 'Betrifft die Messung.' } });
    if (form === 'pdc' && kreis.rcdTyp === 'AC') add(g, { stufe: 0, titel: 'Prüfstrom pulsierend DC passt nicht zu RCD Typ AC', wert: 'Prüfstrom pulsierend DC', ursachen: ['Messgerät falsch eingestellt', 'RCD-Typ falsch eingetragen'], weiter: ['Typ am RCD ablesen.'], ort: { klar: false, text: 'Betrifft die Messung.' } });
    if ((da(ia) || da(t1) || da(t5)) && !(idn > 0) && da(ia)) add(g, { stufe: 1, titel: 'Auslösestrom noch nicht bewertbar', wert: M(g, 'ia'), keys: ['ia'], weiter: ['IΔn des RCD im Stromkreis eintragen.'], ort: { klar: false, text: 'Es fehlt der Vergleichswert.' } });
    if (da(ia) && idn > 0) { const x = ia / idn, v = `Erwartet ${fmt(L[mi] * idn)} bis ${fmt(L[ma] * idn)} mA bei IΔn = ${fmt(idn)} mA`;
      if (x > L[ma]) add(g, { stufe: 3, titel: 'RCD löst erst bei zu hohem Strom aus', wert: M(g, 'ia'), vergleich: v, keys: ['ia'], limits: [ma], ursachen: ['RCD defekt oder gealtert', 'Falsches IΔn oder falsche Stromform eingestellt', 'N-PE-Verbindung hinter dem RCD: Teil des Prüfstroms fließt am RCD vorbei'], weiter: ['Direkt am RCD mit abgeklemmten Abgängen wiederholen.', 'N-PE-Isolation der Abgänge messen.'] });
      else if (x < L[mi]) { const isoGut = finde('iso', y => nah(y, g) && Object.keys(y.w).filter(k => k.endsWith('-PE')).length).some(y => Object.keys(y.w).filter(k => k.endsWith('-PE')).every(k => y.z(k) >= S.iso));
        add(g, { stufe: 2, titel: 'RCD löst schon bei zu kleinem Strom aus', wert: M(g, 'ia'), vergleich: v, keys: ['ia'], limits: [mi], ursachen: ['Vorhandener Ableitstrom in der Anlage zählt mit (Filter, Umrichter, lange geschirmte Kabel)', ...(isoGut ? ['Isolation ist laut Messung gut: das spricht für kapazitive Ableitströme statt Isolationsfehler'] : ['Beginnender Isolationsfehler in einem Abgang']), 'RCD zu empfindlich oder defekt'], weiter: ['Abgänge abklemmen und direkt am RCD messen.', 'Differenzstrom im Betrieb mit Leckstromzange messen.', 'Abgänge einzeln zuschalten, bis der Verursacher gefunden ist.'], ort: offen('Direkt am RCD ohne Abgänge messen: Ist der Wert dort normal, liegt es an einem Abgang.') }); } }
    const zeit = (k, t, n, sMin, sMax, std) => { if (!da(t)) return; const s = !!kreis.rcdS, max = L[s ? sMax : std];
      if (t > max) add(g, { stufe: 3, titel: `RCD löst zu langsam aus (${n} × IΔn)`, wert: M(g, k), vergleich: `Höchstens ${fmt(max)} ms${s ? ' (selektiv)' : ''}`, keys: [k], limits: [s ? sMax : std], ursachen: ['RCD defekt, verschmutzt oder lange nicht betätigt', ...(s ? [] : ['RCD ist ein selektiver Typ [S], im Stromkreis aber nicht so eingetragen']), 'Falsche Einstellung am Messgerät'], ort: { klar: false, text: 'Am ehesten der RCD selbst. Sicher ist das erst, wenn direkt am RCD gemessen wurde.' }, weiter: ['Prüftaste mehrmals betätigen und neu messen.', 'Direkt an den RCD-Klemmen messen, bei gleichem Ergebnis RCD tauschen.'] });
      else if (s && t < L[sMin]) add(g, { stufe: 2, titel: `Selektiver RCD löst zu schnell aus (${n} × IΔn)`, wert: M(g, k), vergleich: `Mindestens ${fmt(L[sMin])} ms bei Typ [S]`, keys: [k], limits: [sMin], ursachen: ['RCD ist kein selektiver Typ', 'Ein nachgeschalteter RCD hat ausgelöst'], weiter: ['Kennzeichnung [S] am Gerät prüfen.', 'Nachsehen, welcher RCD wirklich ausgelöst hat.'], ort: { klar: false, text: 'Zuerst klären, welcher RCD ausgelöst hat.' } }); };
    zeit('t1', t1, 1, 'rcdS1min', 'rcdS1max', 'rcdT1'); zeit('t5', t5, 5, 'rcdS5min', 'rcdS5max', 'rcdT5');
    if (da(t1) && da(t5) && t5 > t1 * 1.5) add(g, { stufe: 0, titel: 'Zeit bei 5 × IΔn länger als bei 1 × IΔn', wert: `${M(g, 't1')} / ${M(g, 't5')}`, keys: ['t1', 't5'], ursachen: ['Werte vertauscht eingetragen'], weiter: ['Eingabe kontrollieren und Messung wiederholen.'], ort: { klar: false, text: 'Betrifft die Messung.' } });
    if (ex.halb === 'ja') add(g, { stufe: 2, titel: 'RCD löst schon bei halbem Bemessungsstrom aus', wert: '½ × IΔn: ausgelöst', ursachen: ['Vorhandener Ableitstrom der Anlage kommt dazu', 'Isolationsfehler in einem Abgang', 'RCD defekt'], limits: ['rcdImin'], weiter: ['Test ohne Abgänge wiederholen.', 'Differenzstrom im Betrieb messen.', 'Isolation der Abgänge messen.'] });
    if (da(ub) && ub > L.uBeruehr) add(g, { stufe: 3, titel: 'Berührungsspannung zu hoch', wert: M(g, 'ub'), vergleich: `Eingestellt ${fmt(L.uBeruehr)} V`, keys: ['ub'], limits: ['uBeruehr'], ursachen: ['Erdung oder Schutzleiter hochohmig', 'Erder schlecht (TT-Netz)'], weiter: ['Schutzleiter und Erdungswiderstand messen.'] });
  }

  // ================= Widerstand / Wicklung =================
  function widerstand(g) {
    const soll = Number(g.extra.soll), ks = ['U-V', 'V-W', 'W-U'].filter(k => da(g.n(k))), r = g.z('R');
    if (ks.length === 3) {
      const off = ks.filter(k => g.n(k) === Infinity), st = g.extra.schaltung;
      if (off.length === 3) add(g, { stufe: 3, titel: 'Alle Wicklungen ohne Durchgang', wert: werte(g, ks), keys: ks, ursachen: ['Brücken im Klemmbrett fehlen', 'Falsche Klemmen gemessen', 'Mehrere Wicklungen oder der Sternpunkt unterbrochen', 'Schütz oder Motorschutz im Messweg offen'], weiter: ['Direkt am Klemmbrett messen, ohne Zuleitung.', 'Brücken kontrollieren.'] });
      else if (off.length === 2) { const u = off[0].split('-').find(x => off[1].split('-').includes(x)); add(g, { stufe: 3, titel: `Strang ${u} unterbrochen`, wert: werte(g, ks), keys: off, vergleich: `Beide Messungen mit ${u} haben keinen Durchgang, die dritte schon`, ursachen: st === 'dreieck' ? [`Zuleitung oder Klemme ${u} unterbrochen (bei Dreieck wirkt eine einzelne offene Wicklung anders)`] : [`Wicklung ${u} unterbrochen`, `Zuleitung oder Klemme ${u} unterbrochen`], ort: { klar: true, text: `Der Fehler liegt am ehesten im Weg von ${u}. Ob Zuleitung oder Wicklung, zeigt die Messung direkt am Klemmbrett.` }, weiter: ['Direkt am Motorklemmbrett messen.', 'Brücken und Klemmen kontrollieren.'] }); }
      else if (off.length === 1) add(g, { stufe: 0, titel: 'Wicklungswerte widersprechen sich', wert: werte(g, ks), keys: off, ursachen: ['Bei Stern oder Dreieck müssen immer mindestens zwei Messungen offen sein oder keine. Vermutlich schlechter Kontakt', 'Wicklungen sind nicht verschaltet (Brücken offen)'], weiter: ['Messung wiederholen, Klemmbrett ansehen.'], ort: { klar: false, text: 'Betrifft zuerst die Messung.' } });
      else { const v = ks.map(g.n), mit = v.reduce((a, b) => a + b) / 3, sp = mit ? (Math.max(...v) - Math.min(...v)) / mit * 100 : 0;
        if (sp > L.wicklung) { const max = Math.max(...v), kmax = ks[v.indexOf(max)], rest = v.filter((_, i) => ks[i] !== kmax), offD = st === 'dreieck' && max / Math.min(...rest) > 1.7 && Math.abs(rest[0] - rest[1]) / mit < 0.2;
          // Der Strang, der in beiden abweichenden Messungen vorkommt
          const med = median(v), kneu = ks.reduce((a, b) => Math.abs(g.n(b) - med) > Math.abs(g.n(a) - med) ? b : a);
          add(g, { stufe: sp > 20 ? 3 : 2, titel: offD ? `Wicklung zwischen ${kmax.replace('-', ' und ')} vermutlich offen` : 'Wicklungen haben ungleiche Widerstände', wert: werte(g, ks), vergleich: `Unterschied ${fmt(sp, 2)} %, auffällig ab ${fmt(L.wicklung)} %`, keys: offD ? [kmax] : ks, limits: ['wicklung'],
            ursachen: offD ? ['In Dreieckschaltung verdoppelt sich etwa der Messwert der offenen Wicklung gegenüber den beiden anderen'] : ['Windungsschluss (niedriger Wert)', 'Lockere Klemme oder Brücke (hoher Wert)', 'Messleitungen bei kleinen Werten nicht abgeglichen'], ort: offD ? { klar: true, text: `Am ehesten die Wicklung zwischen ${kmax.replace('-', ' und ')} oder ihre Brücke im Klemmbrett.` } : { klar: false, text: `Am stärksten weicht ${N('widerstand', kneu)} ab. Bei verschalteten Wicklungen lässt sich die einzelne Wicklung daraus nicht sicher bestimmen.` }, weiter: ['Direkt am Klemmbrett mit Vierleitermessung wiederholen.', 'Brücken entfernen und jede Wicklung einzeln messen.', 'Isolation der Wicklungen gegen PE messen.'] }); } }
    }
    if (da(r) && soll > 0) { const ab = (r - soll) / soll * 100;
      if (r === Infinity || Math.abs(ab) > L.sollR) add(g, { stufe: r === Infinity || r < soll * 0.1 ? 3 : 2, titel: r === Infinity ? 'Kein Durchgang, Bauteil oder Weg offen' : r < soll * 0.1 ? 'Fast Kurzschluss' : ab > 0 ? 'Widerstand höher als der Sollwert' : 'Widerstand niedriger als der Sollwert', wert: M(g, 'R'), vergleich: `Dein Sollwert ${fmt(soll)} Ω, auffällig ab ±${fmt(L.sollR)} %`, keys: ['R'], limits: ['sollR'], ursachen: ab > 0 ? ['Lockere Klemme oder Aderbruch', 'Bauteil gealtert oder unterbrochen', 'Bauteil warm gemessen'] : ['Parallel angeschlossene Bauteile', 'Windungsschluss oder Kurzschluss im Bauteil'], weiter: ['Bauteil einseitig abklemmen und allein messen.'] }); }
  }

  // ================= Strom =================
  function strom(g) {
    if (S.sys === 'dc') { const p = g.n('P'), m = g.n('M'); if (da(p) && da(m) && Math.abs(Math.abs(p) - Math.abs(m)) > Math.max(Math.abs(p), Math.abs(m)) * L.iUnsym / 100 && Math.max(Math.abs(p), Math.abs(m)) > 0.1) add(g, { stufe: 2, titel: 'Plus- und Minusstrom unterscheiden sich', wert: werte(g, ['P', 'M']), keys: ['P', 'M'], limits: ['iUnsym'], ursachen: ['Strom fließt über PE, Schirm oder Gestell zurück (Erdschluss)', 'Weiterer Abgang an derselben Schiene', 'Stromzange nicht abgeglichen'], weiter: ['Beide Leiter gemeinsam in die Zange nehmen.', 'Isolation der 24-V-Seite prüfen, Elektronik vorher abklemmen.'] }); return; }
    const v = ph.map(p => [p, g.n(p)]).filter(x => da(x[1]) && x[1] >= 0), n = g.n('N');
    const In = kreis.in, ueber = In > 0 ? v.filter(x => x[1] > In) : [];
    if (ueber.length) add(g, { stufe: 3, titel: `Strom über dem Nennstrom des Schutzgeräts: ${liste(ueber.map(x => pName(x[0])))}`, wert: werte(g, ueber.map(x => x[0])), vergleich: `In = ${fmt(In)} A`, keys: ueber.map(x => x[0]), ursachen: ['Überlast oder schwergängiger Antrieb', 'Zu viele Verbraucher am Stromkreis', 'Anlaufstrom gemessen (kurzzeitig normal)', 'Windungsschluss im Motor'], weiter: ['Messung im eingeschwungenen Betrieb wiederholen.', 'Verbraucher einzeln abschalten.', 'Mit Typenschild vergleichen.'] });
    if (v.length === 3) { const mit = (v[0][1] + v[1][1] + v[2][1]) / 3, max = Math.max(...v.map(x => x[1]));
      const tot = v.filter(x => x[1] < max * 0.05);
      if (max > 0.2 && tot.length === 1) add(g, { stufe: 3, titel: `${tot[0][0]} führt keinen Strom`, wert: werte(g, ph), keys: [tot[0][0]], ursachen: ['Sicherung, Schützpol oder Motorschutzpol offen', 'Aderbruch oder lockere Klemme', 'Wicklung im Motor unterbrochen', 'Verbraucher ist nur zweiphasig (dann normal)'], ort: (() => { const u = finde('spannung', x => nah(x, g) && da(x.z(tot[0][0] + '-N')))[0]; if (!u) return offen('Spannung an diesem Außenleiter fehlt noch.'); return u.z(tot[0][0] + '-N') > S.U0 * 0.9 ? { klar: true, text: `Am Messpunkt „${u.wo}“ liegt an ${tot[0][0]} Spannung an. Die Unterbrechung liegt am ehesten dahinter, Richtung Verbraucher.` } : { klar: true, text: `Am Messpunkt „${u.wo}“ fehlt auch die Spannung. Die Unterbrechung liegt am ehesten davor, Richtung Einspeisung.` }; })(), weiter: ['Antrieb abschalten: Zweiphasenlauf überhitzt den Motor.', 'Spannung am Verbraucher an allen Außenleitern messen.', 'Wicklungswiderstände spannungsfrei messen.'] });
      else if (mit > 0.2) { const aus = v.map(x => [x[0], (x[1] - mit) / mit * 100]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
        if (Math.abs(aus[1]) > L.iUnsym) { const u = finde('spannung', x => nah(x, g) && ph.every(p => da(x.z(p + '-N'))))[0]; let sym;
          if (u) { const y = ph.map(p => u.z(p + '-N')), m = (y[0] + y[1] + y[2]) / 3; sym = Math.max(...y.map(q => Math.abs(q - m) / m * 100)) <= L.uUnsym; }
          add(g, { stufe: 2, titel: `Ströme ungleich, am stärksten ${aus[0]}`, wert: werte(g, ph), vergleich: `Mittelwert ${fmt(mit)} A, Abweichung ${fmt(aus[1], 2)} %`, keys: [aus[0]], limits: ['iUnsym'], ursachen: ['Einphasige Verbraucher ungleich verteilt (dann normal)', 'Wicklungsfehler im Motor oder defekter Heizstab', 'Ungleiche Netzspannung', 'Übergangswiderstand in einem Außenleiter'], ort: sym === true ? { klar: true, text: 'Die Spannungen sind gleichmäßig, die Ströme nicht. Das spricht für den Verbraucher und nicht für das Netz.' } : sym === false ? { klar: true, text: 'Auch die Spannungen sind ungleich. Zuerst Einspeisung und Klemmen prüfen.' } : offen('Spannungen L1/L2/L3 gegen N mitmessen, dann lässt sich Netz und Verbraucher unterscheiden.'), weiter: ['Beim Motor: zwei Außenleiter tauschen, wandert der hohe Strom mit dem Leiter mit, liegt es am Netz (Drehrichtung beachten!).', 'Wicklungs- oder Heizstabwiderstände vergleichen.'] }); } }
      if (da(n)) { const [a, b, c] = v.map(x => x[1]), nSoll = Math.sqrt(Math.max(0, a * a + b * b + c * c - a * b - b * c - a * c));
        if (n > nSoll + Math.max(1, max * 0.2)) add(g, { stufe: n > max ? 3 : 2, titel: 'Neutralleiterstrom höher als erwartet', wert: M(g, 'N'), vergleich: `Aus den Außenleitern gerechnet etwa ${fmt(nSoll)} A (gleicher cos φ, sinusförmig)`, keys: ['N'], ursachen: ['Oberschwingungen durch LED, Netzteile, Umrichter', 'N eines anderen Stromkreises läuft mit', 'Stark unterschiedliche cos φ'], weiter: ['Mit Echt-Effektivwert-Zange (TRMS) messen.', 'N-Zuordnung der Stromkreise prüfen.', 'N-Klemmen auf Erwärmung prüfen.'] }); } }
    if (S.sys === '1' && v.length && da(n) && v[0][1] > 0.1 && Math.abs(v[0][1] - n) > v[0][1] * L.iUnsym / 100) add(g, { stufe: 2, titel: 'Strom in L und N ist nicht gleich', wert: werte(g, ['L1', 'N']), keys: ['L1', 'N'], limits: ['iUnsym'], ursachen: ['Teil des Stroms fließt über PE oder einen fremden N zurück', 'N mit anderem Stromkreis vermischt', 'Messungen zu unterschiedlichen Zeitpunkten'], weiter: ['L und N gemeinsam in die Zange nehmen (Differenzstrom).', 'N-Zuordnung prüfen.'] });
    for (const k of ['diff', 'PE']) { const i = g.z(k); if (!da(i) || !(kreis.idn > 0)) continue; const l = L.ableit * kreis.idn;
      if (i > l) add(g, { stufe: i >= kreis.idn ? 3 : 2, titel: k === 'diff' ? 'Hoher Differenzstrom, RCD könnte ungewollt auslösen' : 'Hoher Strom im Schutzleiter', wert: M(g, k), vergleich: `${fmt(L.ableit)} × IΔn = ${fmt(l)} mA`, keys: [k], limits: ['ableit'], ursachen: ['Ableitströme von Netzfiltern, Umrichtern und langen geschirmten Kabeln', 'Isolationsfehler in einem Verbraucher', ...(k === 'PE' ? ['N-PE-Verbindung hinter dem Schrank'] : [])], weiter: ['Verbraucher einzeln abschalten und beobachten.', 'Isolation spannungsfrei messen: Ist sie gut, ist der Ableitstrom eher betriebsbedingt.'] }); }
  }

  // ================= Verlauf =================
  function trend() {
    for (const v of verlaeufe(kreis, messungen || [], L)) { const a = v.aenderung; if (!a) continue;
      out.push({ stufe: a.schlechter ? 2 : 1, typ: v.typ, ts: v.punkte[v.punkte.length - 1].ts, wo: v.wo, zustand: v.zustand, titel: `${MESSARTEN[v.typ].name} ${v.name}: Wert hat sich verändert`, wert: `${messText(a.ref, v.einheit)} → ${messText(a.neu, v.einheit)}`,
        vergleich: `Verändert seit der Messung vom ${datum(a.seit)}${a.davor ? `, am ${datum(a.davor)} war er noch unauffällig` : ''}`, keys: [v.key], limits: [v.limit], trend: true, seit: a.seit,
        ursachen: a.schlechter ? ['Schleichende Verschlechterung (Feuchtigkeit, Korrosion, lockere Klemme, Alterung)', 'Umbau oder Änderung in diesem Zeitraum', 'Andere Messbedingungen: Temperatur, Messgerät, Verbraucher an/ab'] : ['Reparatur oder Änderung an der Anlage', 'Andere Messbedingungen'],
        ort: offen('Der Verlauf zeigt nur, wann sich etwas geändert hat.'), weiter: ['Nachsehen, was zwischen den beiden Terminen geändert wurde.', 'Unter gleichen Bedingungen neu messen und den Verlauf weiter beobachten.'] }); }
  }
}

export const datum = ts => new Date(ts).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' });

// Zeitreihen je Messart, Messpunkt, Zustand und Leiter – inklusive "seit wann verändert".
export function verlaeufe(kreis, messungen, L) {
  const r = new Map(), sys = kreis?.system || '3';
  for (const x of [...messungen].sort((a, b) => a.ts - b.ts)) for (const [k, w] of Object.entries(x.werte || {})) {
    if (!da(zahlVon(w))) continue;
    const ort = (x.ort || '').trim().toLowerCase();
    const id = [x.typ, x.pos || '', x.pos === 'zwischen' || !x.pos ? ort : '', x.zustand || '', k].join('|');
    if (!r.has(id)) r.set(id, { id, typ: x.typ, key: k, pos: x.pos, zustand: x.zustand || '', wo: x.ort || posName(x.pos), name: feldName(x.typ, k, sys), einheit: feldEinheit(x.typ, k), punkte: [] });
    r.get(id).punkte.push({ ts: x.ts, w, z: zahlVon(w), mid: x.id });
  }
  for (const v of r.values()) {
    v.limit = v.typ === 'iso' ? 'trendIso' : v.typ === 'spannung' ? 'trendU' : 'trendR';
    if (v.punkte.length < 2) continue;
    const s = L[v.limit] / 100, ref = v.punkte[0];
    const anders = p => {
      if (p.w.op === '>' && ref.w.op === '>') return 0;
      if (p.w.op === '>' && p.z <= ref.z) return 0;            // nur Untergrenze bekannt
      if (ref.w.op === '>' && p.z >= ref.z) return 0;
      if (p.z === ref.z) return 0;
      if (p.z === Infinity) return 1; if (ref.z === Infinity) return -1;
      const kl = v.typ === 'spannung' ? 1 : v.einheit === 'Ω' ? 0.05 : 0; // Mini-Unterschiede sind Messrauschen
      if (Math.abs(p.z - ref.z) <= kl) return 0;
      if (ref.z === 0) return 1;
      const q = (p.z - ref.z) / Math.abs(ref.z);
      return q > s ? 1 : q < -s ? -1 : 0;
    };
    const neu = v.punkte[v.punkte.length - 1], r1 = anders(neu); if (!r1) continue;
    let i = v.punkte.length - 1; while (i > 0 && anders(v.punkte[i - 1]) === r1) i--;
    v.aenderung = { ref: ref.w, neu: neu.w, seit: v.punkte[i].ts, davor: v.punkte[i - 1]?.ts, richtung: r1, schlechter: v.typ === 'iso' ? r1 < 0 : ['spannung', 'strom', 'widerstand'].includes(v.typ) || v.key === 'ia' ? true : r1 > 0 };
  }
  return [...r.values()];
}
