// Messstellen: sucht zu den Bauteilen und Klemmen eines Schaltschranks heraus, wo und was man messen kann.
// Ein Messwert ist ein Eintrag { art: 'messwert', ref, k, w: { v, op }, ts }. Neue Werte kommen dazu, alte bleiben als Verlauf.
import * as db from './db.js';
import { h, icon, dialog, meldung, leer } from './ui.js';
import { K, neu, reiter, vergl } from './kern.js';
import { fmt } from './calc.js';
import { datum } from './diagnose.js';
import { Pdf, umbrechen } from './pdf.js';
import { ladeHerunter, dateiname } from './ui.js';

// ---------- Welche Messstellen gibt es? ----------
// Stelle: { k, name, modus: 'aus' (spannungsfrei) | 'ein', art: 'kontakt'|'iso'|'ohm'|'volt'|'ampere'|'diode', soll, gruppe, nenn, text }
const kontakt = (k, name, soll, text = '', modus = 'aus') => ({ k, name, modus, art: 'kontakt', soll, text });
const ohm = (k, name, text = '', extra = {}) => ({ k, name, modus: 'aus', art: 'ohm', text, ...extra });
const volt = (k, name, text = '', extra = {}) => ({ k, name, modus: 'ein', art: 'volt', text, ...extra });
const schoen = p => p.replace('-', ' – ');
const spulenR = 'Mit dem Datenblatt vergleichen. OL heißt: Spule unterbrochen.';

// Übliche Kontaktbezeichnung: letzte Ziffern 1-2 und 5-6 Öffner, 3-4 und 7-8 Schließer
// Entscheidend ist die zweite Nummer, damit auch Wechsler stimmen (11-12 Öffner, 11-14 Schließer)
export const kontaktArt = p => { const b = parseInt(String(p).split('-')[1], 10) % 10; return [2, 6].includes(b) ? 'oeffner' : [4, 8].includes(b) ? 'schliesser' : ''; };
export function bauart(b) {
  const n = b.vermutet || /\(vermutet\)/.test(b.name || '') ? '' : (b.name || '').toLowerCase(), bu = (/-\d*([A-Z])/.exec(b.bmk || '') || [])[1] || '', kon = b.kontakte || [];
  if (/stromstoß/.test(n)) return 'schuetz';
  if (/überspannung|stromwandler|amperemeter/.test(n)) return '';
  if (/wechselstrommotor|gleichstrommotor|einphasenmotor/.test(n)) return 'motor1';
  if (/endschalter|druckschalter|thermostat|schwimmerschalter|schlüsselschalter|fußschalter/.test(n)) return 'taster';
  if (/umrichter|sanftanla|halbleiter(relais|schütz)|\bsps\b|steuerung \w*modul|sicherheitsrelais|baugruppe|netzwerk|switch|\bhmi\b/.test(n)) return 'elektronik';
  if (/zeitrelais/.test(n)) return 'zeitrelais';
  if (/motorschutzrelais|überlastrelais|thermorelais|bimetall/.test(n)) return 'ueberlast';
  if (/netzteil|netzgerät|stromversorgung/.test(n)) return 'netzteil';
  if (/trafo|transformator/.test(n)) return 'trafo';
  if (/gleichrichter/.test(n)) return 'gleichrichter';
  if (/ventil/.test(n)) return 'ventil';
  if (/schütz(?!schalter|gerät)|relais/.test(n)) return 'schuetz';
  if (/\bmotor|drehstrommotor/.test(n) && !/motorschutz/.test(n)) return 'motor';
  if (/sicherung|schutzschalter|leistungsschalter|\bls\b|\bfi\b|\brcd\b/.test(n)) return 'schutz';
  if (/hauptschalter|lasttrenn/.test(n)) return 'schalter';
  if (bu === 'Q') return kon.includes('A1-A2') ? 'schuetz' : 'schalter';
  if (bu === 'F' && kon.some(x => /^9[5-8]/.test(x))) return 'ueberlast';
  return { K: 'schuetz', F: 'schutz', M: 'motor', S: 'taster', T: 'versorgung', G: 'netzteil', V: 'diode', B: 'sensor', H: 'last', E: 'last', P: 'last', Y: 'ventil', R: 'widerstand', L: 'drossel', C: 'kondensator', A: 'elektronik', U: 'elektronik', N: 'elektronik' }[bu] || '';
}
const haupt = b => { const l = (b.kontakte || []).filter(p => /^[1-9]-/.test(p)); return l; };
const hilfs = b => (b.kontakte || []).filter(p => /^\d\d-/.test(p));
const poleAus = b => { const m = /(\d)\s*-?\s*polig/i.exec(b.name || ''); return m ? Math.min(4, Number(m[1])) : 1; };

