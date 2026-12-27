// Abgleich zwischen Geräten über einen privaten GitHub-Speicher des Nutzers.
// Dort liegen daten.json (alle Einträge ohne Dateiinhalte) und dateien/<Kennung> (Schaltpläne, Fotos).
// Je Eintrag gewinnt die neuere Änderung, Löschungen werden als Vermerk weitergegeben.
import * as db from './db.js';
import { h, icon, frage, meldung } from './ui.js';
import { neu, geh, ladeGrenzwerte } from './kern.js';

export const netz = { fetch: (...a) => fetch(...a) }; // für Tests austauschbar
const API = 'https://api.github.com/repos/', FORMAT = 'elektro-app-abgleich', SP = 'elektro-app-abgleich';
export class AbgleichFehler extends Error { constructor(text, sperre) { super(text); this.sperre = sperre; } }

async function ruf(cfg, pfad, { methode = 'GET', daten, roh, erlaubt = [] } = {}) {
  let r; try { r = await netz.fetch(API + cfg.repo + pfad, { method: methode, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: 'Bearer ' + cfg.token, Accept: roh ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }, body: daten && JSON.stringify(daten) }); }
  catch { throw new AbgleichFehler('Keine Verbindung zum Internet. Der Abgleich läuft weiter, sobald es wieder geht.'); }
  if (r.ok || erlaubt.includes(r.status)) return r;
  if (r.status === 401) throw new AbgleichFehler('Der Schlüssel ist ungültig oder abgelaufen. Bitte neu verbinden.', true);
  if (r.status === 403 || r.status === 429) throw new AbgleichFehler(r.headers.get('x-ratelimit-remaining') === '0' || r.status === 429 ? 'GitHub macht gerade Pause (zu viele Anfragen). Später geht es weiter.' : 'Der Schlüssel darf in diesem Speicher nicht schreiben. Er braucht „Contents: Read and write“.', r.status === 403 && r.headers.get('x-ratelimit-remaining') !== '0');
  if (r.status === 404) throw new AbgleichFehler('Den Speicher gibt es nicht, oder der Schlüssel ist nicht dafür freigegeben.', true);
  throw new AbgleichFehler(`GitHub hat mit Fehler ${r.status} geantwortet.`);
}
// Schaltpläne dürfen nie öffentlich landen: nur private Speicher
export async function pruefeSpeicher(cfg) {
  const j = await (await ruf(cfg, '')).json();
  if (j.private !== true) throw new AbgleichFehler('Dieser Speicher ist öffentlich. Die App gleicht nur mit einem privaten Speicher ab.', true);
}
async function baum(cfg) {
  const r = await ruf(cfg, '/git/trees/HEAD?recursive=1', { erlaubt: [409] }); if (r.status === 409) return new Map(); // noch leer
  return new Map((await r.json()).tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha]));
}
const lege = async (cfg, pfad, blob, sha) => ruf(cfg, '/contents/' + pfad, { methode: 'PUT', daten: { message: 'Abgleich', content: await db.zuB64(blob), ...(sha ? { sha } : {}) }, erlaubt: [409, 422] });
const ID = /^[A-Za-z0-9_-]{1,64}$/;

