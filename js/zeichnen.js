// Schaltplan selber zeichnen: antippen, setzen, verbinden, beschriften. Gespeichert wird von selbst.
// Die Zeichnung steckt im Feld 'zeichnung' eines Eintrags in 'dateien'. Der Dateiinhalt selbst ist nur ein Platzhalter und ändert sich nie.
import * as db from './db.js';
import { h, roh, icon, dialog, frage, meldung, ladeHerunter, dateiname } from './ui.js';
import { geh, neu } from './kern.js';
import { ordnerListe, farbeVon, fragOrdner } from './schrankbau.js';
import * as Z from './schaltzeichen.js';

const WERK = { z: null, id: '', blatt: 0, zoom: 0, setze: '', modus: 'wahl', wahl: null, start: null, zurueck: [], vor: [], zuletzt: '' };
let speichern = async () => {};
export const fertigSpeichern = () => speichern();
const klemmeGitter = x => Math.round(x / Z.R) * Z.R, imBlatt = ([x, y]) => [Math.min(1140, Math.max(40, x)), Math.min(760, Math.max(60, y))];

export async function zeichnenSeite(id) {
  await speichern(); const [d, ordner] = await Promise.all([db.hole('dateien', id), ordnerListe()]); if (!d?.zeichnung?.blaetter?.length) return null; const o = ordner.find(x => x.id === d.ordner);
  if (WERK.id !== id) Object.assign(WERK, { id, blatt: 0, zoom: 0, zurueck: [], vor: [], zuletzt: '' }); Object.assign(WERK, { z: structuredClone(d.zeichnung), setze: '', modus: 'wahl', wahl: null, start: null }); WERK.blatt = Math.min(WERK.blatt, WERK.z.blaetter.length - 1);
  for (const b of WERK.z.blaetter) for (const k of ['teile', 'leit', 'texte']) if (!Array.isArray(b[k])) b[k] = [];
  const gruppen = [...new Set(Object.values(Z.ZEICHEN).map(x => x.g))];
  return { titel: d.name, unter: `Schaltschrankbau › ${o ? o.name + ' › ' : ''}Zeichnen`, farbe: o && farbeVon(o), zurueck: o ? `#/schrankbau/${o.id}` : '#/schrankbau', html: h`<div id="zeichner">
      <div class="zleiste" id="zblaetter"></div>
      <div class="zleiste werkzeug" role="toolbar" aria-label="Werkzeuge"><button data-z="wahl">${icon('stift')}Auswählen</button><button data-z="leitung">${icon('kreis')}Leitung</button><button data-z="text"><b>T</b>Text</button><button data-z="zurueck" aria-label="Rückgängig">↶</button><button data-z="vor" aria-label="Wiederholen">↷</button><button data-z="kleiner" aria-label="Verkleinern">−</button><button data-z="groesser" aria-label="Vergrößern">+</button></div>
      <p class="zhilfe" id="zhilfe" aria-live="polite"></p>
      <div class="zblatt" id="zblatt" tabindex="0" aria-label="Zeichenblatt"><svg viewBox="0 0 ${Z.B} ${Z.H}" id="zsvg"></svg></div>
      <div class="zleiste" id="zauswahl" hidden></div>
      <div class="zeichenwahl">${gruppen.map((g, i) => h`<details class="karte" ${i < 3 ? 'open' : ''}><summary>${g}</summary><div class="zgitter">${Object.entries(Z.ZEICHEN).filter(([, x]) => x.g === g).map(([k, x]) => h`<button data-setze="${k}">${Z.mini(k)}<span>${x.kurz || x.name}</span></button>`)}</div></details>`)}</div>
      <div class="knopfreihe links"><button class="k1" data-a="zeichnungPdf" data-id="${id}">${icon('datei')}Als PDF öffnen</button><button class="k2" data-a="zeichnungLaden" data-id="${id}">${icon('laden')}PDF speichern</button><button class="k2" data-a="zeichnungPruefen">${icon('ok')}Zeichnung prüfen</button><button class="k2" data-a="zeichnungTeile" data-id="${id}">${icon('messen')}Messpunkte erstellen</button><button class="kWeg" data-a="planWeg" data-id="${id}">${icon('weg')}Schaltplan löschen</button></div>
      <p class="leise">Wird von selbst gespeichert. Die App kontrolliert nur die Zeichnung, nicht ob die Schaltung richtig funktioniert.</p></div>`, nach: el => richteEin(el, d) };
}

