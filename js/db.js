// Lokaler Speicher (IndexedDB). Alle Zugriffe laufen über diese Datei,
// damit später eine Synchronisierung dahinter gebaut werden kann.
import { MESSARTEN } from './messarten.js';

export const STORES = ['projekte', 'knoten', 'eintraege', 'messungen', 'notizen', 'dateien', 'einstellungen'];
const INDEX = { knoten: ['projektId'], eintraege: ['projektId'], messungen: ['projektId', 'kreisId'], notizen: ['projektId'], dateien: ['projektId'] };
const FORMAT = 'elektro-app', VERSION = 1;
let dbName = 'elektro-app', dbP = null;

export function nutzeDatenbank(name) { dbName = name; dbP = null; } // nur für Tests
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

function oeffne() {
  return dbP ||= new Promise((ok, no) => {
    const r = indexedDB.open(dbName, VERSION);
    r.onupgradeneeded = () => { for (const s of STORES) { const o = r.result.createObjectStore(s, { keyPath: 'id' }); for (const i of INDEX[s] || []) o.createIndex(i, i); } };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbP = null; }; r.result.onclose = () => { dbP = null; }; ok(r.result); };
    r.onerror = () => { dbP = null; no(r.error); };
  });
}
async function tx(stores, modus, fn) {
  const db = await oeffne();
  return new Promise((ok, no) => {
    const t = db.transaction(stores, modus); let req;
    t.oncomplete = () => ok(req instanceof IDBRequest ? req.result : undefined);
    t.onerror = t.onabort = () => no(t.error || new Error('Speichern abgebrochen'));
    try { req = fn(t); } catch (e) { try { t.abort(); } catch { /* schon beendet */ } no(e); }
  });
}
export const hole = (s, id) => tx([s], 'readonly', t => t.objectStore(s).get(id));
export const alle = s => tx([s], 'readonly', t => t.objectStore(s).getAll());
export const wo = (s, index, wert) => tx([s], 'readonly', t => t.objectStore(s).index(index).getAll(wert));

export async function speichere(s, daten) {
  const liste = Array.isArray(daten) ? daten : [daten], jetzt = Date.now();
  for (const d of liste) { d.id ||= uid(); d.erstellt ||= jetzt; d.geaendert = jetzt; }
  const pids = [...new Set(liste.map(d => d.projektId).filter(Boolean))];
  await tx(pids.length ? [s, 'projekte'] : [s], 'readwrite', t => {
    for (const d of liste) t.objectStore(s).put(d);
    // Projekt rutscht dadurch auf der Startseite nach oben
    for (const p of pids) { const o = t.objectStore('projekte'), r = o.get(p); r.onsuccess = () => { if (r.result) { r.result.geaendert = jetzt; o.put(r.result); } }; }
  });
  return daten;
}
export const loesche = (s, id) => tx([s], 'readwrite', t => { t.objectStore(s).delete(id); });

export async function loescheProjekt(id) {
  const stores = Object.keys(INDEX);
  const weg = await Promise.all(stores.map(async s => [s, (await wo(s, 'projektId', id)).map(x => x.id)]));
  await tx(['projekte', ...stores], 'readwrite', t => { t.objectStore('projekte').delete(id); for (const [s, ids] of weg) for (const i of ids) t.objectStore(s).delete(i); });
}
export function nachfahren(knoten, id) {
  const r = new Set([id]); let n;
  do { n = r.size; for (const k of knoten) if (r.has(k.elternId)) r.add(k.id); } while (r.size > n);
  return r;
}
export async function loescheKnoten(k) {
  const [kn, ei, me, no, da] = await Promise.all(['knoten', 'eintraege', 'messungen', 'notizen', 'dateien'].map(s => wo(s, 'projektId', k.projektId)));
  const ids = nachfahren(kn, k.id);
  await tx(['knoten', 'eintraege', 'messungen', 'notizen', 'dateien'], 'readwrite', t => {
    for (const i of ids) t.objectStore('knoten').delete(i);
    for (const e of ei) if (ids.has(e.knotenId)) t.objectStore('eintraege').delete(e.id);
    for (const m of me) if (ids.has(m.kreisId)) t.objectStore('messungen').delete(m.id);
    // Notizen und Dokumente bleiben beim Projekt erhalten
    for (const [s, l] of [['notizen', no], ['dateien', da]]) for (const x of l) if (ids.has(x.knotenId)) t.objectStore(s).put({ ...x, knotenId: '' });
  });
}

