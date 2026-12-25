// Motorprüfung: Isolation gegen Gehäuse, Isolation der Phasen gegeneinander, Wicklungen.
import * as db from './db.js';
import { h, icon, einheitWahl, dialog, meldung } from './ui.js';
import { K, geh } from './kern.js';
import { zahl, fmt, umrechnen, EINHEIT_WAHL } from './calc.js';
import { diagnose, messText, datum } from './diagnose.js';
import { befundKarte, STUFEN } from './messen.js';

const PH = ['U', 'V', 'W'], PAAR = [['U', 'V'], ['V', 'W'], ['W', 'U']];
const PE = PH.map(p => ({ k: p + '-PE', name: `${p} gegen Gehäuse (PE)`, einheit: 'MΩ', p: [p] }));
const PP = PAAR.map(([a, b]) => ({ k: `${a}-${b}`, name: `${a} gegen ${b}`, einheit: 'MΩ', p: [a, b] }));
const RE = PH.map(p => ({ k: 'R' + p, name: `Wicklung ${p} (${p}1–${p}2)`, einheit: 'Ω', p: [p] }));
const RB = PAAR.map(([a, b]) => ({ k: `R${a}-${b}`, name: `${a} – ${b}`, einheit: 'Ω', p: [a, b] }));
export const motorFelder = raus => raus ? [...PE, ...PP, ...RE] : [...PE, ...RB];
const liste = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1];
const z = w => !w ? undefined : w.op === 'OL' ? Infinity : Number.isFinite(w.v) ? w.v : undefined;