const BAU = {
  schuetz(b) {
    const hk = haupt(b).length || !b.kontakte?.length ? (haupt(b).length ? haupt(b) : ['1-2', '3-4', '5-6']) : [];
    return [ohm('A1-A2', 'Spule A1 – A2', spulenR, { soll: 'zu' }),
      ...hk.map(p => kontakt(p, `Hauptkontakt ${schoen(p)}`, 'auf', 'Schütz abgefallen')),
      ...hilfs(b).map(p => { const a = kontaktArt(p); return kontakt(p, `${a === 'oeffner' ? 'Öffner' : 'Schließer'} ${schoen(p)}`, a === 'oeffner' ? 'zu' : 'auf', 'Schütz abgefallen'); }),
      volt('U-A1-A2', 'Spulenspannung A1 – A2, angezogen', 'Muss zur Angabe auf der Spule passen.')];
  },
  zeitrelais(b) { return [...hilfs(b).map(p => { const a = kontaktArt(p); return kontakt(p, `${a === 'oeffner' ? 'Öffner' : 'Schließer'} ${schoen(p)}`, a === 'oeffner' ? 'zu' : 'auf', 'Relais ohne Spannung'); }), volt('U-A1-A2', 'Versorgung A1 – A2', 'Muss zur Angabe auf dem Relais passen.')]; },
  ueberlast(b) {
    const hk = haupt(b).length ? haupt(b) : ['1-2', '3-4', '5-6'], nk = hilfs(b).length ? hilfs(b) : ['95-96', '97-98'];
    return [...hk.map(p => ohm('R' + p, `Strombahn ${schoen(p)}`, 'Alle Bahnen sollen fast gleich sein.', { soll: 'zu', gruppe: 'bahn' })), ...nk.map(p => { const a = kontaktArt(p); return kontakt(p, `${a === 'oeffner' ? 'Öffner' : 'Schließer'} ${schoen(p)}`, a === 'oeffner' ? 'zu' : 'auf', 'nicht ausgelöst'); })];
  },
  schutz(b) { const l = haupt(b).length ? haupt(b).map(schoen) : Array.from({ length: poleAus(b) }, (_, i) => poleAus(b) > 1 ? `Pol ${i + 1}` : 'Eingang – Ausgang');
    return [...l.map((p, i) => kontakt('P' + (i + 1), p, 'zu', 'eingelegt oder eingeschaltet, Zuleitung spannungsfrei')), ...hilfs(b).map(p => kontakt(p, `Hilfskontakt ${schoen(p)}`, '', 'Stellung laut Datenblatt')), ...l.map((p, i) => volt('U' + (i + 1), `Spannung über ${p}`, 'Nahe 0 V ist normal. Liegt hier bei eingeschaltetem Verbraucher Spannung an, ist der Pol offen.'))]; },
  schalter(b) { const l = haupt(b).length ? haupt(b) : ['1-2', '3-4', '5-6']; return l.flatMap(p => [kontakt(p + 'e', `${schoen(p)}, eingeschaltet`, 'zu', 'Zuleitung spannungsfrei'), kontakt(p + 'a', `${schoen(p)}, ausgeschaltet`, 'auf', 'Zuleitung spannungsfrei')]); },
  taster(b) {
    const l = (b.kontakte || []).filter(p => /^\d/.test(p)); if (!l.length) return [kontakt('r', 'Kontakt, nicht betätigt', '', 'Öffner: Durchgang. Schließer: kein Durchgang.'), kontakt('b', 'Kontakt, betätigt', '', 'Muss umgekehrt sein wie vorher.')];
    return l.flatMap(p => { const o = kontaktArt(p) === 'oeffner'; return [kontakt(p + 'r', `${o ? 'Öffner' : 'Schließer'} ${schoen(p)}, nicht betätigt`, o ? 'zu' : 'auf'), kontakt(p + 'b', `${o ? 'Öffner' : 'Schließer'} ${schoen(p)}, betätigt`, o ? 'auf' : 'zu')]; });
  },
  motor() { return [...['U', 'V', 'W'].map(p => ({ k: p + '-PE', name: `${p} gegen Gehäuse (PE)`, modus: 'aus', art: 'iso', text: 'Motorkabel abgeklemmt, Prüfspannung 500 V' })), ...[['U1', 'V1'], ['V1', 'W1'], ['W1', 'U1']].map(([a, c]) => ohm(`${a}-${c}`, `Wicklung ${a} – ${c}`, 'Alle drei sollen fast gleich sein.', { soll: 'zu', gruppe: 'wicklung' })), ...['L1', 'L2', 'L3'].map(p => ({ k: 'I' + p, name: `Strom ${p}`, modus: 'ein', art: 'ampere', gruppe: 'strom', text: 'Mit der Zange, mit dem Typenschild vergleichen.' }))]; },
  motor1() { return [{ k: 'W-PE', name: 'Wicklung gegen Gehäuse (PE)', modus: 'aus', art: 'iso', text: 'Motorkabel abgeklemmt, Elektronik und Kondensator ab, Prüfspannung 500 V' }, ohm('R', 'Wicklung', 'Mit dem Datenblatt vergleichen.', { soll: 'zu' }), volt('U', 'Spannung am Motor', 'Muss zum Typenschild passen.'), { k: 'I', name: 'Strom', modus: 'ein', art: 'ampere', text: 'Mit dem Typenschild vergleichen.' }]; },
  trafo() { return [ohm('Rp', 'Wicklung Eingang (primär)', 'Mit dem Datenblatt vergleichen.', { soll: 'zu' }), ohm('Rs', 'Wicklung Ausgang (sekundär)', 'Kleiner Wert ist normal.', { soll: 'zu' }), volt('Ue', 'Spannung am Eingang', 'Muss zum Typenschild passen.'), volt('Ua', 'Spannung am Ausgang (AC)', 'Muss zum Typenschild passen.')]; },
  netzteil() { return [volt('Ue', 'Spannung am Eingang', 'Muss zum Typenschild passen.'), volt('Ua', 'Spannung am Ausgang + gegen −', 'Ohne Last und mit Last messen.')]; },
  versorgung() { return [volt('Ue', 'Spannung am Eingang', 'Muss zum Typenschild passen.'), volt('Ua', 'Spannung am Ausgang', 'Muss zum Typenschild passen.')]; },
  gleichrichter() { return [...[['~1', '+'], ['~2', '+'], ['−', '~1'], ['−', '~2']].map(([a, c]) => ({ k: `D${a}${c}`, name: `Diodentest: rote Spitze ${a}, schwarze ${c}`, modus: 'aus', art: 'diode', text: 'Angeschlossene Leitungen ab. Umgekehrt gepolt muss OL kommen.' })), volt('Ue', 'Spannung an ~ und ~ (AC)'), volt('Ua', 'Spannung + gegen − (DC)', 'Nur messbar, solange er versorgt ist.')]; },
  diode() { return [{ k: 'D', name: 'Diodentest in Durchlassrichtung', modus: 'aus', art: 'diode', text: 'Umgekehrt gepolt muss OL kommen.' }]; },
  ventil() { return [ohm('R', 'Spule', spulenR, { soll: 'zu' }), volt('U', 'Spannung an der Spule, angesteuert', 'Muss zur Angabe auf der Spule passen.')]; },
  sensor() { return [volt('Uv', 'Versorgung + gegen −', 'Muss zum Datenblatt passen.'), volt('Us1', 'Signal, betätigt'), volt('Us0', 'Signal, nicht betätigt')]; },
  last() { return [volt('U', 'Spannung am Gerät, eingeschaltet', 'Muss zum Typenschild passen.')]; },
  elektronik() { return [volt('Uv', 'Versorgungsspannung', 'Muss zum Typenschild passen. Hier nicht mit dem Isolationsmessgerät messen.')]; },
  widerstand() { return [ohm('R', 'Widerstand', 'Mit dem Aufdruck vergleichen.', { soll: 'zu' })]; },
  drossel() { return [ohm('R', 'Wicklung', 'Mit dem Datenblatt vergleichen.', { soll: 'zu' })]; },
  kondensator() { return []; }
};
export const stellenBauteil = b => BAU[bauart(b)]?.(b) || [];

