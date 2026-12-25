// Schaltplan auslesen: Klemmen, Bauteile und Kabel aus dem Text eines PDFs erkennen und ins Projekt übernehmen.
// Erkannt wird nur, was als Kennzeichen mit Minus im Plan steht (-K1, -X1:5, -W3). Der Nutzer bestätigt vor dem Übernehmen.
import * as db from './db.js';
import { h, meldung, leer } from './ui.js';
import { geh, knotenName, vergl } from './kern.js';
import { liesPdf, PdfFehler } from './pdflesen.js';
import { LISTEN } from './projekt.js';

// Nur eine Vermutung nach Kennbuchstabe, solange der Plan keine Bezeichnung liefert
const ART = { A: 'Baugruppe', B: 'Sensor / Messwertgeber', C: 'Kondensator', E: 'Leuchte / Heizung', F: 'Schutzgerät / Sicherung', G: 'Netzgerät / Stromversorgung', H: 'Meldeleuchte', K: 'Schütz / Relais', L: 'Drossel', M: 'Motor', N: 'Regler', P: 'Anzeige / Messgerät', Q: 'Schalter / Schütz (Leistung)', R: 'Widerstand', S: 'Taster / Schalter', T: 'Trafo / Netzteil / Umrichter', U: 'Umrichter', V: 'Halbleiter', Y: 'Ventil / Magnet', Z: 'Filter' };
const BMK = /(?<![A-Za-z0-9_.])((?:=[A-Za-z0-9_.]+)?(?:\+[A-Za-z0-9_.]+)?)-(\d{0,3})([A-Z]{1,3})(\d{1,4}(?:\.\d{1,3})?)(?::([A-Za-z0-9+\-.]{1,6}))?(?![A-Za-z0-9])/g;
const ADERN = /(\d{1,3})\s?[xX×Gg]\s?(\d{1,3}(?:[.,]\d{1,2})?)(?!\d)/, KLNR = /^(\d{1,3}(?:\.\d)?[a-z]?|PE|N|L[123]|L\+|L-|M)$/;
const liste = s => /st(ü|ue)ckliste|teileliste|betriebsmittelliste|parts list|bill of material/i.test(s), klplan = s => /klemmen(plan|leiste|anschluss|übersicht)|terminal (diagram|strip)/i.test(s);

