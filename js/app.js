// Einstieg: Navigation, Startseite, Suche, Einstellungen.
import * as db from './db.js';
import { h, roh, icon, meldung, leer, frage, dialog, ladeHerunter, groesse, eingabe } from './ui.js';
import { K, neu, geh, ladeGrenzwerte, knotenName, pfadText, VERSION } from './kern.js';
import { zahl, fmt } from './calc.js';
import { LIMITS, STATUS_TEXT, NORMSTAND } from './limits.js';
import { MESSARTEN } from './messarten.js';
import { datum } from './diagnose.js';
import * as R from './rechner.js';
import * as M from './messen.js';
import * as P from './projekt.js';
import { motorSeite } from './motor.js';
import * as PP from './protokoll.js';
import * as S from './schrankbau.js';
import * as L from './planlesen.js';
import * as MS from './messstellen.js';
import * as AB from './abgleich.js';
import * as ZE from './zeichnen.js';
import * as ST from './stueckliste.js';
import { beispielAnlegen } from './beispiel.js';

const $ = id => document.getElementById(id);
let installation = null, urlSuche = '';

// ---------- Start ----------
async function start() {
  const [alleP, kn, me, da, sich] = await Promise.all([db.alle('projekte'), db.alle('knoten'), db.alle('messungen'), db.alle('dateien'), db.einstellung('letzteSicherung')]), ordner = await S.ordnerListe(), p = alleP.filter(x => !x.fertig), frei = () => p.filter(x => !ordner.some(o => o.id === x.ordner));
  p.sort((a, b) => b.geaendert - a.geaendert);
  const jeKreis = new Map(); for (const m of me) jeKreis.set(m.kreisId, [...(jeKreis.get(m.kreisId) || []), m]);
  const auf = kn.filter(k => k.art === 'kreis' && jeKreis.has(k.id) && p.some(x => x.id === k.projektId)).map(k => ({ k, a: M.ampel(k, jeKreis.get(k.id)) })).filter(x => x.a.stufe >= 2).sort((a, b) => b.a.stufe - a.a.stufe || b.a.erster.ts - a.a.erster.ts).slice(0, 6);
  const alt = !AB.einrichtung() && me.length && (!sich || Date.now() - sich > 14 * 86400000);
  const plaene = da.filter(d => d.plan && !ordner.some(o => o.id === d.ordner)).sort((a, b) => b.erstellt - a.erstellt);
  const kachel = (ziel, ic, titel, text) => h`<a class="startkachel f${FARBE[ziel.slice(2)] || 0}" href="${ziel}">${icon(ic)}<span><b>${titel}</b><small>${text}</small></span>${icon('pfeil')}</a>`;
  return { titel: 'Start', kopfAus: true, nach: S.planHandler, html: h`
    <section class="held"><div><h1>Elektro-App</h1><p>Schaltschrankbau · Messen · Rechnen · Prüfen</p></div>${HELD}</section>
    <div class="startkacheln">${kachel('#/schrankbau', 'schrank', 'Schaltschrankbau', 'Schaltpläne in deinen Ordnern')}${kachel('#/check', 'messen', 'Messcheck', 'Messwerte prüfen, Motor, Fehlersuche')}${kachel('#/protokolle', 'ok', 'Prüfprotokoll', 'Ausfüllen, unterschreiben, PDF')}${kachel('#/rechner', 'rechner', 'Rechner', 'Querschnitt, Spannungsfall, Ohm')}</div>
    <div class="startzwei"><section class="karte"><div class="kartenkopf"><h2>${icon('datei')}Meine Schaltpläne</h2>${S.planKnopf('', 'k2 klein')}</div>${ordner.length || plaene.length ? h`${ordner.length ? S.ordnerKacheln(ordner.slice(0, 4), da) : ''}${plaene.length ? S.planZeilen(plaene.slice(0, 3), alleP, true) : ''}<a class="k3" href="#/schrankbau">Alle Ordner anzeigen${icon('pfeil')}</a>` : h`<p class="leise">Noch kein Schaltplan. Füg ein PDF oder Foto hinzu.</p>`}</section>
      <section class="karte"><div class="kartenkopf"><h2>${icon('kreis')}Schnellzugriff</h2></div><div class="schnell"><button data-a="projekt">${icon('projekte')}<b>Neues Projekt</b></button><a href="#/messen">${icon('messen')}<b>Messwert eingeben</b></a><a href="#/check/motor">${icon('maschine')}<b>Motor prüfen</b></a><a href="#/rechner/fall">${icon('rechner')}<b>Spannungsfall</b></a></div></section></div>
    ${auf.length ? h`<h2>Das solltest du dir ansehen</h2><ul class="zeilen">${auf.map(({ k, a }) => h`<li><a href="#/k/${k.id}"><span class="kopfzeile">${M.marke(a)}<small>${datum(a.erster.ts)}</small></span><b>${a.erster.titel}</b><small>${p.find(x => x.id === k.projektId)?.name} › ${pfadText(kn, k)}</small></a></li>`)}</ul>` : ''}
    <h2>Letzte Projekte</h2>${frei().length ? h`<div class="kacheln breit">${frei().slice(0, 6).map(x => P.projektKachel(x, kn))}</div>` : alleP.length ? h`<p class="leise">Gerade ist nichts in Arbeit. <a href="#/projekte">Fertige Projekte ansehen</a></p>` : leer('Noch kein Projekt. Leg eins an oder schau dir das Beispiel an.', h`<button class="k2" data-a="beispiel">Beispielprojekt laden</button>`)}
    ${alt ? h`<p class="hinweis">${sich ? `Letzte Sicherung: ${datum(sich)}.` : 'Du hast noch keine Sicherung.'} <a href="#/mehr/daten">Jetzt sichern</a></p>` : ''}` };
}

