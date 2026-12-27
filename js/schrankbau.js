// Schaltschrankbau: Schaltpläne in eigenen Ordnern, auch ohne Projekt.
// Ein Schaltplan ist ein Eintrag in 'dateien' mit plan: true und (freiwillig) ordner: Ordner-Kennung.
import * as db from './db.js';
import { h, icon, dialog, frage, meldung, leer, groesse } from './ui.js';
import { geh, neu, vergl, knotenName } from './kern.js';
import { dateienSpeichern, listeHtml } from './projekt.js';
import { messenHtml, messenNach } from './messstellen.js';
import { reiter } from './kern.js';
import { teileAusZeichnung } from './planlesen.js';
import { fertigSpeichern } from './zeichnen.js';
import { datum } from './diagnose.js';

export const ordnerListe = async () => { const l = await db.einstellung('planordner'); return (Array.isArray(l) ? l : []).filter(o => o && typeof o.id === 'string' && typeof o.name === 'string').sort((a, b) => vergl(a.name, b.name)); };
// Schaltschrank hinter einem Ordner: fest verknüpft, sonst der einzige Schrank im Projekt eines Plans aus diesem Ordner
export function ordnerSchrank(o, plaene, kn) {
  const fest = kn.find(k => k.id === o.schrankId && k.art === 'schrank'); if (fest) return fest;
  for (const d of plaene.filter(d => d.ordner === o.id && d.projektId)) { const l = kn.filter(k => k.art === 'schrank' && k.projektId === d.projektId); if (l.length === 1) return l[0]; }
  return null;
}
export const ordnerKacheln = (l, da) => h`<div class="kacheln ordner">${l.map(o => { const n = da.filter(d => d.plan && d.ordner === o.id).length; return h`<a class="kachel quer mitFarbe f${farbeVon(o)}" href="#/schrankbau/${o.id}">${icon('projekte')}<span><b>${o.name}</b><small>${n === 1 ? '1 Schaltplan' : `${n} Schaltpläne`}</small></span></a>`; })}</div>`;
// Farbe je Ordner: gewählt oder fest aus der Kennung abgeleitet, damit sie gleich bleibt
export const FARBEN = ['Silberblau', 'Petrol', 'Kupfer', 'Violett', 'Rosé', 'Grün', 'Hellblau', 'Senf'];
export const farbeVon = o => Number.isInteger(o.farbe) && FARBEN[o.farbe] ? o.farbe : 1 + [...o.id].reduce((a, c) => a + c.charCodeAt(0), 0) % (FARBEN.length - 1);
const freieFarbe = l => { const z = FARBEN.map((_, i) => l.filter(o => farbeVon(o) === i).length); let b = 1; for (let i = 2; i < z.length; i++) if (z[i] < z[b]) b = i; return b; };
const imOrdner = (p, id, ordner) => id ? p.ordner === id : !ordner.some(o => o.id === p.ordner);

