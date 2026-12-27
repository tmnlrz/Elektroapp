// Projekte und Schaltschränke mit Klemmen, Kabeln, Stückliste, Checkliste, Notizen, Dokumenten.
import * as db from './db.js';
import { h, icon, dialog, frage, meldung, leer, csv, ladeHerunter, dateiname, groesse } from './ui.js';
import { K, neu, geh, reiter, knotenName, pfadText, vergl, ART } from './kern.js';
import { fmt, schrankklima } from './calc.js';
import { ampel, marke, KREISFELDER } from './messen.js';
import { ergebnisHtml } from './rechner.js';
import { datum } from './diagnose.js';
import { protokollListe } from './protokoll.js';
import { messenHtml, messenNach } from './messstellen.js';
import { farbeVon } from './schrankbau.js';
import { zeichnungPdf } from './schaltzeichen.js';

const f = (k, name, extra = {}) => ({ k, name, ...extra });
const Z = (k, name, einheit, extra = {}) => ({ k, name, einheit, typ: 'zahl', ...extra });
// Aufbau der Listen. "spalten" = Anzeige, "felder" = Formular
export const LISTEN = {
  klemme: { name: 'Klemmen', einzahl: 'Klemme', felder: [f('leiste', 'Klemmleiste', { pflicht: true, wert: '-X1' }), f('nr', 'Klemme Nr.', { pflicht: true }), f('potenzial', 'Potenzial / Signal'), f('innen', 'Ziel innen (z. B. -K1:2)'), f('aussen', 'Ziel außen (z. B. -W1:1)'), f('typ', 'Klemmentyp'), Z('a', 'Querschnitt', 'mm²')], titel: e => `${e.leiste}:${e.nr}`, spalten: ['leiste', 'nr', 'potenzial', 'innen', 'aussen', 'typ', 'a'] },
  kabel: { name: 'Kabel', einzahl: 'Kabel', felder: [f('nr', 'Kabel- oder Drahtnummer', { pflicht: true }), f('typ', 'Typ (z. B. YMM-J)'), Z('anz', 'Aderzahl', '', { ganz: true, min: 1, max: 200 }), Z('a', 'Querschnitt', 'mm²'), Z('laenge', 'Länge', 'm'), f('von', 'Von'), f('nach', 'Nach')], titel: e => e.nr, spalten: ['nr', 'typ', 'anz', 'a', 'laenge', 'von', 'nach'] },
  bauteil: { name: 'Stückliste', einzahl: 'Bauteil', felder: [f('bmk', 'Kennzeichen (z. B. -K1)'), f('name', 'Bezeichnung', { pflicht: true }), f('hersteller', 'Hersteller'), f('artikel', 'Artikelnummer'), Z('menge', 'Menge', 'Stk', { wert: 1 }), Z('pv', 'Verlustleistung je Stück', 'W')], titel: e => [e.bmk, e.name].filter(Boolean).join(' '), spalten: ['bmk', 'name', 'hersteller', 'artikel', 'menge', 'pv'] },
  check: { name: 'Checkliste', einzahl: 'Punkt', felder: [f('text', 'Was ist zu tun?', { pflicht: true }), f('gruppe', 'Gruppe')], titel: e => e.text, spalten: ['gruppe', 'text', 'ok'] }
};
const VORLAGEN = {
  bau: ['Schaltschrankbau', { Mechanik: ['Montageplatte, Tragschienen und Kanäle laut Aufbauplan', 'Geräte montiert und mit Kennzeichen beschriftet', 'Bohrungen entgratet, Späne entfernt', 'Kabeleinführungen dicht, Schutzart des Schranks passt'], Verdrahtung: ['Querschnitte und Aderfarben laut Plan', 'Aderendhülsen gepresst, keine abstehenden Litzen', 'Drahtnummern angebracht', 'Klemmen mit vorgegebenem Drehmoment angezogen', 'Brücken laut Plan gesetzt', 'Trennung von Klein- und Niederspannung eingehalten'], Schutz: ['Tür, Montageplatte und Seitenteile mit Schutzleiter verbunden', 'Abdeckungen und Berührungsschutz montiert', 'Schutzgeräte laut Plan eingestellt'], Unterlagen: ['Schaltplan mit Änderungen aktualisiert', 'Klemmenplan und Stückliste vollständig', 'Typenschild und Warnhinweise angebracht'] }],
  pruef: ['Vor dem ersten Einschalten', { Spannungsfrei: ['Sichtprüfung abgeschlossen', 'Durchgang der Schutzleiter gemessen', 'Isolationswiderstand gemessen (SPD und Elektronik vorher abgeklemmt)', 'Verdrahtung gegen Schaltplan geprüft'], 'Unter Spannung': ['Einspeisung gemessen: L gegen L, N und PE', 'Rechtsdrehfeld geprüft', '24-V-Versorgung ohne Last, dann mit Last gemessen', 'RCD geprüft', 'Schleifenimpedanz gemessen', 'Not-Halt und Verriegelungen geprüft', 'Drehrichtung der Antriebe geprüft'] }]
};
const SPALTE = { leiste: 'Leiste', nr: 'Nr.', potenzial: 'Potenzial', innen: 'Ziel innen', aussen: 'Ziel außen', typ: 'Typ', a: 'mm²', anz: 'Adern', laenge: 'Länge m', von: 'Von', nach: 'Nach', bmk: 'Kennz.', name: 'Bezeichnung', hersteller: 'Hersteller', artikel: 'Artikelnr.', menge: 'Menge', pv: 'Pv W', gruppe: 'Gruppe', text: 'Punkt', ok: 'Erledigt' };
const zelle = w => typeof w === 'number' ? fmt(w) : w === true ? 'ja' : w || '';
const sortiere = (art, l) => [...l].sort((a, b) => art === 'check' ? (a.pos || 0) - (b.pos || 0) : art === 'klemme' ? vergl(a.leiste, b.leiste) || vergl(a.nr, b.nr) : vergl(LISTEN[art].titel(a), LISTEN[art].titel(b)));

