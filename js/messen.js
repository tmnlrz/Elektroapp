// Stromkreis: Diagnose, Messungen, Verlauf, Daten – und die Messwert-Eingabe (zuerst fürs Handy).
import * as db from './db.js';
import { h, icon, feld, einheitWahl, dialog, frage, meldung, leer, lokalZeit, eingabe } from './ui.js';
import { K, neu, geh, reiter, knotenName, pfadText, vergl, SICHERHEIT } from './kern.js';
import { zahl, fmt, umrechnen, EINHEIT_WAHL } from './calc.js';
import { MESSARTEN, POSITIONEN, posName, artenFuer, feldName, feldEinheit } from './messarten.js';
import { diagnose, verlaeufe, sollwerte, messText, datum } from './diagnose.js';
import { abhilfe, NACH_BEHEBEN } from './abhilfe.js';
import { limitDef, STATUS_TEXT, NORMSTAND } from './limits.js';

export const STUFEN = { 3: ['dringend', 'Dringend prüfen'], 2: ['auffaellig', 'Auffällig'], 1: ['info', 'Hinweis'], 0: ['messung', 'Messung prüfen'] };
const zeit = ts => new Date(ts).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const zustandName = (typ, z) => MESSARTEN[typ].zustand?.opt.find(o => o[0] === z)?.[1] || '';

export function ampel(kreis, messungen) {
  if (!messungen.length) return { stufe: -1, text: 'keine Messung', anzahl: 0 };
  const b = diagnose(kreis, messungen, K.L), s = b.length ? Math.max(...b.map(x => x.stufe)) : null;
  return s === null ? { stufe: null, text: 'nichts auffällig', anzahl: 0 } : { stufe: s, text: STUFEN[s][1], anzahl: b.length, erster: b[0] };
}
export const marke = a => h`<span class="marke ${a.stufe === null ? 'ok' : a.stufe < 0 ? 'leer' : STUFEN[a.stufe][0]}">${a.stufe === null ? icon('ok') : a.stufe >= 2 ? icon('warn') : ''}${a.text}</span>`;

const uliste = (t, l) => l?.length ? h`<h4>${t}</h4><ul>${l.map(x => h`<li>${x}</li>`)}</ul>` : '';
export function befundKarte(b, offen) {
  const lim = (b.limits || []).map(limitDef).filter(Boolean);
  return h`<article class="karte befund ${STUFEN[b.stufe][0]}"><p class="kopfzeile"><span class="marke ${STUFEN[b.stufe][0]}">${b.stufe >= 2 ? icon('warn') : icon('info')}${STUFEN[b.stufe][1]}</span><small>${MESSARTEN[b.typ].name} · ${b.wo} · ${datum(b.ts)}</small></p>
    <h3>${b.titel}</h3><p class="wert">${b.wert}</p>${b.vergleich ? h`<p class="leise">${b.vergleich}</p>` : ''}
    <div class="ort ${b.ort.klar ? 'klar' : ''}"><h4>Wo suchen?</h4><p>${b.ort.text}</p></div>
    <details ${offen ? 'open' : ''}><summary>Was kann es sein, wie behebe ich es?</summary>${b.ursachen?.length ? h`<h4>Mögliche Ursachen und Behebung</h4><ul class="ursachen">${b.ursachen.map(u => { const a = abhilfe(u); return h`<li><b>${u}</b>${a ? h`<span>${icon('werkzeug')}${a}</span>` : ''}</li>`; })}</ul>` : ''}${uliste('Zum Eingrenzen als Nächstes messen', b.weiter)}${b.ursachen?.length ? h`<p class="vorsicht">${icon('warn')} ${NACH_BEHEBEN}</p>` : ''}
    ${lim.length ? h`<h4>Verwendete Vergleichswerte</h4><ul class="quellen">${lim.map(l => { const eigen = l.id in K.eigene; return h`<li>${l.name}: <b>${fmt(K.L[l.id])} ${l.einheit}</b> <span class="status ${eigen ? 'eigen' : l.status}">${STATUS_TEXT[eigen ? 'eigen' : l.status]}</span><br><small>${eigen ? 'Von dir geändert.' : l.quelle}</small></li>`; })}</ul>` : ''}</details></article>`;
}