function richteEin(el, d) {
  const W = WERK, svg = el.querySelector('#zsvg'), blatt = el.querySelector('#zblatt'), hilfe = el.querySelector('#zhilfe'), ausw = el.querySelector('#zauswahl'), bl = () => W.z.blaetter[W.blatt]; let uhr = 0, kette = Promise.resolve(), zieh = null, gezogen = false;
  speichern = () => { if (uhr) { clearTimeout(uhr); uhr = 0; const z = structuredClone(W.z); kette = kette.then(async () => { const akt = await db.hole('dateien', d.id); if (akt) await db.speichere('dateien', { ...akt, zeichnung: z }); }).catch(x => meldung('Speichern fehlgeschlagen: ' + x.message, true)); } return kette; };
  const merke = () => { W.zurueck.push(JSON.stringify(W.z)); if (W.zurueck.length > 60) W.zurueck.shift(); W.vor = []; }, geaendert = () => { clearTimeout(uhr); uhr = setTimeout(speichern, 700); };
  const gewaehlt = (art, i) => W.wahl?.art === art && W.wahl.i === i;
  const male = () => {
    const b = bl(), hell = (art, i, box) => gewaehlt(art, i) ? `<rect class="an" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}"/>` : '';
    svg.innerHTML = `<defs><pattern id="gitter" width="${Z.R}" height="${Z.R}" patternUnits="userSpaceOnUse"><circle cx="0.8" cy="0.8" r="0.8" fill="#b9c2d0"/></pattern></defs><rect width="${Z.B}" height="${Z.H}" fill="#fff"/><rect x="20" y="40" width="1148" height="728" fill="url(#gitter)"/><g class="striche">${Z.svg(Z.rahmen(W.z, W.blatt, d.name))}</g>`
      + b.leit.map((w, i) => { const p = Z.weg(w).map(q => q.map(Number).join()).join(' '); return `<g class="striche${gewaehlt('leit', i) ? ' gewaehlt' : ''}" data-art="leit" data-i="${i}"><polyline class="griff" points="${p}"/><polyline points="${p}"/></g>`; }).join('')
      + `<g class="striche">${Z.svg(Z.knoten(b).map(([x, y]) => ['f', Array.from({ length: 12 }, (_, i) => [x + 4 * Math.cos(i * Math.PI / 6), y + 4 * Math.sin(i * Math.PI / 6)])]))}</g>`
      + b.teile.map((e, i) => { const df = Z.def(e); if (!df) return ''; const [x0, y0, x1, y1] = df.box, box = [Number(e.x) + x0 - 6, Number(e.y) + y0 - 6, x1 - x0 + 12, y1 - y0 + 12]; return `<g class="striche teil${gewaehlt('teile', i) ? ' gewaehlt' : ''}" data-art="teile" data-i="${i}">${hell('teile', i, box)}<rect class="flaeche" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}"/>${Z.svg(Z.formen(e, b))}</g>`; }).join('')
      + b.texte.map((x, i) => { const g = x.g || 14, br = String(x.s).length * g * 0.6, box = [Number(x.x) - 4, Number(x.y) - g, br + 8, g + 8]; return `<g class="striche teil${gewaehlt('texte', i) ? ' gewaehlt' : ''}" data-art="texte" data-i="${i}">${hell('texte', i, box)}<rect class="flaeche" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}"/>${Z.svg([['t', x.x, x.y, x.s, g, 'start', false]])}</g>`; }).join('')
      + (W.start ? `<circle class="start" cx="${W.start[0]}" cy="${W.start[1]}" r="8"/>` : '');
  };
  const leiste = () => {
    el.querySelector('#zblaetter').innerHTML = h`${W.z.blaetter.map((b, i) => h`<button data-blatt="${i}" class="${i === W.blatt ? 'an' : ''}" ${i === W.blatt ? h`aria-pressed="true"` : ''}>${i + 1}. ${b.name || 'Blatt'}</button>`)}<button data-z="blattNeu">${icon('plus')}Blatt</button><button data-z="blattName" aria-label="Blatt umbenennen oder löschen">${icon('stift')}</button>`.s;
    for (const b of el.querySelectorAll('[data-z]')) { const an = !W.setze && b.dataset.z === W.modus; b.classList.toggle('an', an); if (b.dataset.z === 'zurueck') b.disabled = !W.zurueck.length; if (b.dataset.z === 'vor') b.disabled = !W.vor.length; }
    for (const b of el.querySelectorAll('[data-setze]')) b.classList.toggle('an', b.dataset.setze === W.setze);
    const w = W.wahl, e = w && bl()[w.art][w.i]; ausw.hidden = !e; if (e) ausw.innerHTML = h`<b>${w.art === 'teile' ? `${e.t === 'klemme' ? `${e.n}:${e.a?.[0]}` : e.n || ''} ${Z.def(e).name}` : w.art === 'leit' ? 'Leitung' : 'Text'}</b>${w.art === 'leit' ? h`<button data-z="knick">${icon('sync')}Anders abbiegen</button>` : h`<button data-z="beschriften">${icon('stift')}Beschriften</button>`}${w.art === 'teile' ? h`<button data-z="kopie">${icon('plus')}Kopieren</button>` : ''}<button data-z="loeschen" class="rot">${icon('weg')}Löschen</button>`.s;
    hilfe.textContent = W.setze ? `${Z.ZEICHEN[W.setze].kurz || Z.ZEICHEN[W.setze].name}: Tippe aufs Blatt, wo es hin soll.` : W.modus === 'leitung' ? (W.start ? 'Jetzt das Ziel antippen. Nochmal auf den blauen Punkt tippen beendet die Leitung.' : 'Tippe auf den Anfang der Leitung.') : W.modus === 'text' ? 'Tippe aufs Blatt, wo der Text hin soll.' : e ? 'Ziehen verschiebt es, die Leitungen gehen mit.' : 'Zeichen unten auswählen oder etwas im Blatt antippen.';
  };
  const alles = () => { male(); leiste(); };
  const groesse = () => { svg.style.width = Math.round(Z.B * W.zoom) + 'px'; };
  if (!W.zoom) W.zoom = Math.min(1.2, Math.max(0.62, blatt.clientWidth / Z.B)); groesse();
  const ort = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * Z.B, (e.clientY - r.top) / r.height * Z.H]; };
  // Rastet zuerst auf Anschlüssen ein, dann auf dem Gitter
  const raste = q => { let gut = null, weit = 26; for (const e of bl().teile) for (const p of Z.pins(e)) { const w = Math.hypot(p[0] - q[0], p[1] - q[1]); if (w < weit) { weit = w; gut = p; } } return gut ? [...gut] : imBlatt(q.map(klemmeGitter)); };
  const waehle = (art, i) => { W.wahl = art ? { art, i } : null; };
  const aufAnschluss = q => bl().teile.some(e => Z.pins(e).some(p => p[0] === q[0] && p[1] === q[1])) || bl().leit.some(w => [w.a, w.b].some(p => p[0] === q[0] && p[1] === q[1]));

  svg.onpointerdown = e => { const g = e.target.closest('[data-art]'); gezogen = false; if (W.setze || W.modus !== 'wahl' || !g || g.dataset.art === 'leit' || e.button) return; const i = Number(g.dataset.i), art = g.dataset.art;
    if (e.pointerType !== 'mouse' && !gewaehlt(art, i)) return; zieh = { art, i, von: ort(e), dx: 0, dy: 0, gemerkt: false }; try { svg.setPointerCapture(e.pointerId); } catch { /* nicht nötig */ } };
  svg.onpointermove = e => { if (!zieh) return; const q = ort(e), dx = klemmeGitter(q[0] - zieh.von[0]) - zieh.dx, dy = klemmeGitter(q[1] - zieh.von[1]) - zieh.dy; if (!dx && !dy) return; const x = bl()[zieh.art][zieh.i], z = imBlatt([x.x + dx, x.y + dy]); if (z[0] !== x.x + dx || z[1] !== x.y + dy) return;
    if (!zieh.gemerkt) { merke(); zieh.gemerkt = true; } gezogen = true; zieh.dx += dx; zieh.dy += dy; if (zieh.art === 'teile') Z.verschiebe(bl(), x, dx, dy); else { x.x += dx; x.y += dy; } waehle(zieh.art, zieh.i); male(); };
  svg.onpointerup = svg.onpointercancel = () => { if (zieh?.gemerkt) { geaendert(); leiste(); } zieh = null; };
  svg.onclick = async e => {
    if (gezogen) { gezogen = false; return; } const q = ort(e), b = bl();
    if (W.setze) { merke(); const [x, y] = imBlatt(q.map(klemmeGitter)), n = Z.beschrifte(W.z, { t: W.setze, x, y }, W.zuletzt); b.teile.push(n); Z.trenneLeitung(b, n); if (['spule', 'spulev'].includes(n.t)) W.zuletzt = n.n; W.setze = ''; W.modus = 'wahl'; waehle('teile', b.teile.length - 1); geaendert(); alles(); return; }
    if (W.modus === 'leitung') { const z = raste(q); if (!W.start) W.start = z; else if (z[0] === W.start[0] && z[1] === W.start[1]) W.start = null; else { merke(); const ende = aufAnschluss(z); b.leit.push({ a: W.start, b: z, v: Math.abs(z[1] - W.start[1]) > Math.abs(z[0] - W.start[0]) }); W.start = ende ? null : z; geaendert(); } alles(); return; }
    if (W.modus === 'text') { const w = await dialog({ titel: 'Text', felder: [{ k: 's', name: 'Text', pflicht: true }, { k: 'g', name: 'Größe', typ: 'select', wert: 14, opt: [[11, 'klein'], [14, 'normal'], [20, 'groß']] }] }); if (!w) return; merke(); const [x, y] = imBlatt(q.map(klemmeGitter)); b.texte.push({ x, y, s: w.s, g: Number(w.g) }); W.modus = 'wahl'; waehle('texte', b.texte.length - 1); geaendert(); alles(); return; }
    const g = e.target.closest('[data-art]'); g ? waehle(g.dataset.art, Number(g.dataset.i)) : waehle(null); alles();
  };
  svg.ondblclick = () => { if (W.modus === 'wahl' && W.wahl && W.wahl.art !== 'leit') tun.beschriften(); };
  const stelle = (von, nach) => { if (!von.length) return; nach.push(JSON.stringify(W.z)); W.z = JSON.parse(von.pop()); W.blatt = Math.min(W.blatt, W.z.blaetter.length - 1); W.wahl = W.start = null; geaendert(); alles(); };
  const zoome = f => { const mx = (blatt.scrollLeft + blatt.clientWidth / 2) / W.zoom, my = (blatt.scrollTop + blatt.clientHeight / 2) / W.zoom; W.zoom = Math.min(2.4, Math.max(0.25, W.zoom * f)); groesse(); blatt.scrollLeft = mx * W.zoom - blatt.clientWidth / 2; blatt.scrollTop = my * W.zoom - blatt.clientHeight / 2; };
  const modus = m => { W.modus = m; W.setze = ''; W.start = null; if (m !== 'wahl') W.wahl = null; alles(); };
  const tun = {
    wahl: () => modus('wahl'), leitung: () => modus('leitung'), text: () => modus('text'), zurueck: () => stelle(W.zurueck, W.vor), vor: () => stelle(W.vor, W.zurueck), kleiner: () => zoome(1 / 1.25), groesser: () => zoome(1.25),
    loeschen() { if (!W.wahl) return; merke(); bl()[W.wahl.art].splice(W.wahl.i, 1); W.wahl = null; geaendert(); alles(); },
    knick() { merke(); const w = bl().leit[W.wahl.i]; w.v = !w.v; geaendert(); alles(); },
    kopie() { const e = bl().teile[W.wahl.i]; merke(); const [x, y] = imBlatt([e.x + 40, e.y + 40]), n = Z.beschrifte(W.z, { t: e.t, x, y, ...(e.b ? { b: e.b } : {}) }, e.n); bl().teile.push(n); waehle('teile', bl().teile.length - 1); geaendert(); alles(); },
    async beschriften() {
      const w = W.wahl, e = w && bl()[w.art][w.i]; if (!e) return; if (w.art === 'texte') { const x = await dialog({ titel: 'Text', felder: [{ k: 's', name: 'Text', pflicht: true, wert: e.s }, { k: 'g', name: 'Größe', typ: 'select', wert: e.g || 14, opt: [[11, 'klein'], [14, 'normal'], [20, 'groß']] }] }); if (!x) return; merke(); Object.assign(e, { s: x.s, g: Number(x.g) }); geaendert(); alles(); return; }
      const df = Z.def(e), nr = df.nr || []; const x = await dialog({ titel: df.name, felder: [...(e.t === 'erde' ? [] : [{ k: 'n', name: e.t === 'potenzial' ? 'Potenzial (z. B. L1, N, PE, +24 V)' : e.t === 'klemme' ? 'Klemmleiste (z. B. -X1)' : 'Kennzeichen (z. B. -K1)', wert: e.n, pflicht: true }]), ...(['potenzial', 'klemme'].includes(e.t) ? [] : [{ k: 'b', name: 'Bezeichnung (freiwillig)', wert: e.b }]), ...nr.map((_, i) => ({ k: 'a' + i, name: e.t === 'klemme' ? 'Klemme Nr.' : `Anschluss ${i + 1}`, wert: e.a?.[i] }))] }); if (!x) return;
      merke(); e.n = x.n || ''; if (df.kz && /^\d*[A-Z]{1,3}\d/.test(e.n)) e.n = '-' + e.n; if (x.b !== undefined) x.b ? e.b = x.b : delete e.b; e.a = nr.map((_, i) => x['a' + i] || ''); if (['spule', 'spulev'].includes(e.t)) W.zuletzt = e.n; geaendert(); alles();
    },
    async blattNeu() { if (W.z.blaetter.length >= 40) return; const w = await dialog({ titel: 'Neues Blatt', ok: 'Anlegen', felder: [{ k: 'n', name: 'Name des Blatts', wert: W.z.blaetter.length === 1 ? 'Steuerstromkreis' : '' }] }); if (!w) return; merke(); W.z.blaetter.push(Z.leeresBlatt(w.n)); W.blatt = W.z.blaetter.length - 1; W.wahl = W.start = null; geaendert(); alles(); },
    async blattName() { const w = await dialog({ titel: 'Blatt', felder: [{ k: 'n', name: 'Name des Blatts', wert: bl().name }, { k: 'zusatz', name: 'Zusatz im Schriftfeld (alle Blätter, z. B. Anlage)', wert: W.z.zusatz }, ...(W.z.blaetter.length > 1 ? [{ k: '_weg', name: 'Dieses Blatt löschen', typ: 'check' }] : [])] }); if (!w) return; if (w._weg && !await frage('Blatt löschen?', 'Alles auf diesem Blatt wird gelöscht. Mit dem Rückgängig-Pfeil kommt es wieder, solange du hier bleibst.', 'Blatt löschen', true)) return;
      merke(); if (w._weg) { W.z.blaetter.splice(W.blatt, 1); W.blatt = 0; } else { bl().name = w.n; W.z.zusatz = w.zusatz; } W.wahl = W.start = null; geaendert(); alles(); }
  };
  el.querySelector('#zeichner').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.z) tun[b.dataset.z]?.(); else if (b.dataset.blatt) { W.blatt = Number(b.dataset.blatt); W.wahl = W.start = null; alles(); } else if (b.dataset.setze) { W.setze = W.setze === b.dataset.setze ? '' : b.dataset.setze; W.modus = 'wahl'; W.wahl = W.start = null; alles(); if (W.setze && blatt.getBoundingClientRect().top < 60) el.querySelector('.werkzeug').scrollIntoView({ block: 'start' }); } });
  el.querySelector('#zeichner').addEventListener('keydown', e => { if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; const s = e.ctrlKey || e.metaKey;
    if (s && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? tun.vor() : tun.zurueck(); } else if (s && e.key.toLowerCase() === 'y') { e.preventDefault(); tun.vor(); } else if (['Delete', 'Backspace'].includes(e.key) && W.wahl) { e.preventDefault(); tun.loeschen(); } else if (e.key === 'Escape') modus('wahl');
    else if (e.key.startsWith('Arrow') && W.wahl && W.wahl.art !== 'leit') { e.preventDefault(); const x = bl()[W.wahl.art][W.wahl.i], dx = { ArrowLeft: -Z.R, ArrowRight: Z.R }[e.key] || 0, dy = { ArrowUp: -Z.R, ArrowDown: Z.R }[e.key] || 0, z = imBlatt([x.x + dx, x.y + dy]); if (z[0] !== x.x + dx || z[1] !== x.y + dy) return; merke(); W.wahl.art === 'teile' ? Z.verschiebe(bl(), x, dx, dy) : (x.x += dx, x.y += dy); geaendert(); alles(); } });
  svg.addEventListener('pointerup', () => blatt.focus({ preventScroll: true }));
  alles();
}
addEventListener('hashchange', () => { speichern(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') speichern(); });

const holeZ = async id => { await speichern(); return db.hole('dateien', id); };
const pdfName = d => dateiname(d.name.replace(/\.pdf$/i, '')) + '.pdf';
export const aktionen = {
  async zeichnungNeu({ ordner }) {
    const l = await ordnerListe(), oid = ordner || await fragOrdner('Neuer Schaltplan', 'Weiter'); if (!oid) return; const o = (await ordnerListe()).find(x => x.id === oid);
    const w = await dialog({ titel: 'Schaltplan zeichnen', ok: 'Loszeichnen', felder: [{ k: 'name', name: 'Name des Schaltplans', pflicht: true, wert: `Schaltplan ${o?.name || ''}`.trim() }, { k: 'v', name: 'Womit anfangen?', typ: 'select', opt: [['leer', 'Leeres Blatt'], ['motor', 'Vorlage: Motor mit Schütz, Ein und Aus']] }] }); if (!w) { if (!ordner && oid && !l.some(x => x.id === oid)) geh(`#/schrankbau/${oid}`); return; }
    const t = new Date(), datum = `${String(t.getDate()).padStart(2, '0')}.${String(t.getMonth() + 1).padStart(2, '0')}.${t.getFullYear()}`;
    const d = await db.speichere('dateien', { projektId: '', knotenId: '', plan: true, ordner: oid, name: w.name, mime: Z.MIME, groesse: 9, blob: new Blob(['Zeichnung'], { type: Z.MIME }), zeichnung: { datum, zusatz: '', blaetter: w.v === 'motor' ? Z.vorlageMotor() : [Z.leeresBlatt('Hauptstromkreis')] } }); geh(`#/zeichnen/${d.id}`);
  },
  async zeichnungPdf({ id }) { const d = await holeZ(id), b = Z.zeichnungPdf(d.zeichnung, d.name), u = URL.createObjectURL(b); if (!window.open(u, '_blank')) ladeHerunter(b, pdfName(d)); setTimeout(() => URL.revokeObjectURL(u), 600000); },
  async zeichnungLaden({ id }) { const d = await holeZ(id); ladeHerunter(Z.zeichnungPdf(d.zeichnung, d.name), pdfName(d)); meldung('PDF gespeichert'); },
  async zeichnungPruefen() { const m = Z.kontrolle(WERK.z); await dialog({ titel: m.length ? `${m.length} ${m.length === 1 ? 'Hinweis' : 'Hinweise'}` : 'Nichts aufgefallen', inhalt: h`${m.length ? h`<ul>${m.slice(0, 40).map(x => h`<li>${x}</li>`)}</ul>` : h`<p>Keine offenen Anschlüsse, keine doppelten Nummern.</p>`}<p class="leise">Geprüft wird nur die Zeichnung. Ob die Schaltung richtig und sicher ist, muss eine Elektrofachkraft beurteilen.</p>`, ok: 'Schließen', abbrechen: 'Zurück' }); },
  async zeichnungTeile({ id }) { await holeZ(id); geh(`#/auslesen/${id}`); }
};