// ---------- Suche ----------
async function suche() {
  const [p, kn, ei, me, no, da] = await Promise.all(['projekte', 'knoten', 'eintraege', 'messungen', 'notizen', 'dateien'].map(db.alle)), pn = id => p.find(x => x.id === id)?.name || '', ord = await S.ordnerListe();
  const kl = (id, t) => { const k = kn.find(x => x.id === id); return k ? `#/${{ kreis: 'k', schrank: 's', maschine: 'a' }[k.art]}/${id}${t && k.art === 'schrank' ? '/' + t : ''}` : null; };
  const alle = [...p.map(x => ['Projekt', x.name, [x.fertig ? 'fertig' : '', x.kunde, x.ort, x.notiz], `#/p/${x.id}`]), ...kn.map(x => [{ kreis: 'Stromkreis', schrank: 'Schaltschrank', maschine: 'Maschine' }[x.art], knotenName(x), [pn(x.projektId), x.ort, x.verbraucher], kl(x.id)]),
    ...ei.filter(x => x.art === 'protokoll').map(x => ['Prüfprotokoll', PP.protokollName(x), [pn(x.projektId), ...Object.values(x.kopf || {}), x.notiz], `#/pp/${x.id}`]), ...ei.filter(x => P.LISTEN[x.art]).map(x => [P.LISTEN[x.art]?.einzahl, P.LISTEN[x.art]?.titel(x), [pn(x.projektId), x.potenzial, x.innen, x.aussen, x.von, x.nach, x.typ, x.hersteller, x.artikel, ...(x.adern || []).flatMap(a => [a.von, a.nach])], kl(x.knotenId, x.art) || `#/p/${x.projektId}/${x.art}`]),
    ...me.map(x => ['Messung', `${MESSARTEN[x.typ].name} ${knotenName(kn.find(k => k.id === x.kreisId))}`, [pn(x.projektId), datum(x.ts), x.ort, x.notiz, x.geraet], `#/m/${x.id}`]), ...no.map(x => ['Notiz', x.titel || 'Notiz', [pn(x.projektId), x.text], `#/p/${x.projektId}/notizen`]), ...da.map(x => [x.plan ? 'Schaltplan' : 'Dokument', x.name, [pn(x.projektId)], x.plan ? `#/schrankbau${ord.some(o => o.id === x.ordner) ? '/' + x.ordner : ''}` : `#/p/${x.projektId}/dateien`]),
    ...Object.entries(R.RECHNER).map(([id, r]) => ['Rechner', r.name, [r.info], `#/rechner/${id}`])].map(([art, titel, neben, ziel]) => ({ art, titel: titel || '', neben: neben.filter(Boolean).join(' · '), ziel, t: [art, titel, ...neben].join(' ').toLowerCase() }));
  return { titel: 'Suche', zurueck: '#/schrankbau', html: h`<input id="q" class="suchfeld" type="search" placeholder="Projekt, Klemme, Kabel, Bauteil …" aria-label="Suchen" value="${urlSuche}" autocomplete="off"><div id="treffer" aria-live="polite"></div>`, nach(el) {
    const q = el.querySelector('#q'), aus = el.querySelector('#treffer');
    const los = () => { urlSuche = q.value; const w = q.value.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) { aus.innerHTML = h`<p class="leise">Durchsucht alles, was in der App gespeichert ist.</p>`.s; return; }
      const t = alle.filter(x => w.every(y => x.t.includes(y))); aus.innerHTML = (t.length ? h`<p class="leise">${t.length} Treffer${t.length > 100 ? ', die ersten 100' : ''}</p><ul class="zeilen">${t.slice(0, 100).map(x => h`<li><a href="${x.ziel}"><small>${x.art}</small><b>${x.titel}</b><small class="kurz">${x.neben}</small></a></li>`)}</ul>` : leer('Nichts gefunden.')).s; };
    q.oninput = los; los(); q.focus();
  } };
}