// Woran wird gemessen? Kurzer Text über den Eingabefeldern.
function massstab(typ, kreis) {
  const S = sollwerte(kreis, K.L), L = K.L;
  if (typ === 'iso') return `Mindestens ${fmt(S.iso)} MΩ bei ${S.testU} V Prüfspannung`;
  if (typ === 'pe') return S.Rpe ? `Leitung gerechnet ${fmt(S.Rpe)} Ω, auffällig ab ${fmt(S.Rpe * L.rFaktor + L.rZuschlag)} Ω` : `Richtwert ${fmt(L.peRicht)} Ω. Mit Länge und Querschnitt im Stromkreis wird es genauer.`;
  if (typ === 'durchgang') return S.Rl ? `Leitung gerechnet ${fmt(S.Rl)} Ω je Leiter` : 'Verglichen werden die Leiter untereinander.';
  if (typ === 'zs') { if (kreis.netz === 'TT') return kreis.idn ? `TT mit RCD: höchstens ${fmt(Math.min(S.U0 / (L.ttFaktor * kreis.idn / 1000), L.ttMax))} Ω` : 'TT: Bitte RCD im Stromkreis eintragen.'; if (kreis.netz === 'IT') return 'IT-Netz: keine automatische Bewertung.'; return S.Zs ? `Höchstens ${fmt(S.Zs)} Ω (Ia = ${fmt(S.Ia)} A, 2/3-Regel)` : 'Schutzgerät und Nennstrom im Stromkreis eintragen, dann wird bewertet.'; }
  if (typ === 'spannung') return S.sys === '3' ? `Nennwerte ${fmt(S.U0)} V / ${fmt(S.Ull, 3)} V` : `Nennwert ${fmt(S.U0)} V`;
  if (typ === 'rcd') return kreis.idn ? `IΔn = ${fmt(kreis.idn)} mA, bei 1 × IΔn höchstens ${fmt(kreis.rcdS ? L.rcdS1max : L.rcdT1)} ms` : 'IΔn im Stromkreis eintragen, dann wird der Auslösestrom bewertet.';
  if (typ === 'strom') return kreis.in ? `Schutzgerät ${fmt(kreis.in)} A` : 'Nennstrom im Stromkreis eintragen für den Überlast-Vergleich.';
  return '';
}

// ---------- Stromkreis-Seite ----------
export const NETZ_STANDARD = 'TN-C-S';
export const KREISFELDER = k => [
  { k: 'name', name: 'Bezeichnung', pflicht: true, wert: k.name }, { k: 'bmk', name: 'Kennzeichen (z. B. -F3)', wert: k.bmk },
  { k: 'system', name: 'Stromart', typ: 'select', wert: k.system || '1', opt: [['1', 'Wechselstrom (L, N)'], ['3', 'Drehstrom (L1, L2, L3)'], ['dc', 'Gleichstrom']] },
  { k: 'netz', name: 'Netzform', typ: 'select', wert: k.netz || NETZ_STANDARD, hilfe: 'Vorgabe ist TN-C-S (Nullung)', opt: [['TN-C-S', 'TN-C-S (Nullung)'], ['TN-S', 'TN-S'], ...(k.netz === 'TN' ? [['TN', 'TN (ohne nähere Angabe)']] : []), ['TT', 'TT (FI-Schutzschaltung)'], ['IT', 'IT']] },
  { k: 'u0', name: 'Spannung L gegen N', typ: 'zahl', einheit: 'V', wert: k.u0, hilfe: 'Leer = 230 V, bei Gleichstrom 24 V' },
  { k: 'schutz', name: 'Schutzgerät', typ: 'select', wert: k.schutz || '', opt: [['', 'keine Angabe'], ['B', 'LS-Schalter B'], ['C', 'LS-Schalter C'], ['D', 'LS-Schalter D'], ['G', 'Schmelzsicherung gG'], ['A', 'anderes (Ia eingeben)']] },
  { k: 'in', name: 'Nennstrom In', typ: 'zahl', einheit: 'A', wert: k.in }, { k: 'ia', name: 'Abschaltstrom Ia', typ: 'zahl', einheit: 'A', wert: k.ia, hilfe: 'Nur für Leistungsschalter und andere, laut Datenblatt' },
  { k: 'laenge', name: 'Leitungslänge (einfach)', typ: 'zahl', einheit: 'm', wert: k.laenge }, { k: 'a', name: 'Querschnitt Außenleiter', typ: 'zahl', einheit: 'mm²', wert: k.a },
  { k: 'ape', name: 'Querschnitt PE', typ: 'zahl', einheit: 'mm²', wert: k.ape, hilfe: 'Leer = wie Außenleiter' }, { k: 'material', name: 'Leitermaterial', typ: 'select', wert: k.material || 'cu', opt: [['cu', 'Kupfer'], ['al', 'Aluminium']] },
  { k: 'idn', name: 'RCD IΔn', typ: 'zahl', einheit: 'mA', wert: k.idn, hilfe: 'Leer = kein RCD' }, { k: 'rcdTyp', name: 'RCD Typ', typ: 'select', wert: k.rcdTyp || '', opt: [['', 'keine Angabe'], ['AC', 'AC'], ['A', 'A'], ['F', 'F'], ['B', 'B']] },
  { k: 'verbraucher', name: 'Verbraucher', wert: k.verbraucher },
  { k: 'rcdS', name: 'RCD ist selektiv [S]', typ: 'check', wert: k.rcdS }, { k: 'verteilung', name: 'Verteilungsleitung (kein Endstromkreis)', typ: 'check', wert: k.verteilung }, { k: 'selv', name: 'Schutzkleinspannung (SELV/PELV)', typ: 'check', wert: k.selv }
];
const datenListe = (k) => { const o = (f, w) => f.typ === 'select' ? f.opt.find(x => x[0] === w)?.[1] : f.typ === 'check' ? (w ? 'ja' : '') : w ? `${typeof w === 'number' ? fmt(w) : w} ${f.einheit || ''}` : ''; return KREISFELDER(k).slice(2).map(f => [f.name, o(f, f.wert)]).filter(x => x[1]); };