export const planZeilen = (l, projekte, knapp) => h`<ul class="zeilen dateien">${l.map(d => h`<li><button class="vorschau" data-a="dateiAuf" data-id="${d.id}"><span class="typ">${d.zeichnung ? 'PLAN' : d.mime === 'application/pdf' ? 'PDF' : d.mime.startsWith('image/') ? 'BILD' : 'DATEI'}</span><span><b>${d.name}</b><small>${[projekte.find(p => p.id === d.projektId)?.name, d.zeichnung ? `selbst gezeichnet, ${d.zeichnung.blaetter?.length || 1} ${d.zeichnung.blaetter?.length > 1 ? 'Blätter' : 'Blatt'}` : groesse(d.groesse), datum(d.zeichnung ? d.geaendert : d.erstellt)].filter(Boolean).join(' · ')}</small></span></button>${knapp ? '' : h`${d.mime === 'application/pdf' ? h`<button class="nurIcon" data-a="planLesen" data-id="${d.id}" aria-label="${d.name} auslesen">${icon('lesen')}</button>` : ''}<button class="nurIcon" data-a="planAendern" data-id="${d.id}" aria-label="${d.name} ändern">${icon('stift')}</button><button class="nurIcon" data-a="planWeg" data-id="${d.id}" aria-label="${d.name} löschen">${icon('weg')}</button>`}</li>`)}</ul>`;
export const planKnopf = (ordner = '', klasse = 'k1') => h`<label class="${klasse} datei">${icon('plus')}Schaltplan hinzufügen<input type="file" class="planwahl" data-ordner="${ordner}" multiple accept=".pdf,image/*,application/pdf"></label>`;
export const zeichenKnopf = (ordner = '') => h`<button class="k2" data-a="zeichnungNeu" data-ordner="${ordner}">${icon('stift')}Schaltplan selber zeichnen</button>`;
export function planHandler(el) {
  for (const i of el.querySelectorAll('.planwahl')) i.onchange = async () => {
    const l = [...i.files]; i.value = ''; if (!l.length) return; const ordner = i.dataset.ordner || await fragOrdner(l[0].name); if (!ordner) return;
    dateienSpeichern(l, { projektId: '', plan: true, ordner }, 'Schaltplan', 'Schaltpläne', n => { const pdf = n.filter(d => d.mime === 'application/pdf'); if (!n.length) return false; geh(pdf.length === 1 ? `#/auslesen/${pdf[0].id}` : `#/schrankbau/${ordner}`); return true; });
  };
}
// Ein Schaltplan liegt immer in einem Ordner: vorhandenen wählen oder gleich einen neuen anlegen
export async function fragOrdner(datei, ok = 'Hinzufügen') {
  const l = await ordnerListe(), vor = datei.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/^schaltplan[\s_-]+/i, '').replace(/_/g, ' ').trim();
  const w = await dialog({ titel: 'In welchen Ordner?', ok, felder: [...(l.length ? [{ k: 'ordner', name: 'Ordner', typ: 'select', opt: [['', 'Neuer Ordner'], ...l.map(o => [o.id, o.name])] }] : []), { k: 'name', name: l.length ? 'Name (nur bei neuem Ordner)' : 'Name des Ordners', wert: vor }], pruefe: x => { if (x.ordner) return; if (!x.name) throw new Error('Bitte einen Namen für den Ordner eingeben.'); if (l.some(o => o.name.toLowerCase() === x.name.toLowerCase())) throw new Error('Diesen Ordner gibt es schon. Bitte oben auswählen.'); } }); if (!w) return null;
  if (w.ordner) return w.ordner; const o = { id: db.uid(), name: w.name, farbe: freieFarbe(l) }; await db.einstellung('planordner', [...l, o]); return o.id;
}
// Inhalt eines Ordners: Schaltplan, darunter Messstellen, Bauteile, Klemmen und Kabel
async function ordnerSeite(o, hier, p, plaene, kn, tab, modus) {
  const s = ordnerSchrank(o, plaene, kn), ei = s ? (await db.wo('eintraege', 'projektId', s.projektId)).filter(e => e.knotenId === s.id) : [], n = a => ei.filter(e => e.art === a).length, pdf = hier.find(d => d.mime === 'application/pdf' || d.zeichnung), gibt = ['bauteil', 'klemme', 'kabel'].some(n);
  tab = ['bauteil', 'klemme', 'kabel'].includes(tab) ? tab : 'messen'; const basis = `#/schrankbau/${o.id}`;
  return { titel: o.name, unter: 'Schaltschrankbau › Ordner', farbe: farbeVon(o), zurueck: '#/schrankbau', nach(el) { planHandler(el); if (s) messenNach(el, s.id); }, html: h`${hier.length ? planZeilen(hier, []) : leer('In diesem Ordner ist noch kein Schaltplan. Du kannst PDFs oder Fotos hineintun.')}
    <div class="knopfreihe links">${pdf ? h`<button class="${gibt ? 'k1' : 'k2'}" data-a="${pdf.zeichnung ? 'zeichnungPdf' : 'dateiAuf'}" data-id="${pdf.id}">${icon('datei')}Schaltplan als PDF öffnen</button>` : ''}${pdf?.zeichnung ? h`<a class="k2" href="#/zeichnen/${pdf.id}">${icon('stift')}Weiterzeichnen</a>` : ''}${!gibt && pdf && !pdf.zeichnung ? h`<a class="k1" href="#/auslesen/${pdf.id}">${icon('lesen')}Schaltplan auslesen</a>` : ''}${planKnopf(o.id, hier.length ? 'k2' : 'k1')}${zeichenKnopf(o.id)}</div>
    ${gibt ? h`${reiter(basis, [['messen', 'Messpunkte'], ['bauteil', 'Stückliste', n('bauteil')], ['klemme', 'Klemmen', n('klemme')], ['kabel', 'Kabel', n('kabel')]], tab)}${tab === 'messen' ? messenHtml(s, ei, hier, modus, basis + '/messen') : listeHtml(tab, ei, kn, s.projektId, s.id)}` : pdf?.zeichnung ? h`<p class="leise">Sobald du Bauteile zeichnest, erscheinen hier von selbst die Messpunkte.</p>` : pdf ? h`<p class="leise">Beim Auslesen sucht die App Bauteile, Klemmen und Messpunkte aus dem Plan heraus. Sie erscheinen dann hier.</p>` : ''}
    <div class="knopfreihe links">${s ? h`<a class="k3" href="#/s/${s.id}">${icon('schrank')}Stromkreise und Prüfprotokoll</a>` : ''}<button class="k3" data-a="ordner" data-id="${o.id}">${icon('stift')}Name und Farbe</button><button class="kWeg" data-a="ordnerWeg" data-id="${o.id}">${icon('weg')}Ordner löschen</button></div>` };
}