export function listeHtml(art, eintraege, knoten, pid, kid) {
  const D = LISTEN[art], l = sortiere(art, eintraege.filter(e => e.art === art)), at = h`data-art="${art}" data-pid="${pid}" data-kid="${kid || ''}"`;
  const knoepfe = h`<div class="knopfreihe links">${art === 'check' ? h`<button class="k1" data-a="vorlage" ${at}>${icon('plus')}Vorlage laden</button>` : art === 'klemme' ? h`<button class="k1" data-a="klemmenErzeugen" ${at}>${icon('plus')}Klemmen erzeugen</button>` : art === 'kabel' ? h`<button class="k1" data-a="kabelErzeugen" ${at}>${icon('plus')}Kabel erzeugen</button><button class="k2" data-a="draehteErzeugen" ${at}>${icon('plus')}Drahtnummern erzeugen</button>` : ''}<button class="${art === 'bauteil' ? 'k1' : 'k2'}" data-a="eintrag" ${at}>${icon('plus')}${D.einzahl} einzeln</button>${l.length && art !== 'check' ? h`<button class="k2" data-a="csv" ${at}>${icon('laden')}Für Excel</button>` : ''}${l.length && art === 'bauteil' ? h`<button class="k2" data-a="stueckPdf" ${at}>${icon('datei')}Als PDF</button>` : ''}</div>${l.length && art === 'bauteil' ? h`<p class="leise">Mit dem Stift trägst du Hersteller, Artikelnummer und Menge ein. Menge 0 lässt das Bauteil im PDF weg. Klemmen und Kabel kommen im PDF von selbst dazu.</p>` : ''}`;
  if (!l.length) return h`${knoepfe}${leer(`Noch nichts in „${D.name}“.`)}`;
  if (art === 'check') { const g = Map.groupBy ? Map.groupBy(l, e => e.gruppe || '') : l.reduce((m, e) => m.set(e.gruppe || '', [...(m.get(e.gruppe || '') || []), e]), new Map()), fertig = l.filter(e => e.ok).length;
    return h`${knoepfe}<p class="fortschritt"><progress max="${l.length}" value="${fertig}"></progress> ${fertig} von ${l.length} erledigt</p>${[...g].map(([name, p]) => h`<section class="karte checks">${name ? h`<h3>${name}</h3>` : ''}${p.map(e => h`<div><label class="check"><input type="checkbox" data-a="haken" data-id="${e.id}" ${e.ok ? 'checked' : ''}><span>${e.text}</span></label><button class="nurIcon" data-a="eintrag" data-id="${e.id}" aria-label="„${e.text}“ ändern">${icon('stift')}</button></div>`)}</section>`)}<p class="leise">Vorlagen sind Arbeitshilfen der App, kein Prüfplan nach Norm.</p>`; }
  const pv = art === 'bauteil' ? l.reduce((s, e) => s + (e.pv || 0) * (e.menge || 1), 0) : 0, sp = D.spalten;
  return h`${knoepfe}<table class="liste"><thead><tr>${sp.map(s => h`<th>${SPALTE[s]}</th>`)}${kid ? '' : h`<th>Schrank</th>`}<th><span class="nurLeser">Ändern</span></th></tr></thead><tbody>${l.map(e => h`<tr>${sp.map(s => h`<td data-l="${SPALTE[s]}">${zelle(e[s])}</td>`)}${kid ? '' : h`<td data-l="Schrank">${knotenName(knoten.find(k => k.id === e.knotenId))}</td>`}<td class="akt">${art === 'kabel' && e.adern?.length ? h`<button class="k3" data-a="adern" data-id="${e.id}">Adern</button>` : ''}<button class="nurIcon" data-a="eintrag" data-id="${e.id}" aria-label="${D.titel(e)} ändern">${icon('stift')}</button></td></tr>`)}</tbody></table>
    <p class="leise">${l.length} Einträge${art === 'bauteil' ? `, ${fmt(l.reduce((s, e) => s + (e.menge || 0), 0))} Stück${pv ? `, Verlustleistung ${fmt(pv)} W` : ''}` : ''}</p>`;
}