// Ein kompletter Durchgang. Liefert { neu: von anderen Geräten übernommen, gesendet, sha }
export async function gleicheAb(cfg, { sha, voll = true, zeige = () => {} } = {}) {
  let uebernommen = 0;
  for (let versuch = 0; versuch < 5; versuch++) {
    const b = await baum(cfg), ds = b.get('daten.json'); if (ds && ds === sha && !voll) return { neu: 0, gesendet: false, sha };
    let fern = { daten: {}, weg: {} };
    if (ds) { try { fern = JSON.parse(await (await ruf(cfg, '/git/blobs/' + ds, { roh: true })).text()); } catch (x) { if (x instanceof AbgleichFehler) throw x; throw new AbgleichFehler('Die Daten im Speicher sind nicht lesbar.', true); }
      if (fern?.format !== FORMAT || typeof fern.daten !== 'object' || typeof fern.weg !== 'object') throw new AbgleichFehler('In diesem Speicher liegen keine Daten der Elektro-App.', true);
      if (!(fern.version <= 1)) throw new AbgleichFehler('Das andere Gerät hat eine neuere App-Version. Bitte hier zuerst die App aktualisieren.', true); }
    const hier = new Set((await db.schnappschuss()).daten.dateien.map(d => d.id)), blobs = new Map(), fehlt = (fern.daten.dateien || []).filter(d => ID.test(d.id) && !hier.has(d.id) && b.has('dateien/' + d.id)); let i = 0;
    for (const d of fehlt) { zeige(`Datei ${++i} von ${fehlt.length} wird geladen`); const x = await (await ruf(cfg, '/git/blobs/' + b.get('dateien/' + d.id), { roh: true })).arrayBuffer(); blobs.set(d.id, new Blob([x], { type: typeof d.mime === 'string' ? d.mime : '' })); }
    const erg = await db.wendeAn(fern, blobs); uebernommen += erg.neu;
    const s = { format: FORMAT, version: 1, ...await db.schnappschuss() }; s.daten.dateien.push(...erg.ohneInhalt); s.daten.dateien.sort((x, y) => x.id < y.id ? -1 : 1);
    if (ds && db.kanon({ d: fern.daten, w: fern.weg }) === db.kanon({ d: s.daten, w: s.weg })) return { neu: uebernommen, gesendet: false, sha: ds };
    const hoch = s.daten.dateien.filter(d => ID.test(d.id) && !b.has('dateien/' + d.id)); i = 0;
    for (const d of hoch) { zeige(`Datei ${++i} von ${hoch.length} wird gesendet`); const x = await db.hole('dateien', d.id); if (x?.blob) await lege(cfg, 'dateien/' + d.id, x.blob); }
    const r = await lege(cfg, 'daten.json', new Blob([JSON.stringify(s)]), ds); if (!r.ok) { await new Promise(w => setTimeout(w, 300 * (versuch + 1))); continue; } // anderes Gerät war schneller: nochmal zusammenführen
    const da = new Set(s.daten.dateien.map(d => d.id));
    for (const [p, q] of b) { const id = p.startsWith('dateien/') && p.slice(8); if (id && !da.has(id) && s.weg['dateien:' + id]) await ruf(cfg, '/contents/' + p, { methode: 'DELETE', daten: { message: 'Abgleich', sha: q }, erlaubt: [404, 409, 422] }); }
    return { neu: uebernommen, gesendet: true, sha: (await r.json()).content.sha };
  }
  throw new AbgleichFehler('Das andere Gerät speichert gerade. Die App versucht es gleich nochmal.');
}