const phase = k => (/^(L[123])$/.exec(k.potenzial || '') || /^(L[123])$/.exec(k.nr || ''))?.[1];
export function stellenLeiste(kl) {
  const out = [], ph = {}, rest = u => fmt(u, 3);
  for (const k of [...kl].sort((a, b) => vergl(a.nr, b.nr))) {
    const pot = k.potenzial || '', n = `Klemme ${k.nr}${pot && pot !== k.nr ? ` (${pot})` : ''}`, p = phase(k); if (p) ph[p] ||= k.nr;
    if (/^PE$/i.test(pot) || /^PE$/i.test(k.nr)) out.push(ohm('PE:' + k.nr, `${n} gegen PE-Schiene`, `Auffällig ab ${fmt(K.L.peRicht)} Ω (Arbeitswert der App).`, { soll: 'zu', max: 'peRicht' }));
    else if (p) out.push(volt('U:' + k.nr, `${n} gegen PE`, 'Nennwert 230 V', { nenn: 230 }));
    else if (/^N$/.test(pot) || k.nr === 'N') out.push(volt('U:' + k.nr, `${n} gegen PE`, `Auffällig ab ${fmt(K.L.nPe)} V (Arbeitswert der App).`, { max: 'nPe' }));
    else if (/^(0 ?V|M|L-)$/.test(pot)) continue;
    else if (/24 ?V|^L\+$/.test(pot)) out.push(volt('U:' + k.nr, `${n} gegen 0 V`, 'Muss zur Steuerspannung passen.'));
    else out.push(volt('U:' + k.nr, `${n} gegen PE oder Bezugspunkt`, k.innen || k.aussen ? `Ziel: ${[k.innen, k.aussen].filter(Boolean).join(' / ')}` : 'Sollwert laut Plan.'));
  }
  for (const [a, b] of [['L1', 'L2'], ['L2', 'L3'], ['L3', 'L1']]) if (ph[a] && ph[b]) out.push(volt(`U:${ph[a]}/${ph[b]}`, `Klemme ${ph[a]} gegen ${ph[b]} (${a} – ${b})`, 'Nennwert 400 V', { nenn: 400 }));
  return out;
}

