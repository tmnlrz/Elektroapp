// Rechner: Felder und Anzeige. Gerechnet wird in calc.js.
import * as C from './calc.js';
import { h, feld, icon } from './ui.js';
import { K } from './kern.js';
import { limitDef } from './limits.js';
import { schaltungSeite } from './schaltung.js';

const NETZ = { k: 'netz', name: 'Stromart', typ: 'select', opt: [['1', 'Wechselstrom (230 V)'], ['3', 'Drehstrom (400 V)'], ['dc', 'Gleichstrom']] };
const MAT = { k: 'mat', name: 'Leitermaterial', typ: 'select', opt: [['cu', 'Kupfer'], ['al', 'Aluminium']] };
const z = (k, name, einheit, wert, extra) => ({ k, name, einheit, wert, typ: 'zahl', wahl: true, ...extra });
const kap = e => e.mat === 'al' ? K.L.kappaAl : K.L.kappaCu;
const uNetz = f => ({ '3': 400, '1': 230, dc: 24 }[f]);
const cosFeld = { zeige: e => e.netz !== 'dc' };

export const RECHNER = {
  ohm: { name: 'Ohmsches Gesetz', info: 'Zwei Werte eingeben, der Rest wird berechnet.', symbol: 'Ω',
    felder: () => [z('U', 'Spannung U', 'V'), z('I', 'Strom I', 'A'), z('R', 'Widerstand R', 'Ω'), z('P', 'Leistung P', 'W')], r: C.ohm },
  leistung: { name: 'Leistung, Spannung, Strom', info: 'Gleich-, Wechsel- und Drehstrom mit cos φ', symbol: 'P',
    felder: () => [{ k: 'gesucht', name: 'Gesucht', typ: 'select', opt: [['I', 'Strom I'], ['P', 'Leistung P'], ['U', 'Spannung U']] }, NETZ, z('P', 'Leistung P', 'W', '', { zeige: e => e.gesucht !== 'P' }), z('U', 'Spannung U', 'V', 230, { netzU: true, zeige: e => e.gesucht !== 'U' }), z('I', 'Strom I', 'A', '', { zeige: e => e.gesucht !== 'I' }), z('cos', 'cos φ', '', 1, cosFeld), z('eta', 'Wirkungsgrad η (nur Motor)', '%', '', { hilfe: 'Leer lassen, wenn P die aufgenommene Leistung ist.' })],
    r: e => C.leistung({ ...e, eta: e.eta === undefined ? 1 : e.eta / 100 }) },
  fall: { name: 'Spannungsfall', info: 'in Volt und Prozent, mit Bewertung', symbol: 'ΔU',
    felder: () => [NETZ, z('U', 'Nennspannung', 'V', 230, { netzU: true }), z('I', 'Strom', 'A', '', { hilfe: 'In der Regel der Nennstrom der Sicherung' }), z('L', 'Leitungslänge (einfach)', 'm'), z('A', 'Querschnitt', 'mm²'), z('cos', 'cos φ', '', 1, cosFeld), MAT, z('temp', 'Leitertemperatur', '°C', 20, { neg: true }), z('grenze', 'Zulässig', '%', K.L.duVerbraucher)],
    r: e => C.spannungsfall({ ...e, kappa: kap(e), alpha: K.L.alpha }), limit: 'duVerbraucher' },
  quer: { name: 'Leitungsquerschnitt', info: 'aus dem zulässigen Spannungsfall', symbol: 'mm²',
    felder: () => [NETZ, z('U', 'Nennspannung', 'V', 230, { netzU: true }), z('I', 'Strom', 'A', '', { hilfe: 'In der Regel der Nennstrom der Sicherung' }), z('L', 'Leitungslänge (einfach)', 'm'), z('grenze', 'Zulässiger Spannungsfall', '%', K.L.duVerbraucher), z('cos', 'cos φ', '', 1, cosFeld), MAT, z('temp', 'Leitertemperatur', '°C', 20, { neg: true })],
    r: e => C.querschnitt({ ...e, kappa: kap(e), alpha: K.L.alpha }), limit: 'duVerbraucher' },
  leiter: { name: 'Leiterwiderstand', info: 'aus Länge, Querschnitt und Temperatur', symbol: 'R',
    felder: () => [z('L', 'Leitungslänge (einfach)', 'm'), z('A', 'Querschnitt', 'mm²'), MAT, z('temp', 'Leitertemperatur', '°C', 20, { neg: true })], r: e => C.leiterwiderstand({ ...e, kappa: kap(e), alpha: K.L.alpha }) },
  netz: { name: 'Widerstands-Schaltung', info: 'Widerstände in Reihe und parallel selbst zusammenbauen', symbol: 'R∥', seite: schaltungSeite },
  schrank: { name: 'Schrankerwärmung', info: 'Innentemperatur und Kühlbedarf', symbol: '°C',
    felder: () => [z('H', 'Höhe', 'mm', 2000), z('B', 'Breite', 'mm', 800), z('T', 'Tiefe', 'mm', 400), { k: 'aufstellung', name: 'Aufstellung', typ: 'select', opt: [['frei', 'frei stehend'], ['wand', 'an der Wand']] }, z('Pv', 'Verlustleistung im Schrank', 'W'), z('tu', 'Umgebungstemperatur', '°C', 25, { neg: true }), z('ti', 'Innen höchstens', '°C', K.L.tInnen, { neg: true })],
    r: e => C.schrankklima({ ...e, k: K.L.kSchrank }), limit: 'kSchrank' },
  einheit: { name: 'Einheiten', info: 'V, A, Ω, W, F, H, mm, Zeit …', symbol: '⇄',
    felder: e => { const g = e?.groesse || 'Spannung', u = Object.keys(C.EINHEITEN[g]).map(x => [x, x]); return [{ k: 'groesse', name: 'Größe', typ: 'select', wert: g, opt: Object.keys(C.EINHEITEN).map(x => [x, x]) }, z('wert', 'Wert', '', '', { neg: true }), { k: 'von', name: 'von', typ: 'select', opt: u, wert: u[0][0] }, { k: 'nach', name: 'nach', typ: 'select', opt: u, wert: (u[2] || u[1])[0] }]; },
    r: C.einheiten }
};