export async function kreisSeite(id, tab = 'diagnose') {
  const k = await db.hole('knoten', id); if (!k) return null;
  const [p, knoten, mess] = await Promise.all([db.hole('projekte', k.projektId), db.wo('knoten', 'projektId', k.projektId), db.wo('messungen', 'kreisId', id)]);
  mess.sort((a, b) => b.ts - a.ts);
  const schrank = knoten.find(x => x.id === k.elternId);
  let inhalt;
  if (tab === 'messungen') inhalt = messListe(k, mess);
  else if (tab === 'verlauf') inhalt = verlaufHtml(k, mess);
  else if (tab === 'daten') inhalt = h`<section class="karte"><dl class="daten">${datenListe(k).map(([a, b]) => h`<div><dt>${a}</dt><dd>${b}</dd></div>`)}</dl><div class="knopfreihe"><button class="k2" data-a="kreisDaten" data-id="${id}">${icon('stift')}Daten ändern</button><button class="kWeg" data-a="knotenLoeschen" data-id="${id}">${icon('weg')}Löschen</button></div></section>`;
  else { const b = diagnose(k, mess, K.L);
    inhalt = !mess.length ? leer('Noch keine Messwerte. Trag die erste Messung ein, dann beginnt die Auswertung.', h`<a class="k1" href="#/m/neu/${id}">${icon('plus')}Messwert eingeben</a>`)
      : h`${SICHERHEIT}${b.length ? h`<div class="befunde">${b.map((x, i) => befundKarte(x, i === 0))}</div>` : h`<section class="karte befund okk"><h3>${icon('ok')} In den eingegebenen Werten fällt nichts auf</h3><p class="leise">Bewertet wurden ${mess.length === 1 ? 'eine Messung' : mess.length + ' Messungen'}. Fehlende Messungen und Sichtprüfung kann die App nicht beurteilen.</p></section>`}`; }
  return { titel: knotenName(k), unter: `${p?.name || ''} › ${pfadText(knoten, schrank)}`, zurueck: schrank ? `#/s/${schrank.id}` : `#/p/${k.projektId}`,
    html: h`<a class="k1 voll" href="#/m/neu/${id}">${icon('plus')}Messwert eingeben</a>${reiter(`#/k/${id}`, [['diagnose', 'Diagnose'], ['messungen', 'Messungen', mess.length], ['verlauf', 'Verlauf'], ['daten', 'Stromkreis']], tab)}${inhalt}`, nach: tab === 'verlauf' ? chartTippen : null };
}
const werteText = (m, sys) => [...Object.entries(m.werte).map(([w, v]) => `${feldName(m.typ, w, sys)}: ${messText(v, feldEinheit(m.typ, w))}`), ...(MESSARTEN[m.typ].zusatz || []).filter(z => m.extra?.[z.k] !== undefined && m.extra[z.k] !== '').map(z => `${z.name.replace('?', '')}: ${z.opt ? z.opt.find(o => o[0] === m.extra[z.k])?.[1] : fmt(m.extra[z.k]) + ' ' + z.einheit}`)];
function messListe(k, mess) {
  return mess.length ? h`<ul class="zeilen">${mess.map(m => h`<li><a href="#/m/${m.id}"><b>${MESSARTEN[m.typ].name}</b><small>${zeit(m.ts)} · ${m.ort || posName(m.pos)}${m.zustand ? ` · ${MESSARTEN[m.typ].zustand?.name} ${zustandName(m.typ, m.zustand)}` : ''}</small><span>${werteText(m, k.system).join(' · ')}</span>${m.notiz ? h`<small>${m.notiz}</small>` : ''}</a></li>`)}</ul>` : leer('Noch keine Messungen.');
}

// ---------- Verlauf ----------
function verlaufHtml(k, mess) {
  const S = sollwerte(k, K.L), v = verlaeufe(k, mess, K.L).filter(x => x.punkte.length > 1).sort((a, b) => !!b.aenderung - !!a.aenderung || vergl(a.typ + a.key, b.typ + b.key));
  if (!v.length) return leer('Für einen Verlauf braucht es mindestens zwei Messungen am selben Messpunkt.');
  const grenze = x => x.typ === 'iso' ? [S.iso, 'Mindestwert'] : x.typ === 'zs' && x.key.endsWith('PE') && !['TT', 'IT'].includes(k.netz) && S.Zs ? [S.Zs, 'Höchstwert'] : x.typ === 'rcd' && x.key === 't1' ? [k.rcdS ? K.L.rcdS1max : K.L.rcdT1, 'Höchstwert'] : null;
  return h`<div class="charts">${v.map(x => h`<section class="karte"><h3>${MESSARTEN[x.typ].name} ${x.typ === 'pe' ? '' : x.name}</h3><p class="leise">${x.wo}${x.zustand ? ` · ${zustandName(x.typ, x.zustand)}` : ''}</p>
    ${x.aenderung ? h`<p class="bewertung ${x.aenderung.schlechter ? 'schlecht' : 'neutral'}">${icon('warn')} Verändert seit ${datum(x.aenderung.seit)}${x.aenderung.davor ? ` (davor noch normal am ${datum(x.aenderung.davor)})` : ''}</p>` : h`<p class="bewertung gut">${icon('ok')} Kein auffälliger Sprung</p>`}
    ${chart(x, grenze(x))}<details><summary>Werte als Tabelle</summary><table><thead><tr><th>Datum</th><th>Wert</th></tr></thead><tbody>${x.punkte.map(p => h`<tr><td>${zeit(p.ts)}</td><td>${messText(p.w, x.einheit)}</td></tr>`)}</tbody></table></details></section>`)}</div>`;
}
function chart(v, grenze) {
  const pt = v.punkte.filter(p => Number.isFinite(p.z)); if (pt.length < 2) return h`<p class="leise">Zu wenige Zahlenwerte für ein Diagramm. Siehe Tabelle.</p>`;
  const B = 340, H = 170, l = 52, r = 14, o = 14, u = 26, ys = [...pt.map(p => p.z), ...(grenze ? [grenze[0]] : [])];
  let mi = Math.min(...ys), ma = Math.max(...ys); const log = v.typ === 'iso' && mi > 0 && ma / mi > 20;
  const f = log ? Math.log10 : x => x; mi = f(mi); ma = f(ma); const rand = (ma - mi || Math.abs(ma) || 1) * 0.12; mi = v.typ !== 'spannung' && !log ? Math.max(0, mi - rand) : mi - rand; ma += rand;
  const t0 = pt[0].ts, t1 = pt[pt.length - 1].ts, X = t => t1 === t0 ? (l + B - r) / 2 : l + (t - t0) / (t1 - t0) * (B - l - r), Y = z => H - u - (f(z) - mi) / (ma - mi) * (H - o - u);
  const achse = [0, 0.5, 1].map(q => { const w = mi + (ma - mi) * q; return [H - u - q * (H - o - u), log ? 10 ** w : w]; });
  const e = pt[pt.length - 1];
  return h`<svg class="chart" viewBox="0 0 ${B} ${H}" role="img" aria-label="Verlauf ${v.name}, letzter Wert ${messText(e.w, v.einheit)}">
    ${achse.map(([y, w]) => h`<line class="raster" x1="${l}" x2="${B - r}" y1="${y}" y2="${y}"/><text x="${l - 6}" y="${y + 4}" text-anchor="end">${fmt(w, 3)}</text>`)}
    ${grenze ? h`<line class="grenze" x1="${l}" x2="${B - r}" y1="${Y(grenze[0])}" y2="${Y(grenze[0])}"/><text class="gt" x="${l + 4}" y="${Y(grenze[0]) - 5}">${grenze[1]} ${fmt(grenze[0], 3)}</text>` : ''}
    <polyline points="${pt.map(p => X(p.ts).toFixed(1) + ',' + Y(p.z).toFixed(1)).join(' ')}"/>
    ${pt.map(p => h`<g class="punkt" tabindex="0" data-t="${datum(p.ts)}: ${messText(p.w, v.einheit)}"><circle class="ziel" cx="${X(p.ts)}" cy="${Y(p.z)}" r="18"/><circle cx="${X(p.ts)}" cy="${Y(p.z)}" r="4.500"/><title>${datum(p.ts)}: ${messText(p.w, v.einheit)}</title></g>`)}
    <text x="${l}" y="${H - 6}">${datum(t0)}</text><text x="${B - r}" y="${H - 6}" text-anchor="end">${datum(t1)}</text></svg>
    <p class="leise charttext" aria-live="polite">Zuletzt ${messText(e.w, v.einheit)}${log ? ' · Skala logarithmisch' : ''} · Punkt antippen für Details</p>`;
}
function chartTippen(el) { for (const p of el.querySelectorAll('.punkt')) p.onclick = p.onfocus = p.onmouseenter = () => { p.closest('.karte').querySelector('.charttext').textContent = p.dataset.t; }; }

// ---------- Messwert eingeben ----------
const entwurf = {
  hole(kid) { try { return JSON.parse(sessionStorage.getItem('entwurf:' + kid)); } catch { return null; } },
  setze(kid, d) { try { d ? sessionStorage.setItem('entwurf:' + kid, JSON.stringify(d)) : sessionStorage.removeItem('entwurf:' + kid); } catch { /* nicht schlimm */ } }
};
const wahl = (name, opt, wert, leerText) => h`<div class="wahl" role="radiogroup" data-wahl="${name}">${(leerText ? [['', leerText]] : []).concat(opt).map(([v, t]) => h`<label><input type="radio" name="${name}" value="${v}" ${String(v) === String(wert ?? '') ? 'checked' : ''}><span>${t}</span></label>`)}</div>`;

// Messcheck ohne Projekt: Die Angaben zum Stromkreis liegen nur auf diesem Gerät.
export function checkKreis(neu) {
  const std = { system: '1', netz: NETZ_STANDARD };
  try { if (neu) localStorage.setItem('elektro-app-check', JSON.stringify(neu)); const k = JSON.parse(localStorage.getItem('elektro-app-check')); if (k && ['1', '3', 'dc'].includes(k.system)) return { ...std, ...k, id: 'schnell' }; } catch { /* Vorgabe */ }
  return { ...std, ...neu, id: 'schnell' };
}
export function checkSeite(typ) {
  if (typ && MESSARTEN[typ]) return messungSeite('neu', 'schnell', typ);
  const k = checkKreis(), angaben = datenListe(k).filter(([n]) => n !== 'Stromart').map(([a, b]) => `${a}: ${b}`).join(' · ');
  return { titel: 'Messcheck', html: h`<p class="leise">Wert eingeben, sofort Auswertung. Ganz ohne Projekt.</p>
    <a class="motorknopf" href="#/check/motor">${icon('maschine')}<span><b>Motor prüfen</b><small>Isolation U, V, W in MΩ und Wicklungen</small></span></a>
    <h2>Einzelne Messung</h2><div id="art">${wahl('system', [['1', 'Wechselstrom'], ['3', 'Drehstrom'], ['dc', 'Gleichstrom']], k.system)}</div>
    <div class="arten gross">${artenFuer(k.system).map(([t, a]) => h`<a href="#/check/${t}"><span class="symbol">${a.symbol}</span>${a.name.replace('Schleifenimpedanz', 'Schleifen\u00adimpedanz')}</a>`)}</div>
    <section class="karte"><h2>Angaben zum Stromkreis</h2><p class="leise">${angaben}</p><p class="leise">Mit Schutzgerät, Nennstrom, Länge und Querschnitt wird die Auswertung genauer.</p><button class="k2" data-a="checkDaten">${icon('stift')}Angaben ändern</button></section>`,
    nach(el) { el.querySelector('#art').onchange = e => { checkKreis({ ...checkKreis(), system: e.target.value }); neu(); }; } };
}

export async function messungSeite(id, kreisId, typVor) {
  const schnell = kreisId === 'schnell';
  const alt = id === 'neu' ? null : await db.hole('messungen', id); if (id !== 'neu' && !alt) return null;
  const k = schnell ? checkKreis() : await db.hole('knoten', alt?.kreisId || kreisId); if (!k) return null;
  const andere = schnell ? [] : (await db.wo('messungen', 'kreisId', k.id)).filter(m => m.id !== alt?.id), sys = k.system || '3', arten = artenFuer(sys);
  const d = alt ? { typ: alt.typ, pos: alt.pos, ort: alt.ort, zustand: alt.zustand, w: alt.werte, x: alt.extra, geraet: alt.geraet, notiz: alt.notiz, ts: alt.ts }
    : entwurf.hole(k.id) || { typ: typVor, pos: andere.sort((a, b) => b.ts - a.ts)[0]?.pos || 'anfang', geraet: await db.einstellung('messgeraet') || '' };
  if (!alt && typVor) d.typ = typVor;
  if (!MESSARTEN[d.typ] || (!alt && !arten.some(a => a[0] === d.typ))) d.typ = arten[0][0];
  const A = MESSARTEN[d.typ];
  const wertFeld = f => { const w = d.w?.[f.k]; return h`<div class="messfeld"><label for="w_${f.k}">${f.name}</label><div>${A.op ? h`<select name="o_${f.k}" aria-label="${f.name}: Art der Anzeige"><option value="=">=</option><option value=">" ${w?.op === '>' ? 'selected' : ''}>&gt;</option><option value="OL" ${w?.op === 'OL' ? 'selected' : ''}>OL</option></select>` : ''}<input id="w_${f.k}" name="w_${f.k}" inputmode="decimal" autocomplete="off" enterkeyhint="next" value="${w?.op === 'OL' ? '' : w?.roh ?? eingabe(w?.e ? umrechnen(w.v, f.einheit, w.e) : w?.v)}" ${w?.op === 'OL' ? 'disabled' : ''}>${EINHEIT_WAHL[f.einheit] ? einheitWahl(f.k, f.einheit, w?.e) : h`<i>${f.einheit}</i>`}</div></div>`; };
  const html = h`<form id="mess" novalidate>
    ${alt || schnell ? '' : h`<div class="arten">${arten.map(([t, a]) => h`<button type="button" data-typ="${t}" class="${t === d.typ ? 'an' : ''}" ${t === d.typ ? h`aria-pressed="true"` : ''}><span class="symbol">${a.symbol}</span>${a.name.replace('Schleifenimpedanz', 'Schleifen\u00adimpedanz')}</button>`)}</div>`}
    <div class="zwei"><div>
    <section class="karte" id="messkarte"><h2>${A.name}</h2>${A.spannungsfrei ? h`<p class="vorsicht">${icon('warn')} Nur im spannungsfreien Zustand messen: Fünf Sicherheitsregeln einhalten.</p>` : h`<p class="vorsicht">${icon('warn')} Messung an der spannungsführenden Anlage: nur mit geeignetem Messgerät und Schutzausrüstung.</p>`}
      <p class="leise">${massstab(d.typ, k)}</p>
      <h4>Wo gemessen?</h4>${wahl('pos', POSITIONEN, d.pos)}
      ${A.zustand ? h`<h4>${A.zustand.name}</h4>${wahl('zustand', A.zustand.opt, d.zustand, 'weiß nicht')}` : ''}
      <div class="messfelder">${A.felder(sys).map(wertFeld)}</div>
      ${A.hilfe ? h`<p class="leise">${A.hilfe}</p>` : ''}${A.op ? h`<p class="leise">„&gt;“ = Messbereich überschritten, „OL“ = kein Durchgang.</p>` : ''}
      ${(A.zusatz || []).filter(z => !z.nur3 || sys === '3').map(z => z.zahl ? feld({ k: 'x_' + z.k, name: z.name, typ: 'zahl', einheit: z.einheit, wert: d.x?.[z.k] }) : h`<h4>${z.name}</h4>${wahl('x_' + z.k, z.opt, d.x?.[z.k], z.pflicht ? '' : 'keine Angabe')}`)}
    </section>
    <details class="karte" ${d.ort || d.notiz ? 'open' : ''}><summary>Genauer Ort, Messgerät, Notiz, Datum</summary><div class="felder">${feld({ k: 'ort', name: 'Genauer Ort (z. B. Klemme -X1:4)', wert: d.ort })}${feld({ k: 'geraet', name: 'Messgerät', wert: d.geraet })}${feld({ k: 'notiz', name: 'Notiz', wert: d.notiz })}${feld({ k: 'ts', name: 'Datum und Uhrzeit', typ: 'zeit', wert: d.ts })}</div></details>
    </div><div id="live" aria-live="polite"></div></div>
    <div class="unten"><button type="button" id="kurz" hidden></button>${alt ? h`<button type="button" class="kWeg" data-a="messungLoeschen" data-id="${alt.id}" aria-label="Messung löschen">${icon('weg')}</button>` : schnell ? h`<button type="button" class="k2" id="leeren">Leeren</button>` : h`<button type="submit" class="k2" value="weiter">Speichern + nächste</button>`}<button type="submit" class="k1" value="fertig">${schnell ? 'Im Projekt speichern' : 'Speichern'}</button></div></form>`;
  return { titel: schnell ? A.name : alt ? 'Messung ändern' : 'Messwert eingeben', unter: schnell ? 'Messcheck' : knotenName(k), zurueck: schnell ? '#/check' : `#/k/${k.id}`, html, zu: typVor && !schnell && '#messkarte', nach(el) {
    const form = el.querySelector('#mess'), live = el.querySelector('#live'); let zeitGewaehlt = !!(alt || d.ts), sperre = false;
    const kurz = el.querySelector('#kurz'); kurz.onclick = () => live.scrollIntoView({ behavior: 'smooth' });
    el.querySelector('#leeren')?.addEventListener('click', () => { entwurf.setze(k.id, { typ: d.typ, geraet: form.elements.geraet.value.trim() }); neu(); });
    const lese = streng => {
      const w = {}, x = {}, roh = {}, fehler = [];
      for (const f of A.felder(sys)) { const op = form.elements['o_' + f.k]?.value || '=', t = form.elements['w_' + f.k].value.trim();
        if (op === 'OL') { w[f.k] = { v: null, op }; roh[f.k] = w[f.k]; continue; } if (!t) continue;
        const v = zahl(t), eh = form.elements['e_' + f.k]?.value || f.einheit; roh[f.k] = { roh: t, op, e: eh }; if (!Number.isFinite(v) || (v < 0 && !(sys === 'dc' && ['spannung', 'strom'].includes(d.typ)))) { fehler.push(f); continue; } w[f.k] = { v: umrechnen(v, eh, f.einheit), op, e: eh }; }
      for (const z of A.zusatz || []) { const e = form.elements['x_' + z.k]; if (!e || e.value === '') continue; if (z.zahl) { const v = zahl(e.value); if (Number.isFinite(v) && v > 0) x[z.k] = v; else fehler.push({ ...z, k: null }); } else x[z.k] = e.value; }
      const r = { typ: d.typ, pos: form.elements.pos?.value || '', ort: form.elements.ort.value.trim(), zustand: form.elements.zustand?.value || '', geraet: form.elements.geraet.value.trim(), notiz: form.elements.notiz.value.trim(), ts: zeitGewaehlt ? new Date(form.elements.ts.value).getTime() : Date.now(), werte: w, extra: x };
      for (const i of form.querySelectorAll('.messfeld input')) i.classList.toggle('falsch', fehler.some(f => 'w_' + f.k === i.name));
      if (streng) { if (fehler.length) { form.elements['w_' + fehler[0].k]?.focus(); throw new Error(`„${fehler[0].name}“ ist keine gültige Zahl.`); } if (!Object.keys(w).length && !Object.keys(x).some(q => !['testU', 'form', 'soll', 'schaltung'].includes(q))) throw new Error('Bitte mindestens einen Messwert eingeben.'); if (!Number.isFinite(r.ts)) throw new Error('Bitte Datum und Uhrzeit prüfen.'); }
      return { r, roh, fehler };
    };
    const pruefe = () => {
      const { r, roh, fehler } = lese(false);
      if (!alt) entwurf.setze(k.id, { typ: d.typ, pos: r.pos, ort: r.ort, zustand: r.zustand, w: roh, x: r.extra, geraet: r.geraet, notiz: r.notiz, ts: zeitGewaehlt ? r.ts : undefined });
      kurz.hidden = !Object.keys(r.werte).length && !Object.keys(r.extra).length;
      if (kurz.hidden) { live.innerHTML = h`<section class="karte leise">Die Auswertung erscheint hier sofort, wenn du einen Wert eingibst.</section>`.s; return; }
      const b = diagnose(k, [...andere.filter(m => m.ts <= r.ts), { ...r, id: 'live' }], K.L).filter(x => x.typ === d.typ && x.ts === r.ts);
      const o = b[0]; kurz.className = o ? STUFEN[o.stufe][0] : 'ok'; kurz.innerHTML = (fehler.length ? h`${icon('warn')}<span>${fehler[0].name}: Zahl nicht lesbar</span>` : o ? h`${icon(o.stufe >= 2 ? 'warn' : 'info')}<span>${o.titel}${b.length > 1 ? ` (+${b.length - 1})` : ''}</span>` : h`${icon('ok')}<span>Nichts auffällig</span>`).s;
      live.innerHTML = h`<h2>Sofort-Auswertung</h2>${fehler.length ? h`<p class="bewertung schlecht">${icon('warn')} Nicht lesbar: ${fehler.map(f => f.name).join(', ')}</p>` : ''}${b.length ? b.map((x, i) => befundKarte(x, i === 0)) : fehler.length ? '' : h`<section class="karte befund okk"><h3>${icon('ok')} In diesen Werten fällt nichts auf</h3></section>`}<p class="leise">Hinweis, keine Freigabe der Anlage.</p>`.s;
    };
    form.oninput = e => { if (e.target.name === 'ts') zeitGewaehlt = true; if (e.target.name?.startsWith('o_')) { const i = form.elements['w_' + e.target.name.slice(2)]; i.disabled = e.target.value === 'OL'; if (i.disabled) i.value = ''; } pruefe(); };
    form.onkeydown = e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); const l = [...form.querySelectorAll('.messfeld input:not(:disabled)')], n = l[l.indexOf(e.target) + 1]; if (l.includes(e.target) && n) n.focus(); else e.target.blur(); };
    for (const b of form.querySelectorAll('[data-typ]')) b.onclick = () => { const { r } = lese(false); entwurf.setze(k.id, { typ: b.dataset.typ, pos: r.pos, ort: r.ort, geraet: r.geraet, notiz: r.notiz, ts: zeitGewaehlt ? r.ts : undefined }); geh(`#/m/neu/${k.id}/${b.dataset.typ}`); };
    form.onsubmit = async e => {
      e.preventDefault(); if (sperre) return; const weiter = e.submitter?.value === 'weiter';
      try { const { r } = lese(true); sperre = true;
        if (schnell) { await insProjekt(r, sys); sperre = false; return; }
        await db.speichere('messungen', { ...(alt || {}), ...r, projektId: k.projektId, kreisId: k.id }); if (r.geraet) await db.einstellung('messgeraet', r.geraet);
        meldung('Messung gespeichert');
        if (weiter) { const i = arten.findIndex(a => a[0] === d.typ), n = arten[(i + 1) % arten.length][0]; entwurf.setze(k.id, { typ: n, pos: r.pos, ort: r.ort, geraet: r.geraet }); geh(`#/m/neu/${k.id}/${n}`); } else { entwurf.setze(k.id, null); geh(`#/k/${k.id}`); }
      } catch (x) { sperre = false; meldung(x.message, true); }
    };
    pruefe();
  } };
}