export function erkenne(seiten) {
  const teile = new Map(), klemmen = new Map(), kabel = new Map();
  const merke = (m, k, neuD) => { const a = m.get(k); if (!a) { m.set(k, neuD); return neuD; } a.seiten.add([...neuD.seiten][0]); for (const [q, w] of Object.entries(neuD)) if (q !== 'seiten' && w !== undefined && w !== '' && (a[q] === undefined || a[q] === '')) a[q] = w; if (neuD.sicher) a.sicher = true; return a; };
  const klemme = (vor, leiste, nr, seite, sicher) => merke(klemmen, `${vor}|${leiste}|${nr}`, { vor, leiste, nr, sicher, seiten: new Set([seite]) });
  for (const { nr: seite, texte } of seiten) {
    const ganz = texte.map(t => t.t).join('\n'), istListe = liste(ganz), istKl = klplan(ganz);
    const reihe = t => texte.filter(x => x !== t && Math.abs(x.y - t.y) < t.g * 0.6);
    for (const t of texte) for (const m of t.t.matchAll(BMK)) {
      const [, vor, zahlDavor, bu, zahl, an] = m, kurz = `-${zahlDavor}${bu}${zahl}`;
      if (bu[0] === 'X') {
        if (an) klemme(vor, kurz, an, seite, true);
        else if (!istKl && !istListe && t.t === m[0]) { const n = texte.filter(x => x !== t && KLNR.test(x.t) && x.g <= t.g * 1.3).map(x => [Math.hypot(Math.max(0, x.x - t.x - t.b, t.x - x.x - x.b), x.y - t.y), x]).filter(x => x[0] < t.g * 3).sort((a, b) => a[0] - b[0])[0]; if (n) klemme(vor, kurz, n[1].t, seite, false); }
        continue;
      }
      if (bu[0] === 'W') { const nah = [t, ...reihe(t), ...texte.filter(x => Math.abs(x.x - t.x) < t.g * 6 && Math.abs(x.y - t.y) < t.g * 4)], q = nah.find(x => ADERN.test(x.t)), a = q && ADERN.exec(q.t); let typ = q ? q.t.slice(0, a.index).replace(m[0], '').trim() : ''; if (q && !typ) typ = nah.find(x => x !== q && x !== t && /^(YMM|YSLY|NYM|NYY|H0\d|H\dV|ÖLFLEX|LIYCY|LiYCY|CY|J-Y)/i.test(x.t))?.t || ''; merke(kabel, `${vor}|${kurz}`, { vor, nr: kurz, typ: typ.slice(0, 60), anz: a ? Number(a[1]) : undefined, a: a ? Number(a[2].replace(',', '.')) : undefined, sicher: true, seiten: new Set([seite]) }); continue; }
      if (!ART[bu[0]]) continue;
      const d = { vor, bmk: kurz, bu: bu[0], sicher: true, seiten: new Set([seite]) };
      if (istListe) { const z = reihe(t).filter(x => !new RegExp(BMK.source).test(x.t)).sort((a, b) => a.x - b.x), lang = z.filter(x => /[A-Za-zÄÖÜäöü]{3}/.test(x.t)).sort((a, b) => b.t.length - a.t.length)[0], art = z.find(x => x !== lang && /\d/.test(x.t) && x.t.replace(/[^A-Za-z0-9]/g, '').length >= 5), mg = z.find(x => x !== art && /^\d{1,3}([.,]0+)?(\s?(Stk|St|Stück|pcs)\.?)?$/i.test(x.t)); if (lang) d.name = lang.t.slice(0, 200); if (art) d.artikel = art.t.slice(0, 200); if (lang && mg) d.menge = parseInt(mg.t, 10) || 1; }
      merke(teile, `${vor}|${kurz}`, d);
    }
    // Klemmenplan: Spalte mit fortlaufenden Nummern zur genannten Leiste
    if (istKl) { const l = [...ganz.matchAll(BMK)].filter(m => m[3][0] === 'X' && !m[5]), leisten = [...new Set(l.map(m => m[1] + '|-' + m[2] + m[3] + m[4]))]; if (leisten.length === 1) { const [vor, name] = leisten[0].split('|'), z = texte.filter(t => KLNR.test(t.t)), kopf = texte.filter(t => /^(klemme|klemmen-?nr\.?|kl\.?|terminal)$/i.test(t.t)); const sp = []; for (const t of z.sort((a, b) => a.y - b.y)) { const s = sp.find(s => Math.abs(s.x - t.x - t.b / 2) < t.g); if (s) s.l.push(t); else sp.push({ x: t.x + t.b / 2, l: [t] }); }
      const steigt = s => { const n = s.l.map(t => parseInt(t.t, 10)).filter(Number.isFinite); let k = 0; for (let i = 1; i < n.length; i++) if (n[i] - n[i - 1] === 1) k++; return n.length > 2 && k >= (n.length - 1) * 0.6; }, gut = sp.filter(steigt), k = gut.find(s => kopf.some(q => Math.abs(q.x + q.b / 2 - s.x) < q.g * 4)), s = k || (gut.length === 1 ? gut[0] : null); if (s) for (const t of s.l) klemme(vor, name, t.t, seite, !!k); } }
  }
  // Anlagen- und Ortskennzeichen nur anzeigen, wenn dasselbe Kennzeichen an mehreren Orten vorkommt
  const orte = new Map(); for (const m of [teile, klemmen, kabel]) for (const x of m.values()) { const k = x.bmk || x.leiste || x.nr; if (x.vor) (orte.get(k) || orte.set(k, new Set()).get(k)).add(x.vor); }
  const voll = (vor, k) => vor && orte.get(k)?.size > 1 ? vor + k : k, raus = (m, k, f) => { const r = new Map(); for (const x of m.values()) { const y = f(x), id = k(y), a = r.get(id); if (!a) r.set(id, y); else { for (const q in y) if (a[q] === undefined || a[q] === '') a[q] = y[q]; a.sicher ||= y.sicher; a.seiten = [...new Set([...a.seiten, ...y.seiten])]; } } return [...r.values()].sort((a, b) => vergl(k(a), k(b))); };
  return {
    bauteile: raus(teile, x => x.bmk, x => ({ bmk: voll(x.vor, x.bmk), name: x.name || `${ART[x.bu]} (vermutet)`, vermutet: !x.name, artikel: x.artikel || '', menge: x.menge || 1, sicher: true, seiten: [...x.seiten] })),
    klemmen: raus(klemmen, x => `${x.leiste}:${x.nr}`, x => ({ leiste: voll(x.vor, x.leiste), nr: x.nr, potenzial: /^(PE|N|L[123]|L\+|L-)$/.test(x.nr) ? x.nr : '', sicher: x.sicher, seiten: [...x.seiten] })),
    kabel: raus(kabel, x => x.nr, x => ({ nr: voll(x.vor, x.nr), typ: x.typ || '', anz: x.anz, a: x.a, sicher: true, seiten: [...x.seiten] }))
  };
}