const knotenZeile = (k, tiefe, amp) => h`<li class="t${tiefe}"><a href="${k.art === 'kreis' ? `#/k/${k.id}` : k.art === 'schrank' ? `#/s/${k.id}` : `#/a/${k.id}`}">${icon(k.art)}<span><b>${knotenName(k)}</b><small>${k.art === 'kreis' ? [k.schutz && k.schutz !== 'A' ? `${k.schutz === 'G' ? 'gG ' : k.schutz}${k.in ? fmt(k.in) : ''}` : '', k.verbraucher].filter(Boolean).join(' · ') || ART.kreis : [ART[k.art], k.ort].filter(Boolean).join(' · ')}</small></span>${amp ? marke(amp) : ''}</a></li>`;
function baum(knoten, mess, eltern = '', tiefe = 0) {
  return knoten.filter(k => (k.elternId || '') === eltern).sort((a, b) => ['maschine', 'schrank', 'kreis'].indexOf(a.art) - ['maschine', 'schrank', 'kreis'].indexOf(b.art) || vergl(knotenName(a), knotenName(b))).map(k => h`${knotenZeile(k, tiefe, k.art === 'kreis' ? ampel(k, mess.filter(m => m.kreisId === k.id)) : null)}${baum(knoten, mess, k.id, tiefe + 1)}`);
}
const lade = pid => Promise.all(['knoten', 'eintraege', 'messungen', 'notizen', 'dateien'].map(s => db.wo(s, 'projektId', pid)));
const zaehle = (e, art) => e.filter(x => x.art === art).length;

// Projekte, die zu einem Ordner im Schaltschrankbau gehören, stehen nur dort und nicht zusätzlich in den Projektlisten
export const ordnerIds = async () => { const l = await db.einstellung('planordner'); return new Set((Array.isArray(l) ? l : []).map(o => o?.id).filter(Boolean)); };
export async function projektListe() {
  const [alleP, kn, zu] = await Promise.all([db.alle('projekte'), db.alle('knoten'), ordnerIds()]), p = alleP.filter(x => !zu.has(x.ordner)); p.sort((a, b) => b.geaendert - a.geaendert); const offen = p.filter(x => !x.fertig), fertig = p.filter(x => x.fertig).sort((a, b) => b.fertig - a.fertig);
  return { titel: 'Projekte', zurueck: '#/schrankbau', html: h`<button class="k1 voll" data-a="projekt">${icon('plus')}Neues Projekt</button><a class="suchknopf" href="#/suche">${icon('suche')}Alles durchsuchen …</a>${p.length ? h`<h2>In Arbeit</h2>${offen.length ? h`<div class="kacheln breit">${offen.map(x => projektKachel(x, kn))}</div>` : h`<p class="leise">Gerade ist nichts in Arbeit.</p>`}<h2>Fertig</h2>${fertig.length ? h`<div class="kacheln breit">${fertig.map(x => projektKachel(x, kn))}</div>` : h`<p class="leise">Hier landen Projekte, die du als fertig ablegst.</p>`}` : leer('Noch kein Projekt.', h`<button class="k2" data-a="beispiel">Beispielprojekt ansehen</button>`)}` };
}
export const projektKachel = (p, kn) => { const n = a => kn.filter(k => k.projektId === p.id && k.art === a).length, s = n('schrank'), k = n('kreis'); return h`<a class="kachel projekt" href="#/p/${p.id}"><b>${p.name}</b>${p.fertig ? h`<span class="marke ok">${icon('ok')}fertig seit ${datum(p.fertig)}</span>` : ''}<small>${[p.kunde, p.ort].filter(Boolean).join(', ')}</small><small>${s} ${s === 1 ? 'Schrank' : 'Schränke'} · ${k} ${k === 1 ? 'Stromkreis' : 'Stromkreise'} · ${datum(p.geaendert)}</small></a>`; };

