// Prüfprotokoll Schaltschrank: ausfüllen, unterschreiben, als PDF ausgeben.
// Gespeichert als Eintrag mit art 'protokoll' beim Schaltschrank.
import * as db from './db.js';
import { h, icon, dialog, frage, meldung, ladeHerunter, dateiname, leer } from './ui.js';
import { geh, neu, knotenName, VERSION } from './kern.js';
import { datum } from './diagnose.js';
import { Pdf, umbrechen } from './pdf.js';

// Prüfliste als Vorgabe. Eine eigene Liste liegt nur auf dem Gerät (Einstellung 'pruefliste').
// Jedes Protokoll speichert seine Liste mit, darum bleiben alte Protokolle gleich, wenn sich die Liste ändert.
export const VORGABE = [
  ['Sichtprüfung', ['Schrank und Gehäuse: Lackierung und Abdeckungen in Ordnung', 'Beschriftung vollständig: Geräte und Klemmen (BMK), Taster, Warnschilder', 'CAN-Abschlusswiderstände vorhanden (2 Stück, CAN_H gegen CAN_L: 60 Ohm)', 'Gerätebestückung stimmt mit Stückliste und Schaltplan überein', 'Belegung der Schützkontakte plausibel', 'Klemmenbrücken gesetzt', 'Alle nötigen Anschlussklemmen vorhanden, auch für Schirme', 'Schirme fachgerecht und großflächig aufgelegt', 'Schirmschienen, Schirmklammern und Zubehör montiert', 'Nennströme nach Schaltplan eingestellt', 'Sicherheitsrelais nach Schaltplan eingestellt und mit Siegellack gesichert', 'CAN-Adressen und Baudrate der Regler nach Schaltplan eingestellt', 'CAN-Adresse des Bedienterminals nach Schaltplan eingestellt', 'Adressen von Busknoten und EtherCAT-Modulen nach Schaltplan eingestellt (falls vorhanden)', 'Bremsmodul nach Schaltplan eingestellt', 'Änderungen und Reglerdaten im Schaltplan eingetragen', 'Schutzleiter an Geräten und Gehäusen richtig: Farbe, Verlegung, Anschlüsse (EN 60204-1, Abschn. 8)', 'Erdungspunkte mit Aufklebern gekennzeichnet', 'Anschlusspunkte der Massebänder mit Aufklebern gekennzeichnet', 'Berührungsschutz und Warnzeichen (Blitz) montiert', 'Teile gekennzeichnet, die trotz ausgeschaltetem Hauptschalter unter Spannung stehen', 'Schild an der Schranksteckdose angebracht (nur schutzisolierte Geräte)', 'Hauptschalter mit Schild gekennzeichnet', 'Schrankzubehör beigelegt (Schlüssel, Stopfen usw.)', 'Leitungsführung und Zugentlastung in Ordnung, Litzen nicht gespannt']],
  ['Mechanische Prüfung', ['Verriegelung, Sperre und Türkupplung funktionieren', 'Schraubverbindungen und Geräteeinbauten fest angezogen (Stichprobe)', 'Litzen sitzen fest (Stichprobe)', 'Anzugsmomente der elektrischen Klemmstellen kontrolliert (Stichprobe)']],
  ['Elektrische Prüfung', ['Funktion und/oder Verdrahtung nach Plan geprüft (Ohmmeter)', 'Anschlussspannung angelegt, Phasenfolge und Leistungsteil kontrolliert', 'Netzgeräte auf 25 V DC eingestellt, Steuerspannungen kontrolliert', 'Schaltung mit Verriegelung kontrolliert', 'Not-Halt: geschaltete Spannungen kontrolliert (betätigt = 0 V DC)', 'Sicherheitskreise: Spannungen kontrolliert (Türschalter, Lichtgitter unterbrochen = 0 V DC)']],
  ['Endprüfung', ['Prüfaufkleber angebracht und mit Datum unterschrieben', 'Prüfprotokoll vollständig ausgefüllt, unterschrieben und im Projektordner abgelegt', 'Kanaldeckel geschlossen, Schaltschrank gereinigt', 'Dokumentation beigelegt (Gerätedokumentation, Schaltplan mit Änderungen)', 'Temperaturmessstreifen im Schaltschrank angebracht', 'Bei Bandanlagen: Schutzleiterprüfung und Spannungsprüfung durchgeführt']]
];
// Text <-> Liste: "# Abschnitt", danach ein Punkt je Zeile
export const listeAlsText = l => l.map(([n, p]) => [`# ${n}`, ...p].join('\n')).join('\n\n');
export function listeAusText(text) {
  const l = []; for (const roh of String(text).split(/\r?\n/)) { const z = roh.trim(); if (!z) continue; if (z.startsWith('#')) { l.push([z.replace(/^#+\s*/, '').slice(0, 60) || 'Prüfung', []]); continue; } if (!l.length) l.push(['Prüfung', []]); l[l.length - 1][1].push(z.slice(0, 250)); }
  const r = l.filter(x => x[1].length), n = r.reduce((s, x) => s + x[1].length, 0); if (!n) throw new Error('Bitte mindestens einen Prüfpunkt eintragen.'); if (n > 150) throw new Error('Höchstens 150 Prüfpunkte.'); return r;
}
const eigeneListe = async () => { const l = await db.einstellung('pruefliste'); return Array.isArray(l) && l.length ? l : null; };
const KOPF = [['maschine', 'Maschine'], ['artikel', 'Artikel Nr.'], ['auftrag', 'Auftrag'], ['schema', 'Schema Nr.']];
const ROLLEN = [['pruefer', 'Geprüft Prüfer'], ['leiter', 'Geprüft Leiter']];
const vorlage = p => Array.isArray(p.liste) && p.liste.length ? p.liste : VORGABE;
export function punkte(p) { let n = 0; return vorlage(p).map(([name, l]) => ({ name, punkte: l.map(text => ({ nr: ++n, text })) })); }
export function stand(p) { const l = punkte(p).flatMap(a => a.punkte), w = l.map(x => p.antwort?.[x.nr]); return { alle: l.length, ja: w.filter(x => x === 'ja').length, nein: w.filter(x => x === 'nein').length, offen: w.filter(x => x !== 'ja' && x !== 'nein').length }; }
const unterschrieben = p => ROLLEN.some(([r]) => p[r]?.zug?.length);
export const protokollName = p => `Prüfprotokoll ${p.kopf?.auftrag || p.kopf?.maschine || datum(p.erstellt)}`;

// ---------- Liste im Schaltschrank ----------
export function protokollListe(ei, k) {
  const l = ei.filter(e => e.art === 'protokoll').sort((a, b) => b.erstellt - a.erstellt);
  return h`<div class="knopfreihe links"><button class="k1" data-a="protokollNeu" data-id="${k.id}">${icon('plus')}Neues Prüfprotokoll</button></div>${l.length ? h`<ul class="zeilen">${l.map(p => { const s = stand(p), u = ROLLEN.filter(([r]) => p[r]?.zug?.length).length; return h`<li><a href="#/pp/${p.id}"><b>${protokollName(p)}</b><small>${datum(p.erstellt)} · ${s.offen ? `${s.offen} von ${s.alle} Punkten offen` : 'vollständig ausgefüllt'} · ${u} von 2 Unterschriften</small></a></li>`; })}</ul>` : leer('Noch kein Prüfprotokoll für diesen Schaltschrank.')}`;
}

// ---------- Alle Protokolle (Rechner, ganz unten) ----------
export async function alleProtokolle() {
  const [ei, kn, p, eigen] = await Promise.all([db.alle('eintraege'), db.alle('knoten'), db.alle('projekte'), eigeneListe()]), l = ei.filter(e => e.art === 'protokoll').sort((a, b) => b.geaendert - a.geaendert), n = (eigen || VORGABE).reduce((s, x) => s + x[1].length, 0);
  return { titel: 'Prüfprotokoll', unter: 'Schaltschrank', zurueck: '#/rechner', html: h`<button class="k1 voll" data-a="protokollStart">${icon('plus')}Neues Prüfprotokoll</button>${l.length ? h`<ul class="zeilen">${l.map(x => { const s = stand(x), u = ROLLEN.filter(([r]) => x[r]?.zug?.length).length; return h`<li><a href="#/pp/${x.id}"><b>${protokollName(x)}</b><small>${p.find(q => q.id === x.projektId)?.name} › ${knotenName(kn.find(k => k.id === x.knotenId))}</small><small>${datum(x.erstellt)} · ${s.offen ? `${s.offen} von ${s.alle} Punkten offen` : 'vollständig ausgefüllt'} · ${u} von 2 Unterschriften</small></a></li>`; })}</ul>` : leer('Noch kein Prüfprotokoll.')}
    <section class="karte"><h2>Prüfpunkte</h2><p>${eigen ? 'Deine eigene Liste' : 'Standardliste der App'}, ${n} Punkte. ${eigen ? '' : 'Du kannst sie an deine Arbeit anpassen.'}</p><p class="leise">Die eigene Liste bleibt auf diesem Gerät und gilt für neue Protokolle. Eine Arbeitshilfe, kein Prüfplan nach Norm.</p><button class="k2" data-a="pruefliste">${icon('stift')}Prüfpunkte anpassen</button></section>` };
}

// ---------- PDF ----------
export function protokollPdf(p) {
  const d = new Pdf(protokollName(p)), L = 42, R = 553, JA = 500, NE = 530, st = stand(p); let y = 48;
  d.text(L, y, 'Prüfprotokoll Schaltschrank', 18, { fett: true }); y += 24;
  KOPF.forEach(([k, name], i) => { const x = i % 2 ? 315 : L, yy = y + (i > 1 ? 17 : 0), b = i % 2 ? 62 : 52; d.text(x, yy, name + ':', 9.5).text(x + b, yy, p.kopf?.[k] || '', 9.5, { fett: true, max: 172 }).linie(x + b, yy + 3, x + b + 176, yy + 3); });
  y += 32; d.text(JA - 1, y - 4, 'Geprüft', 8, { fett: true });
  const platz = b => { if (y + b <= 795) return; d.neueSeite(); y = 40; d.text(L, y, protokollName(p), 9, { max: 400 }); y += 6; ja = true; }; let ja = true;
  for (const a of punkte(p)) {
    platz(32); y += 12; d.text(L, y, a.name, 10.5, { fett: true }); if (ja) d.text(JA + 1, y, 'Ja', 8).text(NE - 2, y, 'Nein', 8); ja = false; y += 4;
    for (const x of a.punkte) { const w = p.antwort?.[x.nr], bem = (p.bem?.[x.nr] || '').trim(), zl = umbrechen(x.text + (bem ? ' *' : ''), 8.4, 430); platz(12.4 + (zl.length - 1) * 10); zl.slice(0, -1).forEach((q, i) => { y += 10; d.text(L + 16, y - 1, q, 8.4); }); y += 12.4;
      d.text(x.nr < 10 ? L + 4.5 : L, y - 3 - (zl.length - 1) * 10, String(x.nr), 8).text(L + 16, y - 3, zl[zl.length - 1], 8.4, { max: 440 }).linie(L, y, JA - 8, y, 0.25);
      for (const [q, v] of [[JA, 'ja'], [NE, 'nein']]) { d.kasten(q, y - 10, 9, 9); if (w === v) d.linie(q + 1.5, y - 8.5, q + 7.5, y - 2.5, 1.3).linie(q + 7.5, y - 8.5, q + 1.5, y - 2.5, 1.3); } }
  }
  platz(80); y += 24;
  ROLLEN.forEach(([r, name], i) => { const u = p[r], x = i ? 315 : L; d.text(x, y, name, 9.5, { fett: true }); if (u?.zug?.length) { d.text(x, y + 38, datum(u.ts), 9); for (const z of u.zug) { const q = []; for (let j = 0; j < z.length; j += 2) q.push([x + 62 + z[j] * 132, y + 2 + z[j + 1] * 44]); d.zug(q, 0.9); } } d.linie(x, y + 42, x + 222, y + 42).text(x, y + 52, `Datum, Unterschrift${u?.name ? ': ' + u.name : ''}`, 8, { max: 222 }); });
  // Bemerkungen und Nein-Punkte auf eigener Seite
  const b = punkte(p).flatMap(a => a.punkte).filter(x => (p.bem?.[x.nr] || '').trim()), frei = (p.notiz || '').trim();
  if (b.length || frei) { let yy; const seite = () => { d.neueSeite().text(L, 48, 'Bemerkungen zum Prüfprotokoll', 14, { fett: true }).text(L, 64, KOPF.map(([k, n]) => p.kopf?.[k] ? `${n}: ${p.kopf[k]}` : '').filter(Boolean).join('   '), 8.5, { max: R - L }); yy = 88; }; seite();
    const zeile = (t, x, gr, o) => { if (yy > 790) seite(); d.text(x, yy, t, gr, o); yy += gr + 4; };
    for (const x of b) { zeile(`* ${x.nr}  ${x.text}  (geprüft: ${p.antwort?.[x.nr] || 'offen'})`, L, 8.5, { fett: true, max: R - L }); for (const t of umbrechen(p.bem[x.nr], 9.5, R - L - 20)) zeile(t, L + 16, 9.5); yy += 5; }
    if (frei) { zeile('Allgemein', L, 9.5, { fett: true }); for (const t of umbrechen(frei, 9.5, R - L)) zeile(t, L, 9.5); } }
  const n = d.seiten.length, u = ROLLEN.every(([r]) => p[r]?.zug?.length);
  d.seiten.forEach((s, i) => { d.s = s; d.text(L, 822, `Seite ${i + 1} von ${n}`, 7).text(130, 822, st.offen ? `UNVOLLSTÄNDIG: ${st.offen} Punkte offen` : u ? '' : 'Noch nicht vollständig unterschrieben', 7, { fett: true }).text(455, 822, `Erstellt mit Elektro-App ${VERSION}`, 7); });
  return d.blob();
}

// ---------- Ausfüllen ----------
const bildUnterschrift = u => h`<svg class="unterschrift" viewBox="0 0 300 100" role="img" aria-label="Unterschrift ${u.name}">${u.zug.map(z => { const q = []; for (let i = 0; i < z.length; i += 2) q.push(`${(z[i] * 300).toFixed(1)},${(z[i + 1] * 100).toFixed(1)}`); if (q.length === 1) q.push(q[0]); return h`<polyline points="${q.join(' ')}"/>`; })}</svg>`;
export async function protokollSeite(id) {
  const p = await db.hole('eintraege', id); if (p?.art !== 'protokoll') return null;
  const k = await db.hole('knoten', p.knotenId), zu = unterschrieben(p); p.antwort ||= {}; p.bem ||= {}; p.kopf ||= {};
  const punkt = x => { const w = p.antwort[x.nr], b = p.bem[x.nr] || ''; return h`<li data-nr="${x.nr}" class="${w || ''}"><p><b>${x.nr}</b><span>${x.text}</span></p><div class="janein" role="radiogroup" aria-label="Punkt ${x.nr} geprüft"><label><input type="radio" name="a_${x.nr}" value="ja" ${w === 'ja' ? 'checked' : ''} ${zu ? 'disabled' : ''}><span>Ja</span></label><label><input type="radio" name="a_${x.nr}" value="nein" ${w === 'nein' ? 'checked' : ''} ${zu ? 'disabled' : ''}><span>Nein</span></label>${zu ? '' : h`<button type="button" class="nurIcon" data-bem="${x.nr}" aria-label="Bemerkung zu Punkt ${x.nr}">${icon('stift')}</button>`}</div><input class="bem" name="b_${x.nr}" value="${b}" placeholder="Bemerkung" aria-label="Bemerkung zu Punkt ${x.nr}" maxlength="500" ${b || (w === 'nein' && !zu) ? '' : 'hidden'} ${zu ? 'disabled' : ''}></li>`; };
  return { titel: 'Prüfprotokoll', unter: k ? knotenName(k) : '', zurueck: '#/protokolle', html: h`<form id="pp" novalidate>
      ${zu ? h`<p class="hinweis">${icon('info')} Unterschrieben und deshalb gesperrt. Zum Ändern zuerst die Unterschriften entfernen.</p>` : ''}
      <section class="karte"><h2>Prüfprotokoll Schaltschrank</h2><div class="felder">${KOPF.map(([q, n]) => h`<div class="feld"><label for="k_${q}">${n}</label><input id="k_${q}" name="k_${q}" value="${p.kopf[q] || ''}" autocomplete="off" maxlength="120" ${zu ? 'disabled' : ''}></div>`)}</div></section>
      <p class="fortschritt" id="ppstand"></p>${zu ? '' : h`<p class="leise">„Ja“ heißt geprüft und in Ordnung. Bei „Nein“ kannst du dazuschreiben, warum, zum Beispiel „nicht vorhanden“.</p>`}
      ${punkte(p).map(a => h`<section class="karte"><h2>${a.name}</h2><ol class="pp">${a.punkte.map(punkt)}</ol></section>`)}
      <section class="karte"><h2>Allgemeine Bemerkung</h2><textarea name="notiz" rows="3" maxlength="3000" aria-label="Allgemeine Bemerkung" ${zu ? 'disabled' : ''}>${p.notiz || ''}</textarea></section>
      <section class="karte"><h2>Unterschriften</h2><div class="zweier">${ROLLEN.map(([r, n]) => h`<div><h4>${n}</h4>${p[r]?.zug?.length ? h`${bildUnterschrift(p[r])}<p class="leise">${datum(p[r].ts)}, ${p[r].name}</p>` : h`<button type="button" class="k2" data-a="protokollUnterschrift" data-id="${id}" data-rolle="${r}">${icon('stift')}Unterschreiben</button>`}</div>`)}</div>${zu ? h`<button type="button" class="k3" data-a="protokollOeffnen" data-id="${id}">Unterschriften entfernen und ändern</button>` : ''}</section>
      <div class="knopfreihe links"><button type="button" class="k1" data-a="protokollPdf" data-id="${id}">${icon('laden')}Als PDF speichern</button>${navigator.canShare ? h`<button type="button" class="k2" data-a="protokollTeilen" data-id="${id}">PDF teilen</button>` : ''}<button type="button" class="kWeg" data-a="protokollLoeschen" data-id="${id}">${icon('weg')}Löschen</button></div></form>`,
    nach(el) {
      const form = el.querySelector('#pp'), st = el.querySelector('#ppstand');
      const zeig = () => { const s = stand(p); st.innerHTML = h`<progress max="${s.alle}" value="${s.alle - s.offen}"></progress> ${s.alle - s.offen} von ${s.alle}, ${s.ja} Ja, ${s.nein} Nein`.s; };
      let kette = Promise.resolve(), t; const sichern = () => { clearTimeout(t); t = 0; const kopie = structuredClone(p); kette = kette.then(() => db.speichere('eintraege', kopie)).catch(x => meldung('Speichern fehlgeschlagen: ' + x.message, true)); return kette; };
      warte = () => t ? sichern() : kette;
      form.oninput = e => { const [, a, q] = /^([abk])_(.+)$/.exec(e.target.name || '') || [], v = e.target.value;
        if (a === 'a') { p.antwort[q] = v; const li = e.target.closest('li'), b = li.querySelector('.bem'); li.className = v; b.hidden = v !== 'nein' && !b.value; zeig(); sichern(); return; }
        if (a === 'b') p.bem[q] = v; else if (a === 'k') p.kopf[q] = v; else if (e.target.name === 'notiz') p.notiz = v; clearTimeout(t); t = setTimeout(sichern, 400); };
      form.onclick = e => { const n = e.target.closest('[data-bem]')?.dataset.bem; if (n) { const b = form.elements['b_' + n]; b.hidden = false; b.focus(); } };
      form.onsubmit = e => { e.preventDefault(); document.activeElement?.blur(); };
      zeig();
    } };
}
// Offene Eingaben fertig speichern, bevor eine Aktion den Datensatz neu liest
let warte = () => Promise.resolve();
const hole = async id => { await warte(); return db.hole('eintraege', id); };

export function zeichenfeld(c) {
  const g = c.getContext('2d'), zug = []; let z = null; c.width = 900; c.height = 300; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0a1730';
  const pos = e => { const r = c.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))].map(x => Number(x.toFixed(4))); };
  c.onpointerdown = e => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* nicht nötig */ } z = pos(e); zug.push(z); g.beginPath(); g.moveTo(z[0] * 900, z[1] * 300); g.lineTo(z[0] * 900 + 0.1, z[1] * 300); g.stroke(); };
  c.onpointermove = e => { if (!z) return; const q = pos(e); z.push(...q); g.lineTo(q[0] * 900, q[1] * 300); g.stroke(); };
  c.onpointerup = c.onpointercancel = () => { z = null; };
  return { zug, leeren() { zug.length = 0; z = null; g.clearRect(0, 0, 900, 300); } };
}