export const liste = () => ({ titel: 'Rechner', html: h`<div class="kacheln">${Object.entries(RECHNER).map(([id, r]) => h`<a class="kachel" href="#/rechner/${id}"><span class="symbol">${r.symbol}</span><b>${r.name.replace('querschnitt', '\u00adquerschnitt').replace('erwärmung', '\u00aderwärmung')}</b><small>${r.info}</small></a>`)}</div><h2>Prüfen</h2><a class="kachel quer" href="#/protokolle">${icon('ok')}<span><b>Prüfprotokoll Schaltschrank</b><small>ausfüllen, unterschreiben, als PDF speichern</small></span></a>` });

export function ergebnisHtml(a) {
  const [erst, ...rest] = a.ergebnisse;
  return h`<section class="karte ergebnis" aria-live="polite"><p class="leise">${erst.name}</p><p class="gross">${C.fmt(erst.wert)} <small>${erst.einheit}</small></p>
    ${rest.length ? h`<dl>${rest.map(x => h`<div><dt>${x.name}</dt><dd>${C.fmt(x.wert)} ${x.einheit}</dd></div>`)}</dl>` : ''}
    ${a.bewertung ? h`<p class="bewertung ${a.bewertung.ok ? 'gut' : 'schlecht'}">${icon(a.bewertung.ok ? 'ok' : 'warn')} ${a.bewertung.text}</p>` : ''}
    ${a.alle ? h`<dl>${a.alle.map(x => h`<div><dt>${x.einheit}</dt><dd>${C.fmt(x.wert, 7)}</dd></div>`)}</dl>` : ''}</section>
    <section class="karte"><h2>Formel</h2>${a.formeln.map(x => h`<p class="formel">${x}</p>`)}<h2>Rechenweg</h2>${a.schritte.map(x => h`<p class="formel">${x}</p>`)}</section>
    ${a.warnung ? h`<p class="hinweis"><b>Achtung:</b> ${a.warnung}</p>` : ''}${a.hinweise.length ? h`<ul class="leise">${a.hinweise.map(x => h`<li>${x}</li>`)}</ul>` : ''}`;
}

export function seite(id, vor = {}) {
  const r = RECHNER[id]; if (!r) return liste(); if (r.seite) return r.seite();
  const baue = e => r.felder(e).map(f => ({ ...f, wert: vor[f.k] ?? f.wert }));
  const l = r.limit && limitDef(r.limit);
  return { titel: r.name, zurueck: '#/rechner', html: h`<div class="zwei"><div><p class="leise">${r.info}</p><form id="rechnerform" class="felder" novalidate>${baue().map(feld)}</form></div><div id="erg"></div></div>
      ${l ? h`<p class="leise">Voreinstellung „${l.name}“: ${C.fmt(l.wert)} ${l.einheit}. Quelle: ${l.quelle}. Änderbar unter <a href="#/mehr/grenzwerte">Grenzwerte</a>.</p>` : ''}`,
    nach(el) {
      const form = el.querySelector('#rechnerform'), aus = el.querySelector('#erg');
      const lese = () => { const o = {}; for (const f of r.felder({ groesse: form.elements.groesse?.value })) { const e = form.elements[f.k]; if (!e) continue; if (f.typ === 'select') o[f.k] = e.value; else { const t = e.value.trim(), w = C.zahl(t); if (t && !Number.isFinite(w)) throw new C.RechenFehler(`„${f.name}“ ist keine Zahl.`); o[f.k] = t ? C.umrechnen(w, form.elements['e_' + f.k]?.value || f.einheit, f.einheit) : undefined; } } return o; };
      const rechne = () => {
        let e; try { e = lese(); } catch (x) { aus.innerHTML = h`<p class="karte leise">${x.message}</p>`.s; return; }
        for (const f of r.felder(e)) if (f.zeige) form.elements[f.k].closest('.feld').hidden = !f.zeige(e);
        try { aus.innerHTML = ergebnisHtml(r.r(e)).s; } catch (x) { if (!(x instanceof C.RechenFehler)) throw x; aus.innerHTML = h`<p class="karte leise">${x.message}</p>`.s; }
      };
      form.onsubmit = e => { e.preventDefault(); document.activeElement?.blur(); };
      form.oninput = e => {
        // Übliche Spannung zur Stromart vorschlagen, aber eigene Eingaben nicht überschreiben
        if (e.target.name === 'netz') { const u = form.elements.U; if (u && ['', '400', '230', '24'].includes(u.value.trim())) u.value = uNetz(e.target.value); }
        if (e.target.name === 'groesse') form.innerHTML = r.felder({ groesse: e.target.value }).map(f => feld({ ...f, wert: f.k === 'wert' ? form.elements.wert.value : f.wert }).s).join('');
        rechne();
      };
      rechne();
    } };
}