// ---------- Bewertung: null = kein Wert, sonst { s: 'gut'|'schlecht'|'notiert', text } ----------
const zahlen = (st, werte, g) => st.filter(x => x.gruppe === g).map(x => werte[x.k]).filter(w => w && !w.op && Number.isFinite(w.v)).map(w => w.v);
export function bewerte(s, werte, L, alle = [s]) {
  const w = werte[s.k]; if (!w) return null; const gut = (text = '') => ({ s: 'gut', text }), schlecht = text => ({ s: 'schlecht', text }), notiert = (text = s.text) => ({ s: 'notiert', text });
  if (s.art === 'kontakt') {
    if (!s.soll) return notiert(); if (w.op === s.soll) return gut();
    return schlecht(s.soll === 'zu' ? 'Hier sollte Durchgang sein. Ausgelöst, betätigt, Kontakt defekt oder Leitung ab?' : 'Hier sollte kein Durchgang sein. Entweder klebt der Kontakt, oder es geht über einen anderen Weg in der Schaltung. Einen Draht abklemmen und nochmal messen.');
  }
  if (s.art === 'iso') { if (w.op === 'OL') return gut(); if (w.v >= L.motorIso) return gut(); return w.op === '>' ? notiert('Messbereich reicht für eine Bewertung nicht aus.') : schlecht(`Unter dem eingestellten Mindestwert von ${fmt(L.motorIso)} MΩ. Motor so nicht einschalten.`); }
  if (s.art === 'diode') return w.op === 'OL' ? schlecht('In Durchlassrichtung darf nicht OL kommen. Diode unterbrochen oder Spitzen vertauscht?') : w.v < 0.05 ? schlecht('Fast 0 V spricht für eine durchlegierte Diode. Leitungen abklemmen und nochmal messen.') : notiert('Alle Dioden sollen fast den gleichen Wert haben.');
  if (s.art === 'ohm' && (w.op === 'OL' || w.op === '>') && s.soll === 'zu') return w.op === '>' ? notiert('Größeren Messbereich wählen.') : schlecht('Unterbrochen: Hier muss Durchgang sein.');
  if (s.max && Number.isFinite(w.v)) return w.v > L[s.max] ? schlecht(`Über dem eingestellten Wert von ${fmt(L[s.max])} ${s.art === 'ohm' ? 'Ω' : 'V'}.`) : gut();
  if (s.nenn && Number.isFinite(w.v)) { const ab = Math.abs(w.v - s.nenn) / s.nenn * 100; return ab > L.uTol ? schlecht(`Weicht ${fmt(ab, 2)} % vom Nennwert ${s.nenn} V ab.`) : gut(); }
  if (s.gruppe && Number.isFinite(w.v)) { const v = zahlen(alle, werte, s.gruppe), soviel = alle.filter(x => x.gruppe === s.gruppe).length, mit = v.reduce((a, b) => a + b, 0) / v.length; if (v.length < soviel || !(mit > 0)) return notiert(`Für den Vergleich fehlen noch Werte (${v.length} von ${soviel}).`);
    const grenze = s.gruppe === 'strom' ? L.iUnsym : s.gruppe === 'wicklung' ? L.wicklung : null, sp = (Math.max(...v) - Math.min(...v)) / mit * 100; if (grenze === null) return notiert(); return sp > grenze ? schlecht(`Die Werte sind ungleich: ${fmt(sp, 2)} % Unterschied, auffällig ab ${fmt(grenze)} %.`) : gut(); }
  return notiert();
}
const EINHEIT = { iso: 'MΩ', ohm: 'Ω', volt: 'V', ampere: 'A', diode: 'V' };
export const wertText = (s, w) => !w ? '' : s.art === 'kontakt' ? (w.op === 'zu' ? 'Durchgang' : 'kein Durchgang') : w.op === 'OL' ? 'OL' : `${w.op === '>' ? '> ' : ''}${fmt(w.v)} ${EINHEIT[s.art]}`;
const sollText = s => s.art === 'kontakt' && s.soll ? `Soll: ${s.soll === 'zu' ? 'Durchgang' : 'kein Durchgang'}${s.text ? ` (${s.text})` : ''}` : s.art === 'iso' ? `Mindestens ${fmt(K.L.motorIso)} MΩ. ${s.text}` : s.text;