// d: { raus: Brücken entfernt?, schaltung: 'stern'|'dreieck'|'', w: { Feld: { v, op } } }
// Liefert { zeilen:[{ feld, w, s:'gut'|'hinweis'|'schlecht'|'offen' }], befunde, fehlt }
export function motorPruefung(d, L) {
  const felder = motorFelder(d.raus), out = [], ts = Date.now(), st = {}, W = k => z(d.w[k]), txt = f => messText(d.w[f.k], f.einheit);
  const alle = l => l.filter(f => W(f.k) !== undefined), werte = l => l.map(f => `${f.name}: ${txt(f)}`).join(' · ');
  const add = (typ, b, l) => { out.push({ typ, ts, wo: 'Motor', ursachen: [], weiter: [], limits: [], keys: [], vergleich: '', ort: { klar: false, text: 'Aus diesen Werten nicht bestimmbar.' }, ...b }); for (const f of l) st[f.k] = b.stufe >= 2 ? 'schlecht' : st[f.k] === 'schlecht' ? 'schlecht' : 'hinweis'; };

  // Isolation
  for (const [l, art] of [[alle(PE), 'pe'], [d.raus ? alle(PP) : [], 'ph']]) {
    const gt = f => d.w[f.k].op === '>', kurz = l.filter(f => gt(f) && W(f.k) < L.motorIso), tief = l.filter(f => !gt(f) && W(f.k) < L.motorIso), mittel = l.filter(f => !gt(f) && W(f.k) >= L.motorIso && W(f.k) < L.motorNeu);
    if (kurz.length) add('iso', { stufe: 0, titel: 'Messbereich reicht für eine Bewertung nicht aus', wert: werte(kurz), vergleich: `Mindestwert ${fmt(L.motorIso)} MΩ`, limits: ['motorIso'], weiter: ['Höheren Messbereich wählen und neu messen.'], ort: { klar: false, text: 'Betrifft die Messung.' } }, kurz);
    if (tief.length && art === 'pe') add('iso', { stufe: 3, titel: `Isolation gegen Gehäuse zu niedrig: ${liste(tief.map(f => f.p[0]))}`, wert: werte(tief), vergleich: `Eingestellter Mindestwert ${fmt(L.motorIso)} MΩ. Motor so nicht einschalten.`, limits: ['motorIso'],
      ursachen: ['Feuchtigkeit oder Schmutz im Klemmkasten oder in der Wicklung', 'Wicklungsisolierung zum Gehäuse durchgeschlagen', 'Motorkabel hängt noch dran, der Fehler liegt im Kabel'], weiter: ['Motorkabel am Klemmbrett abklemmen und nur den Motor messen.', ...(d.raus ? [] : ['Brücken entfernen, dann zeigt sich, welche Wicklung betroffen ist.']), 'Nach dem Trocknen neu messen und die Werte vergleichen.'],
      ort: d.raus ? tief.length < 3 ? { klar: true, text: `Bei entfernten Brücken ist nur ${liste(tief.map(f => f.p[0]))} betroffen. Der Fehler liegt am ehesten in dieser Wicklung oder an ihrer Klemme.` } : { klar: false, text: 'Alle drei Wicklungen sind betroffen. Das spricht eher für Feuchtigkeit oder Schmutz als für einen einzelnen Fehler.' } : { klar: false, text: 'Mit eingelegten Brücken sind alle Wicklungen verbunden. Welche es ist, zeigt erst die Messung ohne Brücken.' } }, tief);
    if (tief.length && art === 'ph') add('iso', { stufe: 3, titel: `Verbindung zwischen den Phasen: ${liste(tief.map(f => f.name))}`, wert: werte(tief), vergleich: `Ohne Brücken müssen die Wicklungen voneinander getrennt sein, eingestellter Mindestwert ${fmt(L.motorIso)} MΩ. Motor so nicht einschalten.`, limits: ['motorIso'],
      ursachen: ['Brücken im Klemmbrett sind noch eingelegt', `Phasenschluss zwischen ${liste(tief.map(f => f.p.join(' und ')))}`, 'Feuchtigkeit oder Schmutz am Klemmbrett', 'Motorkabel hängt noch dran, der Fehler liegt im Kabel'], weiter: ['Klemmbrett ansehen: Sind wirklich alle Brücken weg?', 'Motorkabel abklemmen und neu messen.'], ort: { klar: true, text: 'Der Fehler liegt am ehesten im Klemmkasten oder in der Wicklung, wenn Kabel und Brücken weg sind.' } }, tief);
    if (mittel.length) add('iso', { stufe: 1, titel: `Isolation über dem Mindestwert, aber unter dem Wert für neue Motoren: ${liste(mittel.map(f => art === 'pe' ? f.p[0] : f.name))}`, wert: werte(mittel), vergleich: `Mindestwert ${fmt(L.motorIso)} MΩ, neu oder instand gesetzt ${fmt(L.motorNeu)} MΩ (bei 20 bis 30 °C)`, limits: ['motorIso', 'motorNeu'],
      ursachen: ['Beginnende Feuchtigkeit oder Verschmutzung', 'Motor war beim Messen warm (dann normal)'], weiter: ['Bei Raumtemperatur neu messen.', 'Wert notieren und beim nächsten Mal vergleichen.'], ort: { klar: false, text: 'Bei einem alten Motor kann das in Ordnung sein, die Tendenz zählt.' } }, mittel);
  }

  // Wicklungen
  if (d.raus) {
    const l = alle(RE), offen = l.filter(f => W(f.k) === Infinity || d.w[f.k].op === '>'), zu = l.filter(f => !offen.includes(f));
    if (offen.length) add('widerstand', { stufe: 3, titel: `Wicklung ${liste(offen.map(f => f.p[0]))} unterbrochen`, wert: werte(offen), vergleich: 'Zwischen Anfang und Ende einer Wicklung muss Durchgang sein', ursachen: [`Wicklung ${liste(offen.map(f => f.p[0]))} unterbrochen`, 'Anschluss am Klemmbrett lose oder abgerissen', 'Messspitze ohne Kontakt'], weiter: ['Direkt am Bolzen des Klemmbretts nachmessen.'], ort: { klar: true, text: `Am ehesten Wicklung ${liste(offen.map(f => f.p[0]))} oder ihr Anschluss am Klemmbrett.` } }, offen);
    if (zu.length >= 2) {
      const v = zu.map(f => W(f.k)), mit = v.reduce((a, b) => a + b) / v.length, sp = mit > 0 ? (Math.max(...v) - Math.min(...v)) / mit * 100 : 0;
      if (sp > L.wicklung) { const med = [...v].sort((a, b) => a - b)[1], aus = zu.length === 3 ? zu.reduce((a, f) => Math.abs(W(f.k) - med) > Math.abs(W(a.k) - med) ? f : a) : null, tief = aus && W(aus.k) < med;
        add('widerstand', { stufe: sp > 20 ? 3 : 2, titel: aus ? `Wicklung ${aus.p[0]} weicht ab` : 'Wicklungen haben ungleiche Widerstände', wert: werte(zu), vergleich: `Unterschied ${fmt(sp, 2)} %, auffällig ab ${fmt(L.wicklung)} %`, limits: ['wicklung'],
          ursachen: [...(!aus || tief ? ['Windungsschluss (niedriger Wert)'] : []), ...(!aus || !tief ? ['Anschluss am Klemmbrett lose oder oxidiert (hoher Wert)'] : []), 'Messleitungen bei kleinen Werten nicht abgeglichen'], weiter: ['Messleitungen abgleichen und mit Vierleitermessung wiederholen.'], ort: aus ? { klar: true, text: `Am ehesten Wicklung ${aus.p[0]}: Ihr Wert ist ${tief ? 'niedriger' : 'höher'} als bei den anderen.` } : undefined }, aus ? [aus] : zu); }
    }
  } else {
    const l = alle(RB), m = { id: 'motor', typ: 'widerstand', ts, pos: 'ende', extra: d.schaltung ? { schaltung: d.schaltung } : {}, werte: Object.fromEntries(l.map(f => [f.k.slice(1), d.w[f.k]])) };
    if (l.length === 3) for (const b of diagnose({ system: '3' }, [m], L)) add('widerstand', { ...b, wo: 'Motor' }, b.keys.map(k => RB.find(f => f.k === 'R' + k)).filter(Boolean));
  }
  const zeilen = felder.map(feld => ({ feld, w: d.w[feld.k], s: W(feld.k) === undefined ? 'offen' : st[feld.k] || 'gut' }));
  return { zeilen, befunde: out.sort((a, b) => (b.stufe || 0.5) - (a.stufe || 0.5)), fehlt: zeilen.filter(x => x.s === 'offen').length };
}