async function insProjekt(r, sys) {
  const [p, kn] = await Promise.all([db.alle('projekte'), db.alle('knoten')]), l = kn.filter(k => k.art === 'kreis' && (k.system || '3') === sys && !p.find(x => x.id === k.projektId)?.fertig);
  if (!l.length) throw new Error('Es gibt noch keinen Stromkreis mit dieser Stromart. Leg ihn zuerst unter Projekte an.');
  const w = await dialog({ titel: 'Im Projekt speichern', felder: [{ k: 'kreis', name: 'Stromkreis', typ: 'select', opt: l.map(k => [k.id, `${p.find(x => x.id === k.projektId)?.name}: ${pfadText(kn, k)}`]) }] }); if (!w) return;
  await db.speichere('messungen', { ...r, projektId: l.find(k => k.id === w.kreis).projektId, kreisId: w.kreis }); entwurf.setze('schnell', null); meldung('Messung gespeichert'); geh(`#/k/${w.kreis}`);
}

// ---------- Stromkreis für neue Messung wählen ----------
export async function messWahl() {
  const [p, kn, me] = await Promise.all([db.alle('projekte'), db.alle('knoten'), db.alle('messungen')]);
  const letzte = new Map(); for (const m of me) letzte.set(m.kreisId, Math.max(letzte.get(m.kreisId) || 0, m.ts));
  const zu = new Set(p.filter(x => x.fertig).map(x => x.id)), kreise = kn.filter(k => k.art === 'kreis' && !zu.has(k.projektId)).sort((a, b) => (letzte.get(b.id) || 0) - (letzte.get(a.id) || 0) || vergl(knotenName(a), knotenName(b)));
  return { titel: 'Welcher Stromkreis?', zurueck: '#/', html: h`<button class="k1 voll" data-a="schnellKreis">${icon('plus')}Neuen Stromkreis anlegen</button>${kreise.length ? h`<ul class="zeilen">${kreise.map(k => h`<li><a href="#/m/neu/${k.id}"><b>${knotenName(k)}</b><small>${p.find(x => x.id === k.projektId)?.name} › ${pfadText(kn, kn.find(x => x.id === k.elternId))}</small></a></li>`)}</ul>` : leer(zu.size ? 'Kein Stromkreis in Arbeit.' : 'Noch kein Stromkreis vorhanden.')}${zu.size ? h`<p class="leise">Stromkreise aus fertigen Projekten findest du unter <a href="#/projekte">Projekte</a>.</p>` : ''}` };
}