// ---------- Seite ----------
let zuletzt = null; // { id, erg }
const GR = [['bauteile', 'bauteil', 'Bauteile', x => x.bmk, x => x.name + (x.artikel ? ` · ${x.artikel}` : '') + (x.menge > 1 ? ` · ${x.menge} Stk` : '')], ['klemmen', 'klemme', 'Klemmen', x => `${x.leiste}:${x.nr}`, x => x.sicher ? '' : 'unsicher, bitte im Plan nachsehen'], ['kabel', 'kabel', 'Kabel', x => x.nr, x => [x.typ, x.anz && `${x.anz} × ${String(x.a).replace('.', ',')} mm²`].filter(Boolean).join(' ')]];
export async function auslesenSeite(id) {
  const [d, p, kn] = await Promise.all([db.hole('dateien', id), db.alle('projekte'), db.alle('knoten')]); if (!d) return null;
  const sch = kn.filter(k => k.art === 'schrank' && !p.find(x => x.id === k.projektId)?.fertig).sort((a, b) => (b.projektId === d.projektId) - (a.projektId === d.projektId) || b.geaendert - a.geaendert);
  return { titel: 'Schaltplan auslesen', unter: d.name, zurueck: '#/schrankbau' + (d.ordner ? '/' + d.ordner : ''), html: h`<div id="lese" aria-live="polite"><p class="karte">Der Schaltplan wird gelesen …</p></div>`, async nach(el) {
    const aus = el.querySelector('#lese'); let erg;
    try { if (zuletzt?.id !== id) zuletzt = { id, erg: null, texte: 0 }; if (!zuletzt.erg) { const s = await liesPdf(d.blob, (n, m) => { const q = aus.querySelector('p'); if (q) q.textContent = `Seite ${n} von ${m} wird gelesen …`; }); zuletzt.texte = s.reduce((a, x) => a + x.texte.length, 0); zuletzt.erg = erkenne(s); } erg = zuletzt.erg; }
    catch (x) { zuletzt = null; if (!(x instanceof PdfFehler)) console.error(x); aus.innerHTML = leer(x instanceof PdfFehler ? x.message : 'Dieses PDF konnte die App nicht lesen. Der Plan selbst ist gespeichert.').s; return; }
    if (!aus.isConnected) return; const n = GR.reduce((s, g) => s + erg[g[0]].length, 0);
    if (!n) { aus.innerHTML = leer(zuletzt.texte ? 'Im Plan steht Text, aber die App hat keine Kennzeichen wie -K1 oder -X1:5 gefunden.' : 'In diesem PDF ist kein lesbarer Text. Es ist vermutlich eingescannt oder als Zeichnung gespeichert. Am besten das PDF direkt aus dem Zeichenprogramm verwenden.').s; return; }
    aus.innerHTML = h`<form id="uebernahme"><p class="hinweis"><b>Bitte kurz durchsehen.</b> Die App erkennt Kennzeichen im Text. Sie kann etwas übersehen oder falsch zuordnen. „Vermutet“ heißt: nur nach dem Kennbuchstaben benannt.</p>
      <section class="karte"><h2>Wohin?</h2><div class="felder"><div class="feld"><label for="ziel">Schaltschrank</label><select id="ziel" name="ziel">${sch.map(s => h`<option value="${s.id}">${p.find(x => x.id === s.projektId)?.name}: ${knotenName(s)}</option>`)}<option value="">Neues Projekt mit neuem Schrank</option></select></div><div class="feld" id="neuProjekt" ${sch.length ? 'hidden' : ''}><label for="pname">Name des Projekts</label><input id="pname" name="pname" value="${d.name.replace(/\.pdf$/i, '')}" maxlength="120"></div></div></section>
      ${GR.map(([k, , titel, name, info]) => erg[k].length ? h`<details class="karte" open><summary>${titel}: ${erg[k].length}</summary><button type="button" class="k3" data-alle="${k}">Alle an / aus</button><div class="fund">${erg[k].map((x, i) => h`<label class="check"><input type="checkbox" name="${k}" value="${i}" ${x.sicher ? 'checked' : ''}><span><b>${name(x)}</b><small>${[info(x), 'Seite ' + x.seiten.slice(0, 4).join(', ') + (x.seiten.length > 4 ? ' …' : '')].filter(Boolean).join(' · ')}</small></span></label>`)}</div></details>` : '')}
      <div class="unten"><button type="submit" class="k1" id="nimm"></button></div></form>`.s;
    const form = aus.querySelector('form'), knopf = aus.querySelector('#nimm'), zaehl = () => { const z = form.querySelectorAll('.fund input:checked').length; knopf.textContent = z === 1 ? '1 Eintrag übernehmen' : `${z} Einträge übernehmen`; knopf.disabled = !z; };
    form.onchange = e => { if (e.target.id === 'ziel') aus.querySelector('#neuProjekt').hidden = !!e.target.value; zaehl(); };
    form.onclick = e => { const k = e.target.closest('[data-alle]')?.dataset.alle; if (!k) return; const l = [...form.querySelectorAll(`[name=${k}]`)], an = !l.every(x => x.checked); l.forEach(x => { x.checked = an; }); zaehl(); };
    form.onsubmit = async e => { e.preventDefault(); if (knopf.disabled) return; knopf.disabled = true;
      try { const wahl = Object.fromEntries(GR.map(([k]) => [k, [...form.querySelectorAll(`[name=${k}]:checked`)].map(x => erg[k][Number(x.value)])])); const r = await uebernimm(d, wahl, form.elements.ziel.value, form.elements.pname.value.trim()); meldung(`${r.neu} übernommen${r.da ? `, ${r.da} gab es schon` : ''}`); geh(`#/s/${r.schrank}/${wahl.bauteile.length ? 'bauteil' : wahl.klemmen.length ? 'klemme' : 'kabel'}`); }
      catch (x) { knopf.disabled = false; meldung('Übernehmen fehlgeschlagen: ' + x.message, true); } };
    zaehl();
  } };
}
// Schreibt die gewählten Funde in den Schaltschrank. Was es dort schon gibt, bleibt unverändert.
export async function uebernimm(datei, wahl, schrankId, projektName) {
  let s = schrankId && await db.hole('knoten', schrankId);
  if (!s) { const p = await db.speichere('projekte', { name: projektName || 'Neues Projekt' }); s = await db.speichere('knoten', { projektId: p.id, elternId: '', art: 'schrank', name: 'Schaltschrank' }); }
  const da = await db.wo('eintraege', 'projektId', s.projektId), basis = { projektId: s.projektId, knotenId: s.id }, liste = []; let schon = 0;
  for (const [k, art] of GR) { const vor = new Set(da.filter(e => e.art === art && e.knotenId === s.id).map(e => art === 'bauteil' ? e.bmk : LISTEN[art].titel(e)));
    for (const x of wahl[k] || []) { const id = art === 'bauteil' ? x.bmk : LISTEN[art].titel(x); if (vor.has(id)) { schon++; continue; } vor.add(id); const { sicher, seiten, vermutet, ...rest } = x; const e = { ...rest, ...basis, art }; if (art === 'klemme') Object.assign(e, { innen: '', aussen: '', typ: '' }); if (art === 'kabel') { Object.assign(e, { von: '', nach: '' }); if (e.anz > 1 && e.anz <= 200) e.adern = Array.from({ length: e.anz }, (_, i) => ({ nr: String(i + 1), von: '', nach: '' })); } liste.push(e); } }
  if (liste.length) await db.speichere('eintraege', liste); if (!datei.projektId) await db.speichere('dateien', { ...datei, projektId: s.projektId });
  return { neu: liste.length, da: schon, schrank: s.id };
}
export const aktionen = { async planLesen({ id }) { geh(`#/auslesen/${id}`); } };