export async function projektSeite(id, tab = 'aufbau') {
  const p = await db.hole('projekte', id); if (!p) return null;
  const [kn, ei, me, no, da] = await lade(id); let inhalt, nach;
  if (LISTEN[tab]) inhalt = listeHtml(tab, ei, kn, id);
  else if (tab === 'notizen') inhalt = notizenHtml(no, kn, id);
  else if (tab === 'dateien') { inhalt = dateienHtml(da, id); nach = el => dateiHandler(el, id, da); }
  else inhalt = h`<div class="knopfreihe links"><button class="k1" data-a="knoten" data-art="schrank" data-pid="${id}">${icon('plus')}Schaltschrank</button><button class="k2" data-a="knoten" data-art="maschine" data-pid="${id}">${icon('plus')}Maschine</button></div>${kn.length ? h`<ul class="baum">${baum(kn, me)}</ul>` : leer('Leg zuerst einen Schaltschrank an. Eine Maschine darüber ist freiwillig.')}
    <div class="knopfreihe links"><button class="k2" data-a="ablegen" data-id="${id}">${icon(p.fertig ? 'stift' : 'ok')}${p.fertig ? 'Wieder in Arbeit' : 'Als fertig ablegen'}</button><button class="k3" data-a="projekt" data-id="${id}">${icon('stift')}Projekt ändern</button><button class="kWeg" data-a="projektLoeschen" data-id="${id}">${icon('weg')}Projekt löschen</button></div>`;
  return { titel: p.name, unter: [p.kunde, p.ort].filter(Boolean).join(', '), zurueck: '#/projekte', nach, html: h`${p.fertig ? h`<p class="hinweis">${icon('ok')} Fertig abgelegt am ${datum(p.fertig)}. Alles bleibt gespeichert und änderbar.</p>` : ''}${p.notiz ? h`<p class="leise">${p.notiz}</p>` : ''}${reiter(`#/p/${id}`, [['aufbau', 'Aufbau'], ...Object.entries(LISTEN).map(([a, x]) => [a, x.name, zaehle(ei, a)]), ['notizen', 'Notizen', no.length], ['dateien', 'Dokumente', da.length]], tab)}${inhalt}` };
}

// Maschine und Schaltschrank
export async function knotenSeite(id, tab = 'kreise', modus) {
  const k = await db.hole('knoten', id); if (!k || k.art === 'kreis') return null;
  const [kn, ei, me, , da] = await lade(k.projektId), p = await db.hole('projekte', k.projektId), eltern = kn.find(x => x.id === k.elternId);
  const ids = db.nachfahren(kn, id), mein = ei.filter(e => ids.has(e.knotenId)); let inhalt;
  const aendern = h`<div class="knopfreihe links"><button class="k3" data-a="knoten" data-id="${id}">${icon('stift')}${ART[k.art]} ändern</button><button class="kWeg" data-a="knotenLoeschen" data-id="${id}">${icon('weg')}Löschen</button></div>`;
  if (k.art === 'maschine') return { titel: knotenName(k), unter: p?.name, zurueck: `#/p/${k.projektId}`, html: h`<button class="k1 voll" data-a="knoten" data-art="schrank" data-pid="${k.projektId}" data-eltern="${id}">${icon('plus')}Schaltschrank</button><ul class="baum">${baum(kn, me, id)}</ul>${aendern}` };
  const ord = (await db.einstellung('planordner') || []).find(o => o.schrankId === id);
  if (LISTEN[tab]) inhalt = listeHtml(tab, mein, kn, k.projektId, id);
  else if (tab === 'messen') inhalt = messenHtml(k, mein, da.filter(d => d.plan).sort((a, b) => b.erstellt - a.erstellt), modus);
  else if (tab === 'protokoll') inhalt = protokollListe(mein, k);
  else if (tab === 'waerme') inhalt = waermeHtml(k, mein);
  else { const kr = kn.filter(x => x.elternId === id && x.art === 'kreis'); inhalt = h`<div class="knopfreihe links"><button class="k1" data-a="knoten" data-art="kreis" data-pid="${k.projektId}" data-eltern="${id}">${icon('plus')}Stromkreis</button></div>${kr.length ? h`<ul class="baum">${baum(kn, me, id)}</ul>` : leer('Noch kein Stromkreis in diesem Schrank.')}${aendern}`; }
  return { titel: ord ? `${ord.name}: Schaltschrank` : knotenName(k), farbe: ord && farbeVon(ord), unter: ord ? `Schaltschrankbau › ${ord.name}` : [p?.name, eltern && knotenName(eltern)].filter(Boolean).join(' › '), zurueck: ord ? `#/schrankbau/${ord.id}` : eltern ? `#/a/${eltern.id}` : `#/p/${k.projektId}`, nach: tab === 'messen' ? el => messenNach(el, id) : null,
    html: h`${reiter(`#/s/${id}`, [['kreise', 'Stromkreise'], ['messen', 'Messen'], ['protokoll', 'Prüfprotokoll', zaehle(mein, 'protokoll')], ...Object.entries(LISTEN).map(([a, x]) => [a, x.name, zaehle(mein, a)]), ['waerme', 'Wärme']], tab)}${inhalt}` };
}
function waermeHtml(k, ei) {
  const pv = ei.filter(e => e.art === 'bauteil').reduce((s, e) => s + (e.pv || 0) * (e.menge || 1), 0), ohne = ei.filter(e => e.art === 'bauteil' && !e.pv).length;
  const knopf = h`<button class="k2" data-a="knoten" data-id="${k.id}">${icon('stift')}Schrankmaße eintragen</button>`;
  if (!pv) return leer('Trag in der Stückliste die Verlustleistung der Geräte ein (steht im Datenblatt), dann wird hier die Erwärmung gerechnet.', h`<a class="k2" href="#/s/${k.id}/bauteil">Zur Stückliste</a>`);
  if (!(k.hoehe && k.breite && k.tiefe)) return leer(`Verlustleistung laut Stückliste: ${fmt(pv)} W. Es fehlen noch die Schrankmaße.`, knopf);
  return h`${ohne ? h`<p class="hinweis">${ohne} ${ohne === 1 ? 'Bauteil hat' : 'Bauteile haben'} noch keine Verlustleistung und fehlen in der Rechnung.</p>` : ''}${ergebnisHtml(schrankklima({ H: k.hoehe, B: k.breite, T: k.tiefe, aufstellung: k.aufstellung || 'frei', Pv: pv, tu: k.tu ?? 25, ti: K.L.tInnen, k: K.L.kSchrank }))}${knopf}`;
}

// ---------- Notizen und Dokumente ----------
const notizenHtml = (no, kn, pid) => h`<button class="k1 voll" data-a="notiz" data-pid="${pid}">${icon('plus')}Neue Notiz</button>${no.length ? h`<div class="notizen">${[...no].sort((a, b) => b.geaendert - a.geaendert).map(n => h`<article class="karte"><h3>${n.titel || 'Notiz'}</h3><p class="text">${n.text}</p><p class="leise">${datum(n.geaendert)}${n.knotenId ? ` · ${pfadText(kn, kn.find(k => k.id === n.knotenId))}` : ''}</p><div class="knopfreihe"><button class="k3" data-a="notiz" data-id="${n.id}" data-pid="${pid}">${icon('stift')}Ändern</button><button class="kWeg" data-a="notizLoeschen" data-id="${n.id}">${icon('weg')}Löschen</button></div></article>`)}</div>` : leer('Noch keine Notizen.')}`;
const BILD = /^image\/(png|jpe?g|webp|gif)$/;
const dateienHtml = (da, pid) => h`<label class="k1 voll datei">${icon('plus')}Foto, PDF oder Datei hinzufügen<input type="file" id="datei" multiple></label>${da.length ? h`<ul class="zeilen dateien">${[...da].sort((a, b) => b.erstellt - a.erstellt).map(d => h`<li><button class="vorschau" data-a="dateiAuf" data-id="${d.id}">${BILD.test(d.mime) ? h`<img alt="" data-bild="${d.id}">` : icon('datei')}<span><b>${d.name}</b><small>${d.plan ? 'Schaltplan · ' : ''}${groesse(d.groesse)} · ${datum(d.erstellt)}</small></span></button><button class="nurIcon" data-a="dateiLaden" data-id="${d.id}" aria-label="${d.name} herunterladen">${icon('laden')}</button><button class="nurIcon" data-a="planAendern" data-id="${d.id}" aria-label="${d.name} ändern oder löschen">${icon('stift')}</button></li>`)}</ul>` : leer('Noch keine Dokumente. Am Handy kannst du hier direkt ein Foto machen.')}`;
export async function dateienSpeichern(l, felder, eins = 'Dokument', viele = 'Dokumente', danach) {
  try { const zuGross = l.filter(x => x.size > 50 * 1048576), gut = l.filter(x => x.size <= 50 * 1048576);
    let neuD = []; if (gut.length) neuD = await db.speichere('dateien', gut.map(x => ({ knotenId: '', ...felder, name: x.name, mime: x.type, groesse: x.size, blob: x.slice(0, x.size, x.type) })));
    if (zuGross.length) meldung(`Zu groß (über 50 MB): ${zuGross.map(x => x.name).join(', ')}`, true); else meldung(gut.length === 1 ? `${eins} gespeichert` : `${gut.length} ${viele} gespeichert`); if (!danach?.(neuD)) neu();
  } catch (x) { meldung(x.name === 'QuotaExceededError' ? 'Der Speicher des Browsers ist voll. Es wurde nichts gespeichert.' : 'Speichern fehlgeschlagen: ' + x.message, true); }
}
let urls = [];
function dateiHandler(el, pid, da) {
  urls.forEach(URL.revokeObjectURL); urls = [];
  for (const i of el.querySelectorAll('[data-bild]')) { const u = URL.createObjectURL(da.find(d => d.id === i.dataset.bild).blob); urls.push(u); i.src = u; }
  el.querySelector('#datei').onchange = e => { const l = [...e.target.files]; if (l.length) dateienSpeichern(l, { projektId: pid }); };
}

// ---------- Aktionen ----------
const SCHRANKFELDER = k => [f('name', 'Bezeichnung', { pflicht: true, wert: k.name }), f('bmk', 'Kennzeichen (z. B. +S1)', { wert: k.bmk }), f('ort', 'Standort', { wert: k.ort }), Z('hoehe', 'Höhe', 'mm', { wert: k.hoehe }), Z('breite', 'Breite', 'mm', { wert: k.breite }), Z('tiefe', 'Tiefe', 'mm', { wert: k.tiefe }), f('aufstellung', 'Aufstellung', { typ: 'select', wert: k.aufstellung || 'frei', opt: [['frei', 'frei stehend'], ['wand', 'an der Wand']] }), Z('tu', 'Umgebungstemperatur', '°C', { wert: k.tu ?? 25, neg: true })];
const doppelte = async (pid, art, neueTitel, kid) => { const v = new Set((await db.wo('eintraege', 'projektId', pid)).filter(e => e.art === art && (e.knotenId || '') === (kid || '')).map(LISTEN[art].titel)); return neueTitel.filter(t => v.has(t)); };
async function anlegen(art, liste, pid, kid) {
  const d = await doppelte(pid, art, liste.map(LISTEN[art].titel), kid);
  if (d.length === liste.length) { meldung('Diese Nummern gibt es alle schon.', true); return; }
  await db.speichere('eintraege', liste.filter(e => !d.includes(LISTEN[art].titel(e))).map(e => ({ ...e, art, projektId: pid, knotenId: kid || '' })));
  meldung(d.length ? `${liste.length - d.length} erzeugt, ${d.length} gab es schon` : `${liste.length} erzeugt`); neu();
}
const reihe = (n, von) => Array.from({ length: n }, (_, i) => von + i);

export const aktionen = {
  async projekt({ id }) { const p = id ? await db.hole('projekte', id) : {}; const w = await dialog({ titel: id ? 'Projekt ändern' : 'Neues Projekt', felder: [f('name', 'Projektname', { pflicht: true, wert: p.name }), f('kunde', 'Kunde', { wert: p.kunde }), f('ort', 'Ort', { wert: p.ort }), f('notiz', 'Beschreibung', { typ: 'text+', wert: p.notiz, breit: true })] }); if (!w) return; const n = await db.speichere('projekte', { ...p, ...w }); id ? neu() : geh(`#/p/${n.id}`); },
  async ablegen({ id }) {
    const p = await db.hole('projekte', id);
    if (!p.fertig) {
      const [kn, ei, me] = await lade(id), auf = kn.filter(k => k.art === 'kreis' && ampel(k, me.filter(m => m.kreisId === k.id)).stufe >= 2), rest = ei.filter(e => e.art === 'check' && !e.ok).length;
      const t = [auf.length && `Auffällige Messwerte bei: ${auf.map(knotenName).join(', ')}.`, rest && `Offene Punkte in der Checkliste: ${rest}.`].filter(Boolean).join(' ');
      if (t && !await frage('Trotzdem als fertig ablegen?', `${t} Abgelegte Projekte erscheinen nicht mehr auf der Startseite.`, 'Trotzdem ablegen')) return;
    }
    await db.speichere('projekte', { ...p, fertig: p.fertig ? 0 : Date.now() }); meldung(p.fertig ? 'Projekt ist wieder in Arbeit' : 'Als fertig abgelegt'); p.fertig ? neu() : geh('#/projekte');
  },
  async projektLoeschen({ id }) { const p = await db.hole('projekte', id), [kn, , me, , da] = await lade(id); if (!await frage(`„${p.name}“ löschen?`, `Damit gehen auch ${kn.length} Anlagenteile, ${me.length} Messungen und ${da.length} Dokumente endgültig verloren.`, 'Endgültig löschen', true)) return; await db.loescheProjekt(id); meldung('Projekt gelöscht'); geh('#/projekte'); },
  async knoten({ id, art, pid, eltern }) {
    const k = id ? await db.hole('knoten', id) : { art, projektId: pid, elternId: eltern || '' }, felder = k.art === 'schrank' ? SCHRANKFELDER(k) : k.art === 'kreis' ? KREISFELDER(k) : [f('name', 'Bezeichnung', { pflicht: true, wert: k.name }), f('bmk', 'Kennzeichen (z. B. =A1)', { wert: k.bmk }), f('ort', 'Standort', { wert: k.ort })];
    if (k.art === 'schrank') { const m = (await db.wo('knoten', 'projektId', k.projektId)).filter(x => x.art === 'maschine'); if (m.length) felder.push(f('elternId', 'Gehört zu Maschine', { typ: 'select', wert: k.elternId, opt: [['', 'keiner'], ...m.map(x => [x.id, knotenName(x)])] })); }
    const w = await dialog({ titel: id ? `${ART[k.art]} ändern` : `Neu: ${ART[k.art]}`, felder }); if (!w) return;
    const n = await db.speichere('knoten', { ...k, ...w }); if (id) neu(); else geh(n.art === 'kreis' ? `#/k/${n.id}` : n.art === 'schrank' ? `#/s/${n.id}` : `#/a/${n.id}`);
  },
  async knotenLoeschen({ id }) { const k = await db.hole('knoten', id), [kn, ei, me] = await lade(k.projektId), ids = db.nachfahren(kn, id); if (!await frage(`„${knotenName(k)}“ löschen?`, `Damit werden auch ${ids.size - 1} untergeordnete Teile, ${ei.filter(e => ids.has(e.knotenId)).length} Listeneinträge und ${me.filter(m => ids.has(m.kreisId)).length} Messungen endgültig gelöscht.`, 'Endgültig löschen', true)) return; await db.loescheKnoten(k); meldung('Gelöscht'); const e = kn.find(x => x.id === k.elternId); geh(e ? (e.art === 'schrank' ? `#/s/${e.id}` : `#/a/${e.id}`) : `#/p/${k.projektId}`); },
  async eintrag({ id, art, pid, kid }) {
    const e = id ? await db.hole('eintraege', id) : { art, projektId: pid, knotenId: kid || '' }, D = LISTEN[e.art], sch = (await db.wo('knoten', 'projektId', e.projektId)).filter(k => k.art === 'schrank');
    const felder = [...D.felder.map(x => ({ ...x, wert: id ? e[x.k] : x.wert })), ...(sch.length ? [f('knotenId', 'Schaltschrank', { typ: 'select', wert: e.knotenId, opt: [['', 'keiner'], ...sch.map(k => [k.id, knotenName(k)])] })] : []), ...(id ? [f('_weg', `${D.einzahl} löschen`, { typ: 'check' })] : [])];
    const w = await dialog({ titel: id ? `${D.einzahl} ändern` : `Neu: ${D.einzahl}`, felder }); if (!w) return; const { _weg, ...daten } = w;
    if (_weg) { if (!await frage(`${D.einzahl} löschen?`, `„${D.titel(e)}“ wird endgültig gelöscht.`, 'Löschen', true)) return; await db.loesche('eintraege', id); } else { const n = { ...e, ...daten }; if (e.art === 'check' && !id) n.pos = Date.now(); if (e.art === 'kabel') n.adern = passeAdern(n.adern, n.anz); await db.speichere('eintraege', n); } neu();
  },
  async klemmenErzeugen({ pid, kid }) { const w = await dialog({ titel: 'Klemmen erzeugen', ok: 'Erzeugen', felder: [f('leiste', 'Klemmleiste', { pflicht: true, wert: '-X1' }), Z('von', 'Von Nummer', '', { pflicht: true, wert: 1, ganz: true, max: 9999 }), Z('bis', 'Bis Nummer', '', { pflicht: true, wert: 10, ganz: true, max: 9999 }), f('typ', 'Klemmentyp'), Z('a', 'Querschnitt', 'mm²', { wert: 2.5 }), f('pe', 'Letzte Klemme als PE-Klemme', { typ: 'check' })], pruefe: w => { if (w.bis < w.von) throw new Error('„Bis“ muss größer als „Von“ sein.'); if (w.bis - w.von >= 500) throw new Error('Höchstens 500 Klemmen auf einmal.'); } }); if (!w) return;
    const n = reihe(w.bis - w.von + 1, w.von).map(nr => ({ leiste: w.leiste, nr: String(nr), typ: w.typ, a: w.a, potenzial: '', innen: '', aussen: '' })); if (w.pe) n[n.length - 1].potenzial = 'PE'; await anlegen('klemme', n, pid, kid); },
  async kabelErzeugen({ pid, kid }) { const w = await dialog({ titel: 'Kabel erzeugen', ok: 'Erzeugen', felder: [f('vor', 'Kennzeichen', { pflicht: true, wert: '-W' }), Z('von', 'Erste Nummer', '', { pflicht: true, wert: 1, ganz: true }), Z('n', 'Anzahl Kabel', '', { pflicht: true, wert: 1, ganz: true, min: 1, max: 200 }), f('typ', 'Kabeltyp', { wert: 'YMM-J' }), Z('anz', 'Aderzahl', '', { pflicht: true, wert: 5, ganz: true, min: 1, max: 200 }), Z('a', 'Querschnitt', 'mm²', { wert: 2.5 }), f('pe', 'Eine Ader ist PE (grün-gelb)', { typ: 'check', wert: true })] }); if (!w) return;
    await anlegen('kabel', reihe(w.n, w.von).map(i => ({ nr: w.vor + i, typ: w.typ, anz: w.anz, a: w.a, von: '', nach: '', adern: reihe(w.anz, 1).map(x => ({ nr: w.pe && x === w.anz ? 'PE' : String(x), von: '', nach: '' })) })), pid, kid); },
  async draehteErzeugen({ pid, kid }) { const w = await dialog({ titel: 'Drahtnummern erzeugen', ok: 'Erzeugen', felder: [f('vor', 'Text davor (freiwillig)'), Z('von', 'Erste Nummer', '', { pflicht: true, wert: 1, ganz: true }), Z('n', 'Anzahl', '', { pflicht: true, wert: 10, ganz: true, min: 1, max: 500 }), Z('stellen', 'Mindestens so viele Stellen', '', { wert: 1, ganz: true, max: 8 }), Z('a', 'Querschnitt', 'mm²', { wert: 1 }), f('typ', 'Drahttyp', { wert: 'H07V-K' })] }); if (!w) return;
    await anlegen('kabel', reihe(w.n, w.von).map(i => ({ nr: (w.vor || '') + String(i).padStart(w.stellen || 1, '0'), typ: w.typ, anz: 1, a: w.a, von: '', nach: '' })), pid, kid); },
  async adern({ id }) { const e = await db.hole('eintraege', id); const w = await dialog({ titel: `Adern von ${e.nr}`, felder: e.adern.flatMap((a, i) => [f('n' + i, `Ader ${i + 1}: Nummer`, { wert: a.nr }), f('v' + i, 'von', { wert: a.von }), f('z' + i, 'nach', { wert: a.nach })]) }); if (!w) return; e.adern = e.adern.map((a, i) => ({ nr: w['n' + i], von: w['v' + i], nach: w['z' + i] })); await db.speichere('eintraege', e); neu(); },
  async vorlage({ pid, kid }) { const w = await dialog({ titel: 'Checkliste laden', ok: 'Laden', felder: [f('v', 'Vorlage', { typ: 'select', opt: Object.entries(VORLAGEN).map(([a, b]) => [a, b[0]]) })] }); if (!w) return; let i = Date.now(); await anlegen('check', Object.entries(VORLAGEN[w.v][1]).flatMap(([gruppe, l]) => l.map(text => ({ gruppe: `${VORLAGEN[w.v][0]}: ${gruppe}`, text, ok: false, pos: i++ }))), pid, kid); },
  async haken({ id }, el) { const e = await db.hole('eintraege', id); await db.speichere('eintraege', { ...e, ok: el.checked }); neu(); },
  async csv({ art, pid, kid }) { const [kn, ei] = await lade(pid), p = await db.hole('projekte', pid), D = LISTEN[art], ids = kid && db.nachfahren(kn, kid), l = sortiere(art, ei.filter(e => e.art === art && (!ids || ids.has(e.knotenId))));
    const zeilen = l.flatMap(e => { const z = [...D.spalten.map(s => typeof e[s] === 'number' ? String(e[s]).replace('.', ',') : zelle(e[s])), knotenName(kn.find(k => k.id === e.knotenId))]; return art === 'kabel' ? [[...z, ''], ...(e.adern || []).filter(a => a.von || a.nach).map(a => [e.nr, '', '', '', '', a.von, a.nach, '', a.nr])] : [z]; });
    ladeHerunter(csv([...D.spalten.map(s => SPALTE[s]), 'Schrank', ...(art === 'kabel' ? ['Ader'] : [])], zeilen), dateiname(`${p.name}_${D.name}.csv`)); },
  async notiz({ id, pid }) { const n = id ? await db.hole('notizen', id) : { projektId: pid }, kn = await db.wo('knoten', 'projektId', pid); const w = await dialog({ titel: id ? 'Notiz ändern' : 'Neue Notiz', felder: [f('titel', 'Titel', { wert: n.titel }), f('text', 'Text', { typ: 'text+', pflicht: true, wert: n.text, breit: true }), ...(kn.length ? [f('knotenId', 'Gehört zu', { typ: 'select', wert: n.knotenId, opt: [['', 'ganzes Projekt'], ...kn.map(k => [k.id, pfadText(kn, k)])] })] : [])] }); if (!w) return; await db.speichere('notizen', { ...n, ...w }); neu(); },
  async notizLoeschen({ id }) { if (!await frage('Notiz löschen?', 'Die Notiz wird endgültig gelöscht.', 'Löschen', true)) return; await db.loesche('notizen', id); neu(); },
  async dateiAuf({ id }) { const d = await db.hole('dateien', id); if (d.zeichnung) return geh(`#/zeichnen/${id}`); if (!BILD.test(d.mime) && d.mime !== 'application/pdf') return ladeHerunter(d.blob, d.name); const u = URL.createObjectURL(d.blob);
    if (d.mime === 'application/pdf') { if (!window.open(u, '_blank')) ladeHerunter(d.blob, d.name); setTimeout(() => URL.revokeObjectURL(u), 600000); return; }
    await dialog({ titel: d.name, inhalt: h`<img class="bild" alt="${d.name}" src="${u}">`, ok: 'Schließen', abbrechen: 'Zurück' }); URL.revokeObjectURL(u); },
  async dateiLaden({ id }) { const d = await db.hole('dateien', id); if (d.zeichnung) return ladeHerunter(zeichnungPdf(d.zeichnung, d.name), dateiname(d.name) + '.pdf'); ladeHerunter(d.blob, d.name); },
  async dateiWeg({ id }) { const d = await db.hole('dateien', id); if (!await frage('Dokument löschen?', `„${d.name}“ wird endgültig aus der App gelöscht.`, 'Löschen', true)) return; await db.loesche('dateien', id); neu(); }
};
function passeAdern(adern, n) { if (!(n > 1)) return n === 1 ? undefined : adern; const a = [...(adern || [])]; while (a.length < n) a.push({ nr: String(a.length + 1), von: '', nach: '' }); return a.slice(0, n); }