// ---------- Ansicht im Schaltschrank ----------
export function gruppen(ei) {
  const teile = ei.filter(e => e.art === 'bauteil' && e.bmk).sort((a, b) => vergl(a.bmk, b.bmk)).map(b => ({ ref: 'b:' + b.bmk, titel: b.bmk, unter: b.name, farbe: { schuetz: 6, zeitrelais: 6, schutz: 4, ueberlast: 4, motor: 5, taster: 2, schalter: 2, trafo: 3, netzteil: 3, versorgung: 3, gleichrichter: 3 }[bauart(b)] || 0, seiten: b.planSeiten, motor: bauart(b) === 'motor', st: stellenBauteil(b) }));
  const l = new Map(); for (const k of ei.filter(e => e.art === 'klemme')) l.set(k.leiste, [...(l.get(k.leiste) || []), k]);
  return [...teile, ...[...l].sort((a, b) => vergl(a[0], b[0])).map(([n, k]) => ({ ref: 'l:' + n, titel: n, unter: `Klemmleiste, ${k.length} ${k.length === 1 ? 'Klemme' : 'Klemmen'}`, st: stellenLeiste(k) }))].filter(g => g.st.length);
}
const messwerte = (ei, ref) => { const m = {}; for (const e of ei.filter(x => x.art === 'messwert' && x.ref === ref).sort((a, b) => b.ts - a.ts)) (m[e.k] ||= []).push(e); return m; };
const offen = new Set();
export function messenHtml(k, ei, plaene, modus, basis = `#/s/${k.id}/messen`) {
  modus = modus === 'ein' ? 'ein' : 'aus'; const alle = gruppen(ei), plan = plaene[0];
  if (!alle.length) return leer('Die App sucht hier heraus, wo du messen kannst. Dafür braucht sie Bauteile oder Klemmen. Am schnellsten geht es, wenn du im Schaltschrankbau einen Schaltplan auslesen lässt.', h`<a class="k2" href="#/schrankbau">Zu den Schaltplänen</a>`);
  const zeige = alle.map(g => { const w = messwerte(ei, g.ref), letzte = Object.fromEntries(Object.entries(w).map(([q, l]) => [q, l[0].w])); return { ...g, w, z: g.st.map(s => ({ s, b: bewerte(s, letzte, K.L, g.st) })) }; });
  const zahl = m => zeige.reduce((a, g) => a + g.z.filter(x => x.s.modus === m).length, 0), hier = zeige.map(g => ({ ...g, z: g.z.filter(x => x.s.modus === modus) })).filter(g => g.z.length);
  const ges = zahl(modus), da = hier.reduce((a, g) => a + g.z.filter(x => x.b).length, 0), auf = zeige.flatMap(g => g.z.filter(x => x.b?.s === 'schlecht').map(x => `${g.titel}: ${x.s.name}`));
  return h`${reiter(basis, [['aus', 'Spannungsfrei', zahl('aus')], ['ein', 'Unter Spannung', zahl('ein')]], modus)}
    ${modus === 'aus' ? h`<p class="vorsicht">${icon('warn')} Nur im spannungsfreien Zustand messen: Fünf Sicherheitsregeln einhalten.</p>` : h`<p class="vorsicht">${icon('warn')} Messung an der spannungsführenden Anlage: nur mit geeignetem Messgerät und Schutzausrüstung.</p>`}
    ${ges ? h`<p class="fortschritt"><progress max="${ges}" value="${da}"></progress> ${da} von ${ges} gemessen</p>` : ''}${zeige.some(g => g.z.some(x => x.b)) ? h`<div class="knopfreihe links"><button class="k2" data-a="messPdf" data-id="${k.id}">${icon('laden')}Messprotokoll als PDF</button></div>` : ''}
    ${auf.length ? h`<section class="karte befund auffaellig"><h3>${icon('warn')} Das solltest du dir ansehen</h3><ul>${auf.map(x => h`<li>${x}</li>`)}</ul></section>` : ''}
    ${plan ? h`<div class="knopfreihe links">${basis.startsWith('#/s/') ? h`<button class="k2" data-a="dateiAuf" data-id="${plan.id}">${icon('datei')}Schaltplan öffnen</button>` : ''}${plan.mime === 'application/pdf' && !ei.some(e => e.art === 'bauteil' && e.kontakte?.length) ? h`<a class="k3" href="#/auslesen/${plan.id}">${icon('lesen')}Plan nochmal auslesen: lädt Kontakte nach</a>` : ''}</div>` : ''}
    <div class="messliste">${hier.map(g => { const n = g.z.filter(x => x.b).length, s = g.z.some(x => x.b?.s === 'schlecht'); return h`<details class="karte" data-ref="${g.ref}" ${offen.has(k.id + g.ref) ? 'open' : ''}><summary><span><b class="bmk f${g.farbe ?? 1}">${g.titel}</b> ${g.unter}<small>${g.seiten?.length ? `Plan Seite ${g.seiten.join(', ')} · ` : ''}${n} von ${g.z.length} gemessen</small></span>${s ? h`<span class="marke auffaellig">${icon('warn')}prüfen</span>` : n === g.z.length ? h`<span class="marke ok">${icon('ok')}erledigt</span>` : ''}</summary>
      ${g.z.map(({ s: st, b }) => { const l = g.w[st.k] || []; return h`<button class="mstelle ${b?.s || ''}" data-a="messstelle" data-id="${k.id}" data-ref="${g.ref}" data-k="${st.k}"><span><b>${st.name}</b><small>${b?.s === 'schlecht' ? b.text : b?.s === 'notiert' ? b.text : sollText(st)}</small>${l[1] ? h`<small>Davor ${wertText(st, l[1].w)} am ${datum(l[1].ts)}</small>` : ''}</span>${l[0] ? h`<strong>${b.s === 'gut' ? icon('ok') : b.s === 'schlecht' ? icon('warn') : ''}${wertText(st, l[0].w)}</strong>` : h`<em>messen</em>`}</button>`; })}
      ${g.motor && modus === 'aus' ? h`<a class="k3" href="#/check/motor">Ausführliche Motorprüfung${icon('pfeil')}</a>` : ''}</details>`; })}</div>
    <p class="leise">Die Messstellen kommen aus den Kennzeichen, Bezeichnungen und Kontaktnummern im Plan. Was die App nicht erkennt, fehlt hier. Hinweis, keine Freigabe der Anlage.</p>`;
}
export function messenNach(el, kid) { for (const d of el.querySelectorAll('.messliste details')) d.ontoggle = () => { d.open ? offen.add(kid + d.dataset.ref) : offen.delete(kid + d.dataset.ref); }; }