// ---------- Mehr ----------
async function mehr(tab) {
  const zurueck = '#/mehr';
  if (tab === 'grenzwerte') { const g = [...new Set(LIMITS.map(l => l.gruppe))]; return { titel: 'Grenzwerte', zurueck, html: h`<p class="hinweis">${NORMSTAND}</p><p class="leise">Tippe auf einen Wert, um ihn zu ändern. Die Diagnose rechnet sofort damit.</p>
    ${g.map(x => h`<section class="karte grenzwerte"><h2>${x}</h2>${LIMITS.filter(l => l.gruppe === x).map(l => { const e = l.id in K.eigene; return h`<div><button data-a="grenzwert" data-id="${l.id}"><span>${l.name}</span><b>${fmt(K.L[l.id])} ${l.einheit}</b></button><p><span class="status ${e ? 'eigen' : l.status}">${STATUS_TEXT[e ? 'eigen' : l.status]}</span> ${e ? `Vorgabe war ${fmt(l.wert)} ${l.einheit}.` : ''} ${l.url ? h`<a href="${l.url}" target="_blank" rel="noopener noreferrer">${l.quelle}</a>` : l.quelle}${l.hinweis ? h`<br>${l.hinweis}` : ''}</p></div>`; })}</section>`)}<button class="k2" data-a="grenzwerteVorgabe">Alle auf Vorgabe zurücksetzen</button>` }; }
  if (tab === 'abgleich') return AB.abgleichSeite();
  if (tab === 'daten') { const [sich, est, fest] = await Promise.all([db.einstellung('letzteSicherung'), navigator.storage?.estimate?.().catch(() => null), navigator.storage?.persisted?.().catch(() => false)]);
    return { titel: 'Daten sichern', zurueck, html: h`<section class="karte"><h2>Sicherung speichern</h2><p>Alle Projekte, Messungen, Notizen und Dokumente in einer Datei. Damit bringst du die Daten auch auf ein anderes Gerät.</p><p class="leise">Letzte Sicherung: ${sich ? datum(sich) : 'noch keine'}</p><button class="k1" data-a="export">${icon('laden')}Sicherung speichern</button></section>
      <section class="karte"><h2>Sicherung einspielen</h2><p>Ergänzen behält deine Daten, bei gleichen Einträgen gewinnt der neuere Stand. Ersetzen löscht vorher alles auf diesem Gerät.</p><label class="k2 datei">${icon('datei')}Datei auswählen<input type="file" id="import" accept=".json,application/json"></label></section>
      <section class="karte"><h2>Speicher</h2><p>Die Daten liegen in diesem Browser auf diesem Gerät${AB.einrichtung() ? ' und in deinem privaten GitHub-Speicher' : ''}. Wer die Browserdaten löscht, löscht auch die Projekte.</p><p class="leise">${est ? `Belegt: ${groesse(est.usage || 0)}. ` : ''}Schutz vor automatischem Löschen: ${fest ? 'aktiv' : 'nicht aktiv'}</p>${fest ? '' : h`<button class="k2" data-a="schutz">Schutz einschalten</button>`}</section>`,
      nach(el) { el.querySelector('#import').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) einspielen(f); }; } }; }
  if (tab === 'installieren') { const da = matchMedia('(display-mode: standalone)').matches; return { titel: 'App installieren', zurueck, html: h`${da ? h`<section class="karte befund okk"><h3>${icon('ok')} Läuft schon als App</h3></section>` : installation ? h`<button class="k1 voll" data-a="installieren">${icon('laden')}Jetzt installieren</button>` : ''}
      <section class="karte"><h2>Android</h2><p>In Chrome oben rechts auf die drei Punkte, dann „App installieren“ oder „Zum Startbildschirm hinzufügen“.</p><h2>iPhone</h2><p>In Safari auf Teilen, dann „Zum Home-Bildschirm“.</p><h2>PC</h2><p>In Edge oder Chrome rechts in der Adresszeile auf das Installieren-Symbol. Die App bekommt dann ein eigenes Fenster und ein Symbol im Startmenü.</p></section><p class="leise">Nach dem ersten Öffnen läuft die App auch ohne Internet. Handy und PC haben getrennte Daten, bis du sie unter „Handy und PC abgleichen“ verbindest.</p>` }; }
  if (tab === 'info') return { titel: 'Sicherheit und Quellen', zurueck, html: h`<section class="karte"><h2>Was die Diagnose kann und was nicht</h2><ul><li>Sie vergleicht deine Messwerte untereinander und mit den eingestellten Werten.</li><li>Sie nennt mögliche Ursachen und sinnvolle nächste Messungen.</li><li>Eine Auffälligkeit ist ein Hinweis, keine Fehlerbestätigung.</li><li>„Nichts auffällig“ ist keine Freigabe und ersetzt keinen Prüfbefund.</li><li>Wenn der Ort aus den Messungen nicht bestimmbar ist, steht das dabei.</li></ul></section>
      <section class="karte"><h2>Fünf Sicherheitsregeln</h2><ol><li>Freischalten</li><li>Gegen Wiedereinschalten sichern</li><li>Spannungsfreiheit feststellen</li><li>Erden und kurzschließen</li><li>Benachbarte, unter Spannung stehende Teile abdecken oder abschranken</li></ol></section>
      <section class="karte"><h2>Normen</h2><p>${NORMSTAND}</p><p>Bei jedem Grenzwert steht die Quelle dabei. Der Normtext selbst wurde nicht eingesehen.</p><a class="k2" href="#/mehr/grenzwerte">Grenzwerte und Quellen</a></section>` };
  return { titel: 'Mehr', html: h`<ul class="zeilen menue">${[['abgleich', 'Handy und PC abgleichen', AB.einrichtung() ? 'verbunden' : 'dieselben Daten auf allen Geräten', 'sync'], ['grenzwerte', 'Grenzwerte', 'Werte und Quellen ansehen oder ändern', 'messen'], ['daten', 'Daten sichern', 'Export, Import, Speicher', 'laden'], ['installieren', 'App installieren', 'auf Handy und PC', 'plus'], ['info', 'Sicherheit und Quellen', 'Was die Diagnose kann', 'info']].map(([a, b, c, i]) => h`<li><a href="#/mehr/${a}">${icon(i)}<span><b>${b}</b><small>${c}</small></span></a></li>`)}<li><button data-a="beispiel">${icon('projekte')}<span><b>Beispielprojekt laden</b><small>erfundene Daten zum Ausprobieren</small></span></button></li></ul><p class="leise">Elektro-App Version ${VERSION}</p>` };
}
async function einspielen(datei) {
  try {
    const { daten, ausgelassen, erstellt } = db.pruefeImport(await datei.text());
    const w = await dialog({ titel: 'Sicherung einspielen', ok: 'Einspielen', inhalt: h`<p>Vom ${datum(new Date(erstellt).getTime())}: Projekte: ${daten.projekte.length}, Messungen: ${daten.messungen.length}, Dokumente: ${daten.dateien.length}.${ausgelassen ? ` ${ausgelassen} beschädigte Einträge werden ausgelassen.` : ''}</p>`, felder: [{ k: 'modus', name: 'Wie einspielen?', typ: 'select', opt: [['ergaenzen', 'Ergänzen (nichts geht verloren)'], ['ersetzen', 'Ersetzen (löscht alles auf diesem Gerät)']] }] });
    if (!w) return; if (w.modus === 'ersetzen' && !await frage('Wirklich alles ersetzen?', 'Alle Daten auf diesem Gerät werden gelöscht und durch die Sicherung ersetzt.' + (AB.einrichtung() ? ' Der Abgleich mit deinen anderen Geräten wird dabei getrennt.' : ''), 'Alles ersetzen', true)) return;
    if (w.modus === 'ersetzen') AB.trenne();
    await db.importiere(daten, w.modus); await ladeGrenzwerte(); meldung('Sicherung eingespielt'); neu();
  } catch (x) { meldung(x.message, true); }
}