export async function schrankbauSeite(oid, tab, modus) {
  await fertigSpeichern(); if (oid) for (const d of (await db.alle('dateien')).filter(x => x.ordner === oid && x.plan && x.zeichnung?.blaetter)) await teileAusZeichnung(d);
  const [da, p, ordner, kn] = await Promise.all([db.alle('dateien'), db.alle('projekte'), ordnerListe(), db.alle('knoten')]), o = oid && ordner.find(x => x.id === oid);
  if (oid && !o) return null;
  const plaene = da.filter(d => d.plan), hier = plaene.filter(d => imOrdner(d, oid, ordner)).sort((a, b) => b.erstellt - a.erstellt);
  if (o) return ordnerSeite(o, hier, p, plaene, kn, tab, modus);
  const verknuepft = new Set(ordner.map(x => ordnerSchrank(x, plaene, kn)?.id)), sch = kn.filter(k => k.art === 'schrank' && !verknuepft.has(k.id) && !p.find(x => x.id === k.projektId)?.fertig).sort((a, b) => b.geaendert - a.geaendert), frei = p.filter(x => !ordner.some(q => q.id === x.ordner)), kr = id => kn.filter(k => k.art === 'kreis' && k.elternId === id).length;
  return { titel: 'Schaltschrankbau', unter: 'Schaltpläne, Projekte, Schaltschränke', nach: planHandler, html: h`<div class="knopfreihe links">${planKnopf()}<button class="k2" data-a="ordner">${icon('projekte')}Neuer Ordner</button>${zeichenKnopf()}</div>
    ${ordner.length ? h`<h2>Ordner</h2>${ordnerKacheln(ordner, da)}` : ''}
    ${hier.length ? h`<h2>${ordner.length ? 'Ohne Ordner' : 'Schaltpläne'}</h2>${planZeilen(hier, p)}` : ordner.length ? '' : leer('Hier kommen deine Schaltpläne hinein. Leg zuerst einen Ordner an, zum Beispiel für eine Maschine, oder füg gleich ein PDF hinzu. Die App liest Klemmen, Bauteile und Kabel daraus aus.')}
    <h2>Projekte und Schaltschränke</h2><a class="suchknopf" href="#/suche">${icon('suche')}Alles durchsuchen …</a><div class="kacheln ordner"><a class="kachel quer" href="#/projekte">${icon('projekte')}<span><b>Alle Projekte</b><small>${frei.filter(x => !x.fertig).length} in Arbeit, ${frei.filter(x => x.fertig).length} fertig</small></span></a></div>${sch.length ? h`<div class="kacheln ordner folge">${sch.map(s => h`<a class="kachel quer" href="#/s/${s.id}">${icon('schrank')}<span><b>${knotenName(s)}</b><small>${p.find(x => x.id === s.projektId)?.name} · ${kr(s.id) === 1 ? '1 Stromkreis' : `${kr(s.id)} Stromkreise`}</small></span></a>`)}</div>` : h`<p class="leise">Schaltschränke ohne Schaltplan-Ordner legst du in einem Projekt an.</p>`}
    <h2>Prüfen</h2><a class="kachel quer" href="#/protokolle">${icon('ok')}<span><b>Prüfprotokoll Schaltschrank</b><small>ausfüllen, unterschreiben, als PDF speichern</small></span></a>
    <p class="leise">Dieselben Pläne auf Handy und PC? Das geht unter <a href="#/mehr/abgleich">Handy und PC abgleichen</a>.</p>` };
}