export async function einstellung(id, wert) {
  if (wert === undefined) return (await hole('einstellungen', id))?.wert;
  await speichere('einstellungen', { id, wert });
}

// ---------- Export / Import ----------
const zuB64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
function vonB64(s, mime) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: mime }); }

export async function exportiere() {
  const d = {};
  for (const s of STORES) d[s] = await alle(s);
  d.einstellungen = d.einstellungen.filter(e => e.id !== 'letzteSicherung');
  const dateien = [];
  for (const { blob, ...x } of d.dateien) dateien.push({ ...x, b64: await zuB64(blob) });
  d.dateien = dateien;
  return new Blob([JSON.stringify({ format: FORMAT, version: VERSION, erstellt: new Date().toISOString(), daten: d })], { type: 'application/json' });
}

const istObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
export function pruefeImport(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('Die Datei ist keine gültige Sicherung (nicht lesbar).'); }
  if (!istObj(j) || j.format !== FORMAT || !istObj(j.daten)) throw new Error('Das ist keine Sicherung der Elektro-App.');
  if (!(j.version <= VERSION)) throw new Error('Die Sicherung stammt aus einer neueren App-Version. Bitte zuerst die App aktualisieren.');
  const d = {}; let ausgelassen = 0;
  const filter = (l, f) => l.filter(x => { const ok = f(x); if (!ok) ausgelassen++; return ok; });
  for (const s of STORES) {
    if (j.daten[s] !== undefined && !Array.isArray(j.daten[s])) throw new Error(`Die Sicherung ist beschädigt (Bereich ${s}).`);
    d[s] = filter(j.daten[s] || [], x => istObj(x) && typeof x.id === 'string' && x.id !== '');
  }
  const pids = new Set(d.projekte.map(p => p.id)), kids = new Set(d.knoten.map(k => k.id));
  for (const s of Object.keys(INDEX)) d[s] = filter(d[s], x => pids.has(x.projektId) || (s === 'dateien' && x.plan === true && !x.projektId));
  d.messungen = filter(d.messungen, m => MESSARTEN[m.typ] && kids.has(m.kreisId) && Number.isFinite(m.ts));
  for (const m of d.messungen) {
    m.extra = istObj(m.extra) ? m.extra : {};
    m.werte = Object.fromEntries(Object.entries(istObj(m.werte) ? m.werte : {}).filter(([, w]) => istObj(w) && (w.op === 'OL' || Number.isFinite(w.v))));
  }
  try { d.dateien = d.dateien.map(({ b64, ...x }) => ({ ...x, blob: vonB64(b64, typeof x.mime === 'string' ? x.mime : '') })); }
  catch { throw new Error('Die Sicherung ist beschädigt (ein Dokument lässt sich nicht lesen).'); }
  return { daten: d, ausgelassen, erstellt: j.erstellt };
}
// 'ersetzen' = alles löschen und einspielen, 'ergaenzen' = je Eintrag gewinnt der neuere Stand
export async function importiere(d, modus) {
  await tx(STORES, 'readwrite', t => {
    for (const s of STORES) {
      const o = t.objectStore(s);
      if (modus === 'ersetzen') { o.clear(); for (const x of d[s]) o.put(x); }
      else for (const x of d[s]) { const r = o.get(x.id); r.onsuccess = () => { if (!r.result || (x.geaendert || 0) > (r.result.geaendert || 0)) o.put(x); }; }
    }
  });
}
