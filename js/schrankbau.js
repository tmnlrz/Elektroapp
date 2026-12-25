// Schaltschrankbau: Schaltpläne in eigenen Ordnern, auch ohne Projekt.
// Ein Schaltplan ist ein Eintrag in 'dateien' mit plan: true und (freiwillig) ordner: Ordner-Kennung.
import * as db from './db.js';
import { h, icon, dialog, frage, meldung, leer, groesse } from './ui.js';
import { geh, neu, vergl, knotenName } from './kern.js';
import { dateienSpeichern } from './projekt.js';
import { datum } from './diagnose.js';

export const ordnerListe = async () => { const l = await db.einstellung('planordner'); return (Array.isArray(l) ? l : []).filter(o => o && typeof o.id === 'string' && typeof o.name === 'string').sort((a, b) => vergl(a.name, b.name)); };
const imOrdner = (p, id, ordner) => id ? p.ordner === id : !ordner.some(o => o.id === p.ordner);

export const planZeilen = (l, projekte, knapp) => h`<ul class="zeilen dateien">${l.map(d => h`<li><button class="vorschau" data-a="dateiAuf" data-id="${d.id}"><span class="typ">${d.mime === 'application/pdf' ? 'PDF' : d.mime.startsWith('image/') ? 'BILD' : 'DATEI'}</span><span><b>${d.name}</b><small>${[projekte.find(p => p.id === d.projektId)?.name, groesse(d.groesse), datum(d.erstellt)].filter(Boolean).join(' · ')}</small></span></button>${knapp ? '' : h`${d.mime === 'application/pdf' ? h`<button class="nurIcon" data-a="planLesen" data-id="${d.id}" aria-label="${d.name} auslesen">${icon('lesen')}</button>` : ''}<button class="nurIcon" data-a="planAendern" data-id="${d.id}" aria-label="${d.name} ändern">${icon('stift')}</button>`}</li>`)}</ul>`;
export const planKnopf = (ordner = '', klasse = 'k1') => h`<label class="${klasse} datei">${icon('plus')}Schaltplan hinzufügen<input type="file" class="planwahl" data-ordner="${ordner}" multiple accept=".pdf,image/*,application/pdf"></label>`;
export function planHandler(el) {
  for (const i of el.querySelectorAll('.planwahl')) i.onchange = () => { const l = [...i.files]; i.value = ''; if (l.length) dateienSpeichern(l, { projektId: '', plan: true, ordner: i.dataset.ordner || '' }, 'Schaltplan', 'Schaltpläne', n => { const pdf = n.filter(d => d.mime === 'application/pdf'); if (pdf.length !== 1) return false; geh(`#/auslesen/${pdf[0].id}`); return true; }); };
}

export async function schrankbauSeite(oid) {
  const [da, p, ordner, kn] = await Promise.all([db.alle('dateien'), db.alle('projekte'), ordnerListe(), db.alle('knoten')]), o = oid && ordner.find(x => x.id === oid);
  if (oid && !o) return null;
  const plaene = da.filter(d => d.plan), hier = plaene.filter(d => imOrdner(d, oid, ordner)).sort((a, b) => b.erstellt - a.erstellt), n = id => plaene.filter(d => d.ordner === id).length;
  if (o) return { titel: o.name, unter: 'Schaltschrankbau', zurueck: '#/schrankbau', nach: planHandler, html: h`<div class="knopfreihe links">${planKnopf(o.id)}</div>${hier.length ? planZeilen(hier, p) : leer('In diesem Ordner ist noch kein Schaltplan. Du kannst PDFs oder Fotos hineintun.')}
      <div class="knopfreihe links"><button class="k3" data-a="ordner" data-id="${o.id}">${icon('stift')}Ordner umbenennen</button><button class="kWeg" data-a="ordnerWeg" data-id="${o.id}">${icon('weg')}Ordner löschen</button></div>` };
  const sch = kn.filter(k => k.art === 'schrank' && !p.find(x => x.id === k.projektId)?.fertig).sort((a, b) => b.geaendert - a.geaendert), kr = id => kn.filter(k => k.art === 'kreis' && k.elternId === id).length;
  return { titel: 'Schaltschrankbau', unter: 'Schaltpläne, Projekte, Schaltschränke', nach: planHandler, html: h`<div class="knopfreihe links">${planKnopf()}<button class="k2" data-a="ordner">${icon('projekte')}Neuer Ordner</button></div>
    ${ordner.length ? h`<h2>Ordner</h2><div class="kacheln ordner">${ordner.map(x => h`<a class="kachel quer" href="#/schrankbau/${x.id}">${icon('projekte')}<span><b>${x.name}</b><small>${n(x.id) === 1 ? '1 Schaltplan' : `${n(x.id)} Schaltpläne`}</small></span></a>`)}</div>` : ''}
    ${hier.length ? h`<h2>${ordner.length ? 'Ohne Ordner' : 'Schaltpläne'}</h2>${planZeilen(hier, p)}` : ordner.length ? '' : leer('Hier kommen deine Schaltpläne hinein. Leg zuerst einen Ordner an, zum Beispiel für eine Maschine, oder füg gleich ein PDF hinzu. Die App liest Klemmen, Bauteile und Kabel daraus aus.')}
    <h2>Projekte und Schaltschränke</h2><a class="suchknopf" href="#/suche">${icon('suche')}Alles durchsuchen …</a><div class="kacheln ordner"><a class="kachel quer" href="#/projekte">${icon('projekte')}<span><b>Alle Projekte</b><small>${p.filter(x => !x.fertig).length} in Arbeit, ${p.filter(x => x.fertig).length} fertig</small></span></a></div>${sch.length ? h`<div class="kacheln ordner folge">${sch.map(s => h`<a class="kachel quer" href="#/s/${s.id}">${icon('schrank')}<span><b>${knotenName(s)}</b><small>${p.find(x => x.id === s.projektId)?.name} · ${kr(s.id) === 1 ? '1 Stromkreis' : `${kr(s.id)} Stromkreise`}</small></span></a>`)}</div>` : h`<p class="leise">Noch keiner angelegt. Schaltschränke legst du in einem Projekt an.</p>`}
    <h2>Prüfen</h2><a class="kachel quer" href="#/protokolle">${icon('ok')}<span><b>Prüfprotokoll Schaltschrank</b><small>ausfüllen, unterschreiben, als PDF speichern</small></span></a>
    <p class="leise">Die Pläne liegen nur auf diesem Gerät. Übertragen und sichern geht unter <a href="#/mehr/daten">Daten sichern</a>.</p>` };
}