// ---------- Ablauf im Hintergrund ----------
const Z = { laeuft: false, text: '', fehler: '', schmutzig: true, geprueft: false, uhr: 0 };
export const einrichtung = () => { try { const c = JSON.parse(localStorage.getItem(SP)); return c?.repo && c?.token ? c : null; } catch { return null; } };
const merke = c => c ? localStorage.setItem(SP, JSON.stringify(c)) : localStorage.removeItem(SP);
const zeigeStand = () => dispatchEvent(new Event('abgleich-stand'));
export function trenne() { merke(null); Object.assign(Z, { fehler: '', text: '', schmutzig: true, geprueft: false }); zeigeStand(); }
const inEingabe = () => !!document.querySelector('dialog[open]') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || /^#\/(m|pp|auslesen|zeichnen|check\/.+|rechner\/.+)(\/|$)/.test(location.hash);
export async function starte(vonHand) {
  const c = einrichtung(); if (!c || Z.laeuft) return; if (!vonHand && c.sperre) { Z.fehler = c.sperre; return; }
  Z.laeuft = true; Z.fehler = ''; Z.text = 'Wird abgeglichen …'; const voll = Z.schmutzig || !!vonHand; Z.schmutzig = false; zeigeStand();
  try {
    if (!Z.geprueft || vonHand) { await pruefeSpeicher(c); Z.geprueft = true; }
    const r = await gleicheAb(c, { sha: c.sha, voll, zeige: t => { Z.text = t; zeigeStand(); } });
    if (einrichtung()?.token === c.token) merke({ repo: c.repo, token: c.token, sha: r.sha, letzte: Date.now() });
    if (r.neu) { await ladeGrenzwerte(); if (inEingabe()) meldung('Neue Daten vom anderen Gerät sind da'); else neu(); }
  } catch (x) { Z.schmutzig = true; Z.fehler = x instanceof AbgleichFehler ? x.message : 'Der Abgleich hat nicht geklappt: ' + x.message; if (!(x instanceof AbgleichFehler)) console.error(x); if (x.sperre && einrichtung()?.token === c.token) merke({ ...c, sperre: x.message }); }
  finally { Z.laeuft = false; Z.text = ''; zeigeStand(); }
  if (Z.schmutzig && !Z.fehler) bald();
}
const bald = () => { clearTimeout(Z.uhr); Z.uhr = setTimeout(() => starte(), 5000); };
export function einschalten() {
  db.beiAenderung.fn = () => { Z.schmutzig = true; if (einrichtung()) bald(); };
  addEventListener('online', () => starte()); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' || Z.schmutzig) starte(); });
  setInterval(() => { if (document.visibilityState === 'visible') starte(); }, 60000); starte();
}
const uhrzeit = ts => new Date(ts).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const standZeichen = () => { const c = einrichtung(); if (!c) return ''; const s = Z.fehler ? 'fehler' : Z.laeuft ? 'laeuft' : 'ok'; return h`<a class="sync ${s}" href="#/mehr/abgleich" aria-label="Abgleich: ${Z.fehler || Z.text || 'aktuell'}">${icon(s === 'fehler' ? 'warn' : 'sync')}</a>`; };