// ---------- Seite ----------
const SP = 'entwurf:motor', leer = () => ({ raus: true, schaltung: '', name: '', ein: {} });
const lade = () => { try { const d = JSON.parse(sessionStorage.getItem(SP)); if (d && typeof d.ein === 'object' && d.ein) return { ...leer(), ...d }; } catch { /* leer anfangen */ } return leer(); };
const wahl = (name, opt, wert) => h`<div class="wahl" role="radiogroup">${opt.map(([v, t]) => h`<label><input type="radio" name="${name}" value="${v}" ${v === wert ? 'checked' : ''}><span>${t}</span></label>`)}</div>`;

export function motorSeite() {
  const d = lade();
  const feld = f => { const e = d.ein[f.k] || {}, ol = e.op === 'OL'; return h`<div class="messfeld"><label for="w_${f.k}">${f.name}</label><div><select name="o_${f.k}" aria-label="${f.name}: Art der Anzeige"><option value="=">=</option><option value=">" ${e.op === '>' ? 'selected' : ''}>&gt;</option><option value="OL" ${ol ? 'selected' : ''}>OL</option></select><input id="w_${f.k}" name="w_${f.k}" inputmode="decimal" autocomplete="off" enterkeyhint="next" value="${ol ? '' : e.t || ''}" ${ol ? 'disabled' : ''}>${einheitWahl(f.k, f.einheit, EINHEIT_WAHL[f.einheit].includes(e.e) ? e.e : f.einheit)}</div></div>`; };
  const teil = (t, text, l) => h`<section class="karte"><h2>${t}</h2><p class="leise">${text}</p><div class="messfelder">${l.map(feld)}</div></section>`;
  const felderHtml = () => h`${teil('1. Isolation gegen Gehäuse', `Jede Phase gegen das blanke Motorgehäuse, Prüfspannung 500 V. Mindestens ${fmt(K.L.motorIso)} MΩ.`, PE)}
    ${d.raus ? teil('2. Phasen gegeneinander', `Zwischen den Wicklungen darf keine Verbindung sein. Mindestens ${fmt(K.L.motorIso)} MΩ.`, PP) : h`<section class="karte"><h2>2. Phasen gegeneinander</h2><p class="leise">Geht nur ohne Brücken. Mit Brücken sind U, V und W über die Wicklungen verbunden, ein Wert nahe 0 ist dann normal.</p></section>`}
    ${teil('3. Wicklungen', d.raus ? 'Anfang gegen Ende, in Ohm. Alle drei sollen fast gleich sein.' : 'Klemme gegen Klemme, in Ohm. Alle drei sollen fast gleich sein.', d.raus ? RE : RB)}`;
  return { titel: 'Motorprüfung', unter: 'Isolation und Wicklungen', zurueck: '#/check', html: h`<form id="motor" novalidate><div class="zwei"><div>
      <section class="karte"><p class="vorsicht">${icon('warn')} Nur spannungsfrei: Fünf Sicherheitsregeln einhalten. Motorkabel am Klemmbrett abklemmen. Nie mit 500 V auf einen angeschlossenen Umrichter oder Elektronik messen. Danach die Wicklung entladen.</p>
        <h4>Brücken im Klemmbrett</h4>${wahl('raus', [['ja', 'entfernt'], ['nein', 'eingelegt']], d.raus ? 'ja' : 'nein')}<div id="schaltung"></div></section>
      <div id="felder"></div></div><div id="live" aria-live="polite"></div></div>
      <div class="unten"><button type="button" id="kurz" hidden></button><button type="button" class="k2" id="leeren">Leeren</button><button type="submit" class="k1">Im Projekt speichern</button></div></form>`,
    nach(el) {
      const form = el.querySelector('#motor'), live = el.querySelector('#live'), kurz = el.querySelector('#kurz'); let r, falsch;
      const merke = () => { try { sessionStorage.setItem(SP, JSON.stringify(d)); } catch { /* nicht schlimm */ } };
      const lese = () => { const w = {}; falsch = []; for (const f of motorFelder(d.raus)) { const e = d.ein[f.k]; if (!e) continue; if (e.op === 'OL') { w[f.k] = { v: null, op: 'OL' }; continue; } if (!e.t) continue; const v = zahl(e.t); if (!(v >= 0) || !Number.isFinite(v)) { falsch.push(f); continue; } w[f.k] = { v: umrechnen(v, e.e || f.einheit, f.einheit), op: e.op || '=' }; } return w; };
      const zeig = () => {
        const w = lese(); r = motorPruefung({ raus: d.raus, schaltung: d.schaltung, w }, K.L); const da = Object.keys(w).length;
        for (const i of form.querySelectorAll('.messfeld input')) i.classList.toggle('falsch', falsch.some(f => 'w_' + f.k === i.name));
        kurz.hidden = !da && !falsch.length; if (kurz.hidden) { live.innerHTML = h`<section class="karte leise">Trag deine Messwerte ein, dann siehst du hier sofort, ob alles stimmt.</section>`.s; return; }
        const b = r.befunde[0], schlimm = b && b.stufe >= 2, text = falsch.length ? `${falsch[0].name}: Zahl nicht lesbar` : b ? b.titel : r.fehlt ? `Bisher gut, ${r.fehlt} ${r.fehlt === 1 ? 'Messung fehlt' : 'Messungen fehlen'} noch` : 'Alle Werte unauffällig';
        kurz.className = falsch.length ? 'auffaellig' : b ? STUFEN[b.stufe][0] : r.fehlt ? '' : 'ok'; kurz.innerHTML = h`${icon(falsch.length || schlimm ? 'warn' : b || r.fehlt ? 'info' : 'ok')}<span>${text}</span>`.s;
        live.innerHTML = h`<h2>Ergebnis</h2><section class="karte befund ${falsch.length ? 'auffaellig' : b ? STUFEN[b.stufe][0] : r.fehlt ? '' : 'okk'}"><h3>${text}</h3><ul class="pruefliste">${r.zeilen.map(x => h`<li class="${x.s}">${x.s === 'offen' ? h`<i></i>` : icon(x.s === 'gut' ? 'ok' : x.s === 'hinweis' ? 'info' : 'warn')}<span>${x.feld.name}</span><b>${x.w ? messText(x.w, x.feld.einheit) : 'fehlt noch'}</b></li>`)}</ul></section>${r.befunde.map((y, i) => befundKarte(y, i === 0))}<p class="leise">Hinweis, keine Freigabe des Motors.</p>`.s;
      };
      const baue = () => { el.querySelector('#felder').innerHTML = felderHtml().s; el.querySelector('#schaltung').innerHTML = d.raus ? '' : h`<h4>Schaltung</h4>${wahl('schaltung', [['', 'weiß nicht'], ['stern', 'Stern'], ['dreieck', 'Dreieck']], d.schaltung)}`.s; zeig(); };
      form.oninput = e => {
        const n = e.target.name; if (n === 'raus') { d.raus = e.target.value === 'ja'; merke(); baue(); return; } if (n === 'schaltung') d.schaltung = e.target.value;
        const m = /^([owe])_(.+)$/.exec(n || ''); if (m) { const x = d.ein[m[2]] ||= {}; if (m[1] === 'w') x.t = e.target.value.trim(); if (m[1] === 'e') x.e = e.target.value; if (m[1] === 'o') { x.op = e.target.value; const i = form.elements['w_' + m[2]]; i.disabled = x.op === 'OL'; if (i.disabled) { i.value = ''; x.t = ''; } } }
        merke(); zeig();
      };
      form.onkeydown = e => { if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return; e.preventDefault(); const l = [...form.querySelectorAll('.messfeld input:not(:disabled)')], n = l[l.indexOf(e.target) + 1]; if (l.includes(e.target) && n) n.focus(); else e.target.blur(); };
      kurz.onclick = () => live.scrollIntoView({ behavior: 'smooth' });
      el.querySelector('#leeren').onclick = () => { Object.assign(d, leer()); merke(); geh('#/check/motor'); };
      form.onsubmit = async e => {
        e.preventDefault(); if (falsch.length || !r.zeilen.some(x => x.w)) { meldung(falsch.length ? 'Bitte zuerst die markierte Zahl korrigieren.' : 'Bitte mindestens einen Messwert eingeben.', true); return; }
        try { const p = (await db.alle('projekte')).filter(x => !x.fertig).sort((a, b) => b.geaendert - a.geaendert), kopie = r;
          const w = await dialog({ titel: 'Motorprüfung speichern', felder: [{ k: 'name', name: 'Welcher Motor?', pflicht: true, wert: d.name }, { k: 'projekt', name: 'Projekt', typ: 'select', opt: [...p.map(x => [x.id, x.name]), ['', 'Neues Projekt']] }, { k: 'neu', name: 'Projektname (nur bei neuem Projekt)' }] }); if (!w) return;
          const pid = w.projekt || (await db.speichere('projekte', { name: w.neu || 'Neues Projekt' })).id;
          const text = [`Gemessen am ${datum(Date.now())}, Brücken ${d.raus ? 'entfernt' : 'eingelegt'}${!d.raus && d.schaltung ? ` (${d.schaltung === 'stern' ? 'Stern' : 'Dreieck'})` : ''}`, '', ...kopie.zeilen.map(x => `${x.feld.name}: ${x.w ? messText(x.w, x.feld.einheit) : 'nicht gemessen'}`), '', kopie.befunde.length ? 'Auffällig: ' + kopie.befunde.map(b => b.titel).join('; ') : kopie.fehlt ? 'Bisher nichts auffällig, nicht alles gemessen.' : 'Nichts auffällig.', 'Hinweis der App, keine Freigabe.'].join('\n');
          await db.speichere('notizen', { projektId: pid, titel: `Motorprüfung ${w.name}`, text, knotenId: '' }); Object.assign(d, leer()); merke(); meldung('In den Projekt-Notizen gespeichert'); geh(`#/p/${pid}/notizen`);
        } catch (x) { meldung('Speichern fehlgeschlagen: ' + x.message, true); }
      };
      baue();
    } };
}