const eigene = {
  async beispiel() { const p = await beispielAnlegen(); meldung('Beispielprojekt geladen'); geh(`#/p/${p.id}`); },
  async export() { const b = await db.exportiere(), t = new Date(); ladeHerunter(b, `Elektro-App_Sicherung_${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}.json`); await db.einstellung('letzteSicherung', Date.now()); meldung('Sicherung erstellt'); neu(); },
  async schutz() { const ok = await navigator.storage?.persist?.(); meldung(ok ? 'Schutz ist aktiv' : 'Der Browser hat abgelehnt. Als installierte App klappt es meist.', !ok); neu(); },
  async installieren() { if (!installation) return; installation.prompt(); await installation.userChoice; installation = null; neu(); },
  async grenzwert({ id }) { const l = LIMITS.find(x => x.id === id), w = await dialog({ titel: l.name, inhalt: h`<p class="leise">Vorgabe: ${fmt(l.wert)} ${l.einheit}. ${l.quelle}</p>`, felder: [{ k: 'w', name: 'Wert (leer = Vorgabe)', typ: 'zahl', einheit: l.einheit, wert: eingabe(Number(K.L[id].toPrecision(6))) }], pruefe: x => { if (x.w === 0) throw new Error('Der Wert muss größer als 0 sein.'); } }); if (!w) return; const e = { ...K.eigene }; if (w.w === undefined || Math.abs(w.w - l.wert) < l.wert * 1e-4) delete e[id]; else e[id] = w.w; await db.einstellung('grenzwerte', e); await ladeGrenzwerte(); neu(); },
  async grenzwerteVorgabe() { if (!await frage('Zurücksetzen?', 'Alle von dir geänderten Grenzwerte werden auf die Vorgabe gesetzt.', 'Zurücksetzen')) return; await db.einstellung('grenzwerte', {}); await ladeGrenzwerte(); neu(); }
};
const AKTIONEN = { ...M.aktionen, ...P.aktionen, ...PP.aktionen, ...S.aktionen, ...L.aktionen, ...MS.aktionen, ...AB.aktionen, ...ZE.aktionen, ...ST.aktionen, ...eigene };