// ---------- Messprotokoll ----------
// kopf: { titel, anlage, pruefer, geraet, offen: auch nicht gemessene Punkte }
export function messprotokollPdf(kopf, ei, L) {
  const d = new Pdf('Messprotokoll ' + kopf.titel), X = 42, E = 553, SP = [X, 222, 372, 452, 508], g = 8.4; let y = 48, n = 0, schlecht = 0, fehlt = 0;
  d.text(X, y, 'Messprotokoll', 18, { fett: true }); y += 24;
  [['Schaltplan', kopf.titel], ['Datum', datum(kopf.ts || Date.now())], ['Anlage', kopf.anlage], ['Messgerät', kopf.geraet], ['Geprüft von', kopf.pruefer]].forEach(([a, b], i) => { const x = i % 2 ? 315 : X, yy = y + Math.floor(i / 2) * 17; d.text(x, yy, a + ':', 9.5).text(x + 62, yy, b || '', 9.5, { fett: true, max: 170 }).linie(x + 62, yy + 3, x + 228, yy + 3); }); y += 50;
  const spalten = () => { ['Messpunkt', 'Sollwert / Hinweis', 'Messwert', 'Gemessen', 'Ergebnis'].forEach((t, i) => d.text(SP[i], y, t, 8, { fett: true })); y += 4; d.linie(X, y, E, y, 0.8); }, platz = b => { if (y + b <= 795) return; d.neueSeite(); y = 44; spalten(); };
  for (const [m, t] of [['aus', 'Spannungsfrei gemessen'], ['ein', 'Unter Spannung gemessen']]) { let kopfDa = false;
    for (const gr of gruppen(ei)) { const w = messwerte(ei, gr.ref), letzte = Object.fromEntries(Object.entries(w).map(([q, l]) => [q, l[0].w])), z = gr.st.filter(s => s.modus === m && (kopf.offen || w[s.k])); if (!z.length) continue;
      if (!kopfDa) { platz(60); y += 14; d.text(X, y, t, 12, { fett: true }); y += 16; spalten(); kopfDa = true; } platz(34); y += 15; d.text(X, y, `${gr.titel}  ${gr.unter || ''}`, 9.5, { fett: true, max: E - X }); y += 3;
      for (const s of z) { const v = w[s.k]?.[0], b = bewerte(s, letzte, L, gr.st), name = umbrechen(s.name, g, 172), so = umbrechen((b?.s === 'schlecht' ? b.text : sollText(s)) || '', 7.4, 142), hh = Math.max(name.length, so.length) * 10 + 3; platz(hh); name.forEach((q, i) => d.text(SP[0] + 6, y + 10 + i * 10, q, g)); so.forEach((q, i) => d.text(SP[1], y + 10 + i * 10, q, 7.4));
        d.text(SP[2], y + 10, v ? wertText(s, v.w) : '', g, { fett: true, max: 76 }).text(SP[3], y + 10, v ? datum(v.ts) : '', 7.6, { max: 52 }).text(SP[4], y + 10, !v ? 'offen' : b.s === 'gut' ? 'in Ordnung' : b.s === 'schlecht' ? 'AUFFÄLLIG' : 'notiert', 7.8, { fett: b?.s === 'schlecht', max: 45 }); if (v) n++; else fehlt++; if (b?.s === 'schlecht') schlecht++; y += hh; d.linie(X, y, E, y, 0.25); } } }
  platz(90); y += 22; d.text(X, y, `${n} Messwerte, davon ${schlecht} auffällig${kopf.offen ? `, ${fehlt} Punkte offen` : ''}`, 10, { fett: true }); y += 14;
  for (const q of umbrechen('„Notiert“ heißt: Der Wert ist mit Datenblatt oder Plan zu vergleichen, die App hat ihn nicht bewertet. „In Ordnung“ gilt nur für den einzelnen Messwert und die in der App eingestellten Grenzwerte. Das Protokoll ist keine Freigabe der Anlage.', 8, E - X)) { d.text(X, y, q, 8); y += 11; }
  y += 34; d.linie(X, y, X + 222, y).text(X, y + 10, 'Datum, Unterschrift', 8); const a = d.seiten.length; d.seiten.forEach((s, i) => { d.s = s; d.text(X, 822, `Seite ${i + 1} von ${a}`, 7).text(455, 822, 'Erstellt mit Elektro-App', 7); });
  return d.blob();
}

