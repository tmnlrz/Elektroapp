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

// 'stand' = Zeitpunkt der letzten echten Änderung, danach entscheidet der Abgleich. 'geaendert' rutscht bei Projekten auch mit.
export const beiAenderung = { fn: null };
const std = x => x?.stand || x?.geaendert || 0, WEG = 'weg:', NUR_HIER = id => id === 'letzteSicherung' || id.startsWith(WEG);
// Der Vermerk ist nie älter als der gelöschte Stand. Sonst käme Gelöschtes zurück, wenn die Uhr des anderen Geräts vorgeht.
const vermerke = (t, s, liste) => { const jetzt = Date.now(); for (const x of liste) t.objectStore('einstellungen').put({ id: `${WEG}${s}:${x.id}`, wert: Math.max(jetzt, std(x)) }); };
export async function speichere(s, daten) {
  const liste = Array.isArray(daten) ? daten : [daten], jetzt = Date.now();
  for (const d of liste) { d.stand = Math.max(jetzt, std(d) + 1); d.id ||= uid(); d.erstellt ||= jetzt; d.geaendert = jetzt; }
  const pids = [...new Set(liste.map(d => d.projektId).filter(Boolean))];
  await tx(pids.length ? [s, 'projekte'] : [s], 'readwrite', t => {
    for (const d of liste) t.objectStore(s).put(d);
    // Projekt rutscht dadurch auf der Startseite nach oben
    for (const p of pids) { const o = t.objectStore('projekte'), r = o.get(p); r.onsuccess = () => { if (r.result) { r.result.stand = std(r.result); r.result.geaendert = jetzt; o.put(r.result); } }; }
  });
  if (s !== 'einstellungen' || liste.some(d => !NUR_HIER(d.id))) beiAenderung.fn?.();
  return daten;
}
export const loesche = async (s, id) => { await tx([...new Set([s, 'einstellungen'])], 'readwrite', t => { const o = t.objectStore(s), r = o.get(id); r.onsuccess = () => { o.delete(id); vermerke(t, s, [r.result || { id }]); }; }); beiAenderung.fn?.(); };

export async function loescheProjekt(id) {
  const stores = Object.keys(INDEX);
  const weg = await Promise.all(stores.map(async s => [s, await wo(s, 'projektId', id)])), p = await hole('projekte', id) || { id };
  await tx(['projekte', 'einstellungen', ...stores], 'readwrite', t => { t.objectStore('projekte').delete(id); vermerke(t, 'projekte', [p]); for (const [s, l] of weg) { for (const x of l) t.objectStore(s).delete(x.id); vermerke(t, s, l); } });
  beiAenderung.fn?.();
}
export function nachfahren(knoten, id) {
  const r = new Set([id]); let n;
  do { n = r.size; for (const k of knoten) if (r.has(k.elternId)) r.add(k.id); } while (r.size > n);
  return r;
}
export async function loescheKnoten(k) {
  const [kn, ei, me, no, da] = await Promise.all(['knoten', 'eintraege', 'messungen', 'notizen', 'dateien'].map(s => wo(s, 'projektId', k.projektId)));
  const ids = nachfahren(kn, k.id);
  await tx(['knoten', 'eintraege', 'messungen', 'notizen', 'dateien', 'einstellungen'], 'readwrite', t => {
    vermerke(t, 'knoten', kn.filter(x => ids.has(x.id))); vermerke(t, 'eintraege', ei.filter(e => ids.has(e.knotenId))); vermerke(t, 'messungen', me.filter(m => ids.has(m.kreisId)));
    for (const i of ids) t.objectStore('knoten').delete(i);
    for (const e of ei) if (ids.has(e.knotenId)) t.objectStore('eintraege').delete(e.id);
    for (const m of me) if (ids.has(m.kreisId)) t.objectStore('messungen').delete(m.id);
    // Notizen und Dokumente bleiben beim Projekt erhalten
    for (const [s, l] of [['notizen', no], ['dateien', da]]) for (const x of l) if (ids.has(x.knotenId)) t.objectStore(s).put({ ...x, knotenId: '', stand: Math.max(Date.now(), std(x) + 1) });
  });
  beiAenderung.fn?.();
}

export async function einstellung(id, wert) {
  if (wert === undefined) return (await hole('einstellungen', id))?.wert;
  const alt = await hole('einstellungen', id);
  // Ordner werden einzeln abgeglichen: je Ordner Änderungszeit, gelöschte als Vermerk
  if (id === 'planordner' && Array.isArray(wert)) { const vor = new Map((Array.isArray(alt?.wert) ? alt.wert : []).map(o => [o.id, o])), jetzt = Date.now(), roh = ({ stand, ...o }) => kanon(o);
    wert = wert.map(o => { const a = vor.get(o.id); return a && roh(a) === roh(o) ? a : { ...o, stand: Math.max(jetzt, (a?.stand || 0) + 1) }; });
    const da = new Set(wert.map(o => o.id)), weg = [...vor.values()].filter(o => !da.has(o.id)); if (weg.length) await tx(['einstellungen'], 'readwrite', t => vermerke(t, 'ordner', weg)); }
  await speichere('einstellungen', { id, wert, stand: alt && std(alt) });
}