// ---------- Navigation ----------
const NAV = [['', 'Start', 'start'], ['schrankbau', 'Schaltschrankbau', 'schrank', 'Schrank'], ['check', 'Messcheck', 'messen'], ['rechner', 'Rechner', 'rechner'], ['mehr', 'Mehr', 'mehr']];
// Eigene Zeichnung: Hutschiene mit Reihenklemmen und Schaltgeräten
const HELD = roh(`<svg viewBox="0 0 420 150" aria-hidden="true"><rect x="0" y="66" width="420" height="16" rx="3" class="schiene"/>${[0, 1, 2, 3, 4, 5].map(i => `<g transform="translate(${14 + i * 34} 22)"><rect width="30" height="104" rx="4" class="geraet"/><circle cx="15" cy="11" r="4" class="loch"/><circle cx="15" cy="93" r="4" class="loch"/><rect x="9" y="${i === 3 ? 54 : 38}" width="12" height="16" rx="2" class="hebel"/><path d="M15 0V-22M15 104v24" class="draht"/></g>`).join('')}${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => `<g transform="translate(${236 + i * 17} 38)"><rect width="15" height="72" rx="2" class="${i === 9 ? 'pe' : 'klemme'}"/><circle cx="7.5" cy="10" r="3" class="loch"/><circle cx="7.5" cy="62" r="3" class="loch"/><path d="M7.5 0v-38M7.5 72v40" class="draht"/></g>`).join('')}</svg>`);
const WEGE = { '': start, schrankbau: S.schrankbauSeite, auslesen: L.auslesenSeite, zeichnen: ZE.zeichnenSeite, check: t => t === 'motor' ? motorSeite() : M.checkSeite(t), messen: M.messWahl, projekte: P.projektListe, suche, p: P.projektSeite, a: P.knotenSeite, pp: PP.protokollSeite, protokolle: PP.alleProtokolle, s: P.knotenSeite, k: M.kreisSeite, m: M.messungSeite, mehr, rechner: id => id ? R.seite(id) : R.liste() };
const BEREICH = { messen: '', projekte: 'schrankbau', auslesen: 'schrankbau', zeichnen: 'schrankbau', p: 'schrankbau', a: 'schrankbau', suche: 'schrankbau', pp: 'rechner', protokolle: 'rechner', s: 'schrankbau', k: 'schrankbau', m: 'schrankbau' };
// Jeder Bereich hat seine eigene Farbe, Ordner bringen ihre selbst mit
const FARBE = { '': 0, schrankbau: 0, check: 1, rechner: 2, protokolle: 3, mehr: 6 };
let lauf = 0, letzter = null;
async function zeige() {
  const n = ++lauf, [weg = '', ...teile] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), hier = location.hash; let s;
  try { s = await (Object.hasOwn(WEGE, weg) ? WEGE[weg] : start)(...teile); } catch (x) { console.error(x); s = { titel: 'Fehler', html: h`<p class="hinweis">Das hat nicht geklappt: ${x.message}</p><button class="k2" data-a="nochmal">Nochmal versuchen</button>` }; }
  if (n !== lauf) return;
  s ||= { titel: 'Nicht gefunden', html: leer('Diesen Eintrag gibt es nicht mehr.', h`<a class="k2" href="#/">Zum Start</a>`) };
  const y = scrollY, reiterX = document.querySelector('.reiter')?.scrollLeft || 0, bereich = BEREICH[weg] ?? weg;
  document.title = `${s.titel} – Elektro-App`; document.body.className = `f${s.farbe || FARBE[weg === 'pp' ? 'protokolle' : weg] || FARBE[bereich] || 0}`;
  $('kopf').innerHTML = h`${s.zurueck ? h`<a class="zurueck" href="${s.zurueck}" aria-label="Zurück">${icon('zurueck')}</a>` : ''}<div><h1>${s.titel}</h1>${s.unter ? h`<p>${s.unter}</p>` : ''}</div><span class="version"><span id="sync">${AB.standZeichen()}</span>v${VERSION}</span>`.s;
  $('kopf').classList.toggle('start', !!s.kopfAus);
  $('nav').innerHTML = h`<a class="logo" href="#/">${icon('kreis')}<span>Elektro-App<small>Schaltschrankbau</small></span></a>${NAV.map(([z, t, i, k]) => h`<a class="f${FARBE[z]}" href="#/${z}" ${z === bereich ? h`aria-current="page"` : ''}>${icon(i)}${k ? h`<span class="lang">${t}</span><span class="kurzname">${k}</span>` : h`<span>${t}</span>`}</a>`)}`.s;
  $('inhalt').innerHTML = s.html.s; s.nach?.($('inhalt'));
  const r = document.querySelector('.reiter'); if (r) { r.scrollLeft = reiterX; const a = r.querySelector('[aria-current]'); if (a && (a.offsetLeft < r.scrollLeft || a.offsetLeft + a.offsetWidth > r.scrollLeft + r.clientWidth)) r.scrollLeft = a.offsetLeft - 20; }
  scrollTo(0, letzter === hier ? y : 0); if (s.zu && letzter !== hier) document.querySelector(s.zu)?.scrollIntoView(); letzter = hier;
}
AKTIONEN.nochmal = async () => zeige();
addEventListener('hashchange', () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); zeige(); });
addEventListener('app-neu', zeige);
let beschaeftigt = false;
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || beschaeftigt || !AKTIONEN[b.dataset.a]) return; beschaeftigt = true;
  try { await AKTIONEN[b.dataset.a](b.dataset, b); } catch (x) { console.error(x); meldung(x.name === 'QuotaExceededError' ? 'Der Speicher des Browsers ist voll.' : 'Hat nicht geklappt: ' + x.message, true); } finally { beschaeftigt = false; }
});
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installation = e; });

ladeGrenzwerte().catch(x => meldung('Der Speicher ist nicht verfügbar (privater Modus?): ' + x.message, true)).finally(async () => { await zeige(); AB.einschalten(); });
addEventListener('abgleich-stand', () => { const s = $('sync'); if (s) s.innerHTML = String(AB.standZeichen()); });
if ('serviceWorker' in navigator && isSecureContext) {
  const hatte = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').catch(x => console.warn('Offline-Modus nicht verfügbar', x));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatte) meldung('Neue Version geladen. Beim nächsten Öffnen ist sie aktiv.'); });
}