export const aktionen = {
  async protokollStart() {
    const [p, kn] = await Promise.all([db.alle('projekte'), db.alle('knoten')]), sch = kn.filter(k => k.art === 'schrank' && !p.find(x => x.id === k.projektId)?.fertig).sort((a, b) => b.geaendert - a.geaendert);
    const w = await dialog({ titel: 'Neues Prüfprotokoll', ok: 'Anlegen', felder: [{ k: 'schrank', name: 'Für welchen Schaltschrank?', typ: 'select', opt: [...sch.map(s => [s.id, `${p.find(x => x.id === s.projektId)?.name}: ${knotenName(s)}`]), ['', 'Neuer Schaltschrank']] }, { k: 'projekt', name: 'Projekt oder Maschine (nur bei neuem Schrank)' }] }); if (!w) return;
    let id = w.schrank; if (!id) { const pr = await db.speichere('projekte', { name: w.projekt || 'Neues Projekt' }); id = (await db.speichere('knoten', { projektId: pr.id, elternId: '', art: 'schrank', name: 'Schaltschrank' })).id; }
    await aktionen.protokollNeu({ id });
  },
  async pruefliste() {
    const w = await dialog({ titel: 'Prüfpunkte anpassen', inhalt: h`<p class="leise">Ein Punkt je Zeile. Zeilen mit # davor sind Überschriften. Alles löschen stellt die Standardliste wieder her.</p>`, felder: [{ k: 'text', name: 'Prüfpunkte', typ: 'text+', breit: true, wert: listeAlsText(await eigeneListe() || VORGABE) }], pruefe: x => { if (x.text) listeAusText(x.text); } }); if (!w) return;
    const l = w.text ? listeAusText(w.text) : null; if (!l || listeAlsText(l) === listeAlsText(VORGABE)) { await db.loesche('einstellungen', 'pruefliste'); meldung('Standardliste ist aktiv'); } else { await db.einstellung('pruefliste', l); meldung('Eigene Prüfliste gespeichert'); } neu();
  },
  async protokollNeu({ id }) {
    const k = await db.hole('knoten', id), kn = await db.wo('knoten', 'projektId', k.projektId), p = await db.hole('projekte', k.projektId), m = kn.find(x => x.id === k.elternId);
    const n = await db.speichere('eintraege', { art: 'protokoll', projektId: k.projektId, knotenId: id, liste: await eigeneListe() || VORGABE, kopf: { maschine: [m?.name || p.name, k.name].filter(Boolean).join(', '), auftrag: '', artikel: '', schema: '' }, antwort: {}, bem: {}, notiz: '' }); geh(`#/pp/${n.id}`);
  },
  async protokollUnterschrift({ id, rolle }) {
    const p = await hole(id), s = stand(p); if (s.offen) { const n = punkte(p).flatMap(a => a.punkte).find(x => !['ja', 'nein'].includes(p.antwort?.[x.nr])).nr; meldung(`Es sind noch ${s.offen} Punkte offen, zuerst Punkt ${n}.`, true); document.querySelector(`[data-nr="${n}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    let f; const w0 = dialog({ titel: ROLLEN.find(r => r[0] === rolle)[1], ok: 'Unterschreiben', felder: [{ k: 'name', name: 'Name', pflicht: true, wert: rolle === 'pruefer' ? await db.einstellung('pruefer') : '' }], inhalt: h`<p class="leise">Mit dem Finger oder der Maus unterschreiben. Datum: ${datum(Date.now())}</p><canvas class="zeichenfeld" aria-label="Unterschriftenfeld"></canvas><button type="button" class="k3" id="zfleer">Nochmal</button>`, pruefe: () => { if (f.zug.reduce((a, z) => a + z.length, 0) < 6) throw new Error('Bitte im weißen Feld unterschreiben.'); } });
    f = zeichenfeld(document.querySelector('dialog[open] canvas')); document.querySelector('#zfleer').onclick = f.leeren;
    const w = await w0; if (!w) return; if (rolle === 'pruefer') await db.einstellung('pruefer', w.name);
    p[rolle] = { name: w.name, ts: Date.now(), zug: f.zug }; await db.speichere('eintraege', p); meldung('Unterschrift gespeichert'); neu();
  },
  async protokollOeffnen({ id }) { const p = await hole(id); if (!await frage('Unterschriften entfernen?', 'Danach kannst du das Protokoll ändern. Beide Unterschriften müssen neu gemacht werden.', 'Entfernen', true)) return; for (const [r] of ROLLEN) delete p[r]; await db.speichere('eintraege', p); neu(); },
  async protokollPdf({ id }) { const p = await hole(id); ladeHerunter(protokollPdf(p), dateiname(protokollName(p)) + '.pdf'); meldung(stand(p).offen ? 'PDF erstellt, es sind aber noch Punkte offen' : 'PDF erstellt'); },
  async protokollTeilen({ id }) { const p = await hole(id), f = new File([protokollPdf(p)], dateiname(protokollName(p)) + '.pdf', { type: 'application/pdf' }); if (!navigator.canShare?.({ files: [f] })) { ladeHerunter(f, f.name); return; } try { await navigator.share({ files: [f], title: protokollName(p) }); } catch (x) { if (x.name !== 'AbortError') { ladeHerunter(f, f.name); } } },
  async protokollLoeschen({ id }) { const p = await hole(id); if (!await frage('Prüfprotokoll löschen?', `„${protokollName(p)}“ wird mit allen Antworten und Unterschriften endgültig gelöscht.`, 'Endgültig löschen', true)) return; await db.loesche('eintraege', id); meldung('Prüfprotokoll gelöscht'); geh('#/protokolle'); }
};