export const aktionen = {
  async messPdf({ id }) {
    const k = await db.hole('knoten', id), ei = (await db.wo('eintraege', 'projektId', k.projektId)).filter(e => e.knotenId === id), p = await db.hole('projekte', k.projektId), titel = p?.ordner ? p.name : [p?.name, k.name].filter(Boolean).join(', ');
    const w = await dialog({ titel: 'Messprotokoll', ok: 'PDF speichern', felder: [{ k: 'anlage', name: 'Anlage oder Auftrag' }, { k: 'pruefer', name: 'Geprüft von', wert: await db.einstellung('pruefer') }, { k: 'geraet', name: 'Messgerät', wert: await db.einstellung('messgeraet') }, { k: 'offen', name: 'Auch nicht gemessene Punkte anführen', typ: 'check' }] }); if (!w) return;
    if (w.pruefer) await db.einstellung('pruefer', w.pruefer); if (w.geraet) await db.einstellung('messgeraet', w.geraet); ladeHerunter(messprotokollPdf({ ...w, titel }, ei, K.L), dateiname('Messprotokoll ' + titel) + '.pdf'); meldung('Messprotokoll gespeichert');
  },
  async messstelle({ id, ref, k }) {
    const kn = await db.hole('knoten', id), ei = (await db.wo('eintraege', 'projektId', kn.projektId)).filter(e => e.knotenId === id), g = gruppen(ei).find(x => x.ref === ref), s = g?.st.find(x => x.k === k); if (!s) return;
    const alt = messwerte(ei, ref)[k]?.[0], felder = s.art === 'kontakt' ? [{ k: 'op', name: 'Was zeigt das Messgerät?', typ: 'select', wert: alt?.w.op || '', opt: [['', 'bitte wählen'], ['zu', 'Durchgang'], ['auf', 'kein Durchgang (OL)']] }]
      : [{ k: 'v', name: 'Messwert', typ: 'zahl', einheit: EINHEIT[s.art], neg: s.art === 'volt' }, ...(['volt', 'ampere'].includes(s.art) ? [] : [{ k: 'op', name: 'Anzeige', typ: 'select', opt: [['', 'Zahl wie eingegeben'], ...(s.art === 'diode' ? [] : [['>', 'größer als (Messbereich überschritten)']]), ['OL', 'OL, kein Durchgang']] }])];
    if (alt) felder.push({ k: '_weg', name: `Letzten Wert (${wertText(s, alt.w)}) löschen`, typ: 'check' });
    const w = await dialog({ titel: `${g.titel}: ${s.name}`, inhalt: h`<p class="leise">${sollText(s)}</p>`, felder, pruefe: x => { if (x._weg) return; if (s.art === 'kontakt' ? !x.op : x.op !== 'OL' && !Number.isFinite(x.v)) throw new Error('Bitte einen Messwert eingeben.'); } }); if (!w) return;
    if (w._weg) { await db.loesche('eintraege', alt.id); meldung('Messwert gelöscht'); neu(); return; }
    const wert = s.art === 'kontakt' ? { v: null, op: w.op } : w.op === 'OL' ? { v: null, op: 'OL' } : { v: s.art === 'volt' ? Math.abs(w.v) : w.v, op: w.op || '' };
    await db.speichere('eintraege', { art: 'messwert', projektId: kn.projektId, knotenId: id, ref, k, w: wert, ts: Date.now() });
    const l = Object.fromEntries(Object.entries(messwerte(ei, ref)).map(([q, x]) => [q, x[0].w])), b = bewerte(s, { ...l, [k]: wert }, K.L, g.st); offen.add(id + ref); meldung(b.s === 'schlecht' ? 'Gespeichert, bitte ansehen: ' + b.text : 'Messwert gespeichert', b.s === 'schlecht'); neu();
  }
};