export const aktionen = {
  async checkDaten() { const k = checkKreis(), w = await dialog({ titel: 'Angaben zum Stromkreis', felder: KREISFELDER(k).filter(f => !['name', 'bmk', 'verbraucher'].includes(f.k)) }); if (!w) return; checkKreis(w); neu(); },
  async kreisDaten({ id }) { const k = await db.hole('knoten', id), w = await dialog({ titel: 'Stromkreis', felder: KREISFELDER(k) }); if (!w) return; await db.speichere('knoten', { ...k, ...w }); neu(); },
  async messungLoeschen({ id }) { const m = await db.hole('messungen', id); if (!await frage('Messung löschen?', 'Die Messung wird endgültig gelöscht und fehlt dann auch im Verlauf.', 'Löschen', true)) return; await db.loesche('messungen', id); meldung('Messung gelöscht'); geh(`#/k/${m.kreisId}/messungen`); },
  async schnellKreis() {
    const [p, kn] = await Promise.all([db.alle('projekte'), db.alle('knoten')]), sch = kn.filter(k => k.art === 'schrank' && !p.find(x => x.id === k.projektId)?.fertig).sort((a, b) => b.geaendert - a.geaendert);
    const w = await dialog({ titel: 'Neuer Stromkreis', ok: 'Anlegen', felder: [{ k: 'schrank', name: 'In welchem Schaltschrank?', typ: 'select', opt: [...sch.map(s => [s.id, `${p.find(x => x.id === s.projektId)?.name}: ${knotenName(s)}`]), ['', 'Neues Projekt mit neuem Schrank']] }, { k: 'projekt', name: 'Projektname (nur bei neuem Projekt)' }, ...KREISFELDER({}).slice(0, 15)] });
    if (!w) return; let { schrank, projekt, ...daten } = w, s = sch.find(x => x.id === schrank);
    if (!s) { const pr = await db.speichere('projekte', { name: projekt || 'Neues Projekt' }); s = await db.speichere('knoten', { projektId: pr.id, elternId: '', art: 'schrank', name: 'Schaltschrank 1' }); }
    const k = await db.speichere('knoten', { ...daten, projektId: s.projektId, elternId: s.id, art: 'kreis' }); geh(`#/m/neu/${k.id}`);
  }
};