export const aktionen = {
  async ordner({ id }) {
    const l = await ordnerListe(), alt = l.find(o => o.id === id), w = await dialog({ titel: alt ? 'Ordner umbenennen' : 'Neuer Ordner', felder: [{ k: 'name', name: 'Name des Ordners', pflicht: true, wert: alt?.name }], pruefe: x => { if (l.some(o => o.id !== id && o.name.toLowerCase() === x.name.toLowerCase())) throw new Error('Diesen Ordner gibt es schon.'); } }); if (!w) return;
    const o = alt ? { ...alt, name: w.name } : { id: db.uid(), name: w.name }; await db.einstellung('planordner', [...l.filter(x => x.id !== o.id), o]); alt ? neu() : geh(`#/schrankbau/${o.id}`);
  },
  async ordnerWeg({ id }) {
    const l = await ordnerListe(), o = l.find(x => x.id === id), drin = (await db.alle('dateien')).filter(d => d.plan && d.ordner === id);
    if (!await frage(`Ordner „${o.name}“ löschen?`, drin.length ? `Die Schaltpläne darin (${drin.length}) bleiben erhalten und stehen dann ohne Ordner da.` : 'Der Ordner ist leer.', 'Ordner löschen', true)) return;
    if (drin.length) await db.speichere('dateien', drin.map(d => ({ ...d, ordner: '' }))); await db.einstellung('planordner', l.filter(x => x.id !== id)); meldung('Ordner gelöscht'); geh('#/schrankbau');
  },
  async planAendern({ id }) {
    const [d, p, l] = await Promise.all([db.hole('dateien', id), db.alle('projekte'), ordnerListe()]);
    const w = await dialog({ titel: d.plan ? 'Schaltplan' : 'Dokument', felder: [{ k: 'name', name: 'Name', pflicht: true, wert: d.name }, { k: 'plan', name: 'Ist ein Schaltplan', typ: 'check', wert: d.plan }, { k: 'ordner', name: 'Ordner im Schaltschrankbau', typ: 'select', wert: d.ordner, opt: [['', 'keiner'], ...l.map(o => [o.id, o.name])] }, { k: 'projektId', name: 'Gehört zu Projekt', typ: 'select', wert: d.projektId, opt: [['', 'keines'], ...p.map(x => [x.id, x.name])] }, { k: '_weg', name: 'Diese Datei löschen', typ: 'check' }], pruefe: x => { if (!x._weg && !x.plan && !x.projektId) throw new Error('Ein Dokument, das kein Schaltplan ist, braucht ein Projekt.'); } }); if (!w) return;
    const { _weg, ...neuD } = w; if (_weg) { if (!await frage('Datei löschen?', `„${d.name}“ wird endgültig aus der App gelöscht.`, 'Löschen', true)) return; await db.loesche('dateien', id); meldung('Gelöscht'); } else { if (neuD.projektId !== d.projektId) d.knotenId = ''; await db.speichere('dateien', { ...d, ...neuD }); } neu();
  }
};