// ---------- Abgleich mit anderen Geräten ----------
export const kanon = x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const ohneBlob = ({ blob, ...x }) => x, nachId = (a, b) => a.id < b.id ? -1 : 1, inhalt = x => { const { blob, geaendert, ...r } = x; return kanon(r); };
const neuer = (a, b) => std(a) - std(b) || (inhalt(a) > inhalt(b) ? 1 : inhalt(a) < inhalt(b) ? -1 : 0);
// Alles, was andere Geräte wissen müssen: Einträge ohne Dateiinhalte und Löschvermerke
export async function schnappschuss() {
  const roh = {}; await tx(STORES, 'readonly', t => { for (const s of STORES) { const r = t.objectStore(s).getAll(); r.onsuccess = () => { roh[s] = r.result; }; } });
  const daten = {}, weg = {}; for (const e of roh.einstellungen) if (e.id.startsWith(WEG)) weg[e.id.slice(WEG.length)] = e.wert;
  for (const s of STORES) daten[s] = (s === 'dateien' ? roh[s].map(ohneBlob) : s === 'einstellungen' ? roh[s].filter(e => !NUR_HIER(e.id) && e.id !== 'planordner') : roh[s]).sort(nachId);
  const o = roh.einstellungen.find(e => e.id === 'planordner')?.wert; daten.ordner = (Array.isArray(o) ? [...o] : []).sort(nachId);
  return { daten, weg };
}
// Übernimmt den fremden Stand in einem Zug. Alles wird erst beim Schreiben verglichen, damit gleichzeitige Eingaben nicht verloren gehen.
export async function wendeAn(fern, blobs) {
  const erg = { neu: 0, ohneInhalt: [] }, roh = {}; let offen = STORES.length;
  await tx(STORES, 'readwrite', t => { for (const s of STORES) { const r = t.objectStore(s).getAll(); r.onsuccess = () => { roh[s] = r.result; if (!--offen) fuehreZusammen(t); }; } });
  return erg;
  function fuehreZusammen(t) {
    const weg = {}, put = (s, x) => t.objectStore(s).put(x);
    for (const e of roh.einstellungen) if (e.id.startsWith(WEG)) weg[e.id.slice(WEG.length)] = e.wert;
    for (const [k, ts] of Object.entries(fern.weg || {})) if (Number.isFinite(ts) && ts > (weg[k] || 0)) { weg[k] = ts; put('einstellungen', { id: WEG + k, wert: ts }); }
    const tot = (s, x) => (weg[`${s}:${x.id}`] || 0) >= std(x), gut = l => (Array.isArray(l) ? l : []).filter(x => istObj(x) && typeof x.id === 'string' && x.id);
    for (const s of STORES) {
      const lokal = new Map(roh[s].map(x => [x.id, x]));
      for (const x of lokal.values()) if (!(s === 'einstellungen' && NUR_HIER(x.id)) && tot(s, x)) { t.objectStore(s).delete(x.id); lokal.delete(x.id); erg.neu++; }
      for (const x of gut(fern.daten?.[s])) {
        if (tot(s, x) || (s === 'einstellungen' && (NUR_HIER(x.id) || x.id === 'planordner'))) continue; const l = lokal.get(x.id), v = l ? neuer(x, l) : 1;
        if (v <= 0) { if ((x.geaendert || 0) > (l.geaendert || 0)) put(s, { ...l, geaendert: x.geaendert }); continue; }
        const y = l && (l.geaendert || 0) > (x.geaendert || 0) ? { ...x, geaendert: l.geaendert } : x;
        if (s === 'dateien') { const blob = l?.blob || blobs.get(x.id); if (!blob) { erg.ohneInhalt.push(x); continue; } put(s, { ...y, blob }); } else put(s, y);
        erg.neu++;
      }
    }
    const alt = roh.einstellungen.find(e => e.id === 'planordner'), o = new Map(gut(alt?.wert).map(x => [x.id, x])), vor = kanon([...o.values()].sort(nachId));
    for (const x of gut(fern.daten?.ordner)) if (typeof x.name === 'string' && (!o.has(x.id) || neuer(x, o.get(x.id)) > 0)) o.set(x.id, x);
    const l = [...o.values()].filter(x => !((weg['ordner:' + x.id] || 0) >= (x.stand || 1))).sort(nachId);
    if (kanon(l) !== vor) { put('einstellungen', { ...(alt || { id: 'planordner', erstellt: Date.now() }), wert: l, geaendert: Date.now() }); erg.neu++; }
  }
}

// ---------- Export / Import ----------
export const zuB64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
function vonB64(s, mime) { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: mime }); }

export async function exportiere() {
  const d = {};
  for (const s of STORES) d[s] = await alle(s);
  d.einstellungen = d.einstellungen.filter(e => !NUR_HIER(e.id));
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
  const jetzt = Date.now(); d.einstellungen = d.einstellungen.filter(e => !NUR_HIER(e.id));
  await tx(STORES, 'readwrite', t => {
    for (const s of STORES) {
      const o = t.objectStore(s);
      if (modus === 'ersetzen') { o.clear(); for (const x of d[s]) o.put(x); }
      else for (const x of d[s]) { const r = o.get(x.id); r.onsuccess = () => { if (!r.result || std(x) > std(r.result)) o.put(r.result ? x : { ...x, stand: Math.max(jetzt, std(x)) }); }; } // Wiederhergestelltes gilt als neu, sonst würde ein alter Löschvermerk es wieder entfernen
    }
  });
  beiAenderung.fn?.();
}