export const aktionen = {
  async ordner({ id }) {
    const l = await ordnerListe(), alt = l.find(o => o.id === id), w = await dialog({ titel: alt ? 'Ordner ändern' : 'Neuer Ordner', felder: [{ k: 'name', name: 'Name des Ordners', pflicht: true, wert: alt?.name }, { k: 'farbe', name: 'Farbe', typ: 'select', wert: alt ? farbeVon(alt) : freieFarbe(l), opt: FARBEN.map((n, i) => [i, n]) }], pruefe: x => { if (l.some(o => o.id !== id && o.name.toLowerCase() === x.name.toLowerCase())) throw new Error('Diesen Ordner gibt es schon.'); } }); if (!w) return;
    const o = { ...(alt || { id: db.uid() }), name: w.name, farbe: Number(w.farbe) }; await db.einstellung('planordner', [...l.filter(x => x.id !== o.id), o]);
    if (alt) { const eigen = (await db.alle('projekte')).filter(x => x.ordner === id); for (const x of eigen) await db.speichere('projekte', { ...x, name: o.name }); const s = o.schrankId && await db.hole('knoten', o.schrankId); if (s && eigen.some(x => x.id === s.projektId)) await db.speichere('knoten', { ...s, name: o.name }); }
    alt ? neu() : geh(`#/schrankbau/${o.id}`);
  },
  async ordnerWeg({ id }) {
    const l = await ordnerListe(), o = l.find(x => x.id === id), drin = (await db.alle('dateien')).filter(d => d.plan && d.ordner === id);
    if (!await frage(`Ordner „${o.name}“ löschen?`, drin.length ? `Die Schaltpläne darin (${drin.length}) bleiben erhalten und stehen dann ohne Ordner da. Ausgelesene Bauteile und Messwerte findest du danach unter „Alle Projekte“.` : 'Der Ordner ist leer.', 'Ordner löschen', true)) return;
    if (drin.length) await db.speichere('dateien', drin.map(d => ({ ...d, ordner: '' }))); await db.einstellung('planordner', l.filter(x => x.id !== id)); meldung('Ordner gelöscht'); geh('#/schrankbau');
  },
  // Schaltplan löschen. Was daraus ausgelesen wurde, geht nur auf ausdrücklichen Wunsch mit.
  async planWeg({ id }) {
    const [d, da, kn, l] = await Promise.all([db.hole('dateien', id), db.alle('dateien'), db.alle('knoten'), ordnerListe()]); if (!d) return; const o = l.find(x => x.id === d.ordner), plaene = da.filter(x => x.plan), s = o && ordnerSchrank(o, plaene, kn), allein = !plaene.some(x => x.id !== id && x.ordner === d.ordner);
    const dazu = s && allein ? (await db.wo('eintraege', 'projektId', s.projektId)).filter(e => e.knotenId === s.id && ['bauteil', 'klemme', 'kabel', 'messwert'].includes(e.art)) : [], w = dazu.filter(e => e.art === 'messwert').length;
    const x = await dialog({ titel: 'Schaltplan löschen?', ok: 'Löschen', gefahr: true, inhalt: h`<p>„${d.name}“ wird endgültig gelöscht, auch auf verbundenen Geräten.</p>`, felder: dazu.length ? [{ k: 'alles', name: `Auch die Bauteile, Klemmen und Messwerte in diesem Ordner löschen (${dazu.length - w} Einträge, ${w} ${w === 1 ? 'Messwert' : 'Messwerte'})`, typ: 'check' }] : [] }); if (!x) return;
    if (x.alles) for (const e of dazu) await db.loesche('eintraege', e.id);
    // Die Verknüpfung zum Schaltschrank festhalten, sonst fände der Ordner seine Bauteile ohne Plan nicht mehr
    else if (s && o.schrankId !== s.id) await db.einstellung('planordner', l.map(q => q.id === o.id ? { ...q, schrankId: s.id } : q));
    await db.loesche('dateien', id); meldung('Schaltplan gelöscht'); /^#\/(zeichnen|auslesen)/.test(location.hash) ? geh(o ? `#/schrankbau/${o.id}` : '#/schrankbau') : neu();
  },
  async planAendern({ id }) {
    const [d, p, l] = await Promise.all([db.hole('dateien', id), db.alle('projekte'), ordnerListe()]);
    const w = await dialog({ titel: d.plan ? 'Schaltplan' : 'Dokument', felder: [{ k: 'name', name: 'Name', pflicht: true, wert: d.name }, { k: 'plan', name: 'Ist ein Schaltplan', typ: 'check', wert: d.plan }, { k: 'ordner', name: 'Ordner im Schaltschrankbau', typ: 'select', wert: d.ordner, opt: [['', 'keiner'], ...l.map(o => [o.id, o.name])] }, { k: 'projektId', name: 'Gehört zu Projekt', typ: 'select', wert: d.projektId, opt: [['', 'keines'], ...p.map(x => [x.id, x.name])] }, { k: '_weg', name: 'Diese Datei löschen', typ: 'check' }], pruefe: x => { if (!x._weg && !x.plan && !x.projektId) throw new Error('Ein Dokument, das kein Schaltplan ist, braucht ein Projekt.'); } }); if (!w) return;
    const { _weg, ...neuD } = w; if (_weg) { if (!await frage('Datei löschen?', `„${d.name}“ wird endgültig aus der App gelöscht.`, 'Löschen', true)) return; await db.loesche('dateien', id); meldung('Gelöscht'); } else { if (neuD.projektId !== d.projektId) d.knotenId = ''; await db.speichere('dateien', { ...d, ...neuD }); } neu();
  }
};