// ---------- Seite ----------
const vorschlag = () => location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] + '/elektro-daten' : '';
const standText = c => Z.fehler ? h`<p class="bewertung schlecht">${icon('warn')} ${Z.fehler}</p>` : Z.laeuft ? h`<p>${Z.text}</p>` : h`<p class="bewertung gut">${icon('ok')} ${c.letzte ? `Zuletzt abgeglichen: ${uhrzeit(c.letzte)}` : 'Verbunden'}</p>`;
// GitHub verlangt für jeden Schlüssel einen eigenen Namen
const schluesselName = () => `Elektro-App ${matchMedia('(pointer: coarse)').matches ? 'Handy' : 'PC'} ${new Date().toISOString().slice(2, 16).replace(/\D/g, '')}`;
export function abgleichSeite() {
  const c = einrichtung(), zurueck = '#/mehr';
  if (c) return { titel: 'Handy und PC abgleichen', zurueck, html: h`<section class="karte"><h2>Verbunden</h2><div id="abstand" aria-live="polite">${standText(c)}</div><p class="leise">Privater Speicher: ${c.repo}</p><div class="knopfreihe links"><button class="k1" data-a="abgleichJetzt">${icon('sync')}Jetzt abgleichen</button><button class="kWeg" data-a="abgleichTrennen">Dieses Gerät trennen</button></div></section>
      <section class="karte"><h2>Gut zu wissen</h2><ul><li>Die App gleicht von selbst ab: beim Öffnen, kurz nach jeder Änderung und jede Minute, solange sie offen ist.</li><li>Ohne Internet arbeitest du normal weiter. Der Abgleich wird später nachgeholt.</li><li>Änderst du denselben Eintrag auf zwei Geräten, gilt die spätere Änderung.</li><li>Was du auf einem Gerät löschst, verschwindet auch auf den anderen. Im Verlauf des Speichers auf GitHub bleibt es erhalten.</li></ul></section>`,
    nach(el) { const n = () => { const a = el.querySelector('#abstand'), k = einrichtung(); if (!a) removeEventListener('abgleich-stand', n); else if (k) a.innerHTML = standText(k).s; }; addEventListener('abgleich-stand', n); } };
  return { titel: 'Handy und PC abgleichen', zurueck, html: h`<p>Danach haben alle deine Geräte dieselben Ordner, Schaltpläne, Projekte und Messwerte. Die Daten liegen in einem <b>privaten</b> Speicher in deinem GitHub-Konto.</p>
    <p class="hinweis"><b>Pläne aus der Firma?</b> Sie werden dabei auf GitHub gespeichert. Klär vorher, ob du das darfst.</p>
    <section class="karte"><h2>1. Privaten Speicher anlegen</h2><p>Nur einmal, nicht auf jedem Gerät. Es ist schon alles ausgefüllt: <b>Private</b> muss gewählt sein, dann unten auf „Create repository“.</p><a class="k2" target="_blank" rel="noopener noreferrer" href="https://github.com/new?name=elektro-daten&visibility=private&description=Daten+der+Elektro-App">${icon('plus')}Speicher auf GitHub anlegen</a></section>
    <section class="karte"><h2>2. Schlüssel holen</h2><p>Auf jedem Gerät einen eigenen. Auf der Seite:</p><ol><li>Bei „Repository access“ <b>Only select repositories</b> wählen und <b>elektro-daten</b> anhaken.</li><li>Bei den Berechtigungen muss <b>Contents: Read and write</b> stehen.</li><li>Unten auf „Generate token“ und den Schlüssel kopieren.</li></ol><a class="k2" target="_blank" rel="noopener noreferrer" href="https://github.com/settings/personal-access-tokens/new?name=${encodeURIComponent(schluesselName())}&description=Abgleich+Handy+und+PC&expires_in=366&contents=write">${icon('plus')}Schlüssel auf GitHub erstellen</a><p class="leise">Der Schlüssel gilt ein Jahr. Gib ihn niemandem und schick ihn in keinen Chat, er bleibt nur auf diesem Gerät gespeichert.</p></section>
    <form class="karte" id="verbinden" novalidate><h2>3. Verbinden</h2><div class="felder"><div class="feld"><label for="repo">Speicher (GitHub-Name/elektro-daten)</label><input id="repo" name="repo" autocomplete="off" autocapitalize="none" spellcheck="false" value="${vorschlag()}"></div><div class="feld"><label for="token">Schlüssel</label><input id="token" name="token" type="password" autocomplete="off" placeholder="github_pat_…"></div></div><p class="fehlertext" role="alert"></p><button class="k1" type="submit">Verbinden und abgleichen</button><p class="leise">Beim ersten Mal kommen die Daten beider Geräte zusammen. Es wird nichts gelöscht.</p></form>`,
    nach(el) { const f = el.querySelector('#verbinden'), aus = f.querySelector('.fehlertext'), k = f.querySelector('button'); f.onsubmit = async e => { e.preventDefault(); if (k.disabled) return;
      const cfg = { repo: f.elements.repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/*$/, ''), token: f.elements.token.value.trim() }; aus.textContent = '';
      if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(cfg.repo)) { aus.textContent = 'Der Speicher muss so aussehen: name/elektro-daten'; return; } if (!/^[A-Za-z0-9_]{20,}$/.test(cfg.token)) { aus.textContent = 'Das ist kein vollständiger Schlüssel.'; return; }
      k.disabled = true; try { await pruefeSpeicher(cfg); trenne(); merke(cfg); Z.geprueft = true; geh('#/mehr/abgleich'); neu(); await starte(); if (!Z.fehler) meldung('Verbunden und abgeglichen'); } catch (x) { aus.textContent = x.message; } finally { k.disabled = false; } }; } };
}
export const aktionen = {
  async abgleichJetzt() { await starte(true); meldung(Z.fehler || 'Alles abgeglichen', !!Z.fehler); },
  async abgleichTrennen() { if (!await frage('Dieses Gerät trennen?', 'Die Daten auf diesem Gerät und im Speicher bleiben erhalten, werden aber nicht mehr abgeglichen. Den Schlüssel kannst du auf GitHub zusätzlich löschen.', 'Trennen')) return; trenne(); meldung('Gerät getrennt'); neu(); }
};
