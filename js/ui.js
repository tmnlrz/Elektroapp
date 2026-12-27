// Kleine Oberflächen-Helfer: sicheres HTML, Dialoge, Meldungen, Symbole.
import { zahl, fmt, EINHEIT_WAHL } from './calc.js';

class Roh { constructor(s) { this.s = s; } toString() { return this.s; } }
export const roh = s => new Roh(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const teil = v => v instanceof Roh ? v.s : Array.isArray(v) ? v.map(teil).join('') : v === null || v === undefined || v === false || v === true ? '' : esc(v);
// h`<b>${text}</b>` maskiert alles, was nicht selbst aus h`` kommt.
export const h = (s, ...w) => new Roh(s.reduce((a, t, i) => a + t + (i < w.length ? teil(w[i]) : ''), ''));

const P = {
  start: '<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/>', projekte: '<path d="M3 6h7l2 2h9v12H3z"/>', rechner: '<path d="M5 3h14v18H5zM8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  suche: '<circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/>', mehr: '<path d="M4 6h16M4 12h16M4 18h16"/>', plus: '<path d="M12 4v16M4 12h16"/>', messen: '<path d="M4 17a8 8 0 1 1 16 0zM12 17l4-6"/>',
  schrank: '<path d="M5 3h14v17H5zM12 3v17M9 11h1M14 11h1M7 20v2M17 20v2"/>', maschine: '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.9 2.9M15.500 15.500l2.900 2.900M5.600 18.400l2.900-2.900M15.500 8.500l2.900-2.900"/>',
  kreis: '<path d="M13 2 5 13h6l-1 9 8-12h-6z"/>', weg: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>', stift: '<path d="M4 20h4L20 8l-4-4L4 16z"/>', warn: '<path d="M12 3 2 21h20zM12 10v5M12 18v.5"/>',
  sync: '<path d="M20 11a8 8 0 0 0-14.500-4L3 9.500M3 4v5.500h5.500M4 13a8 8 0 0 0 14.500 4l2.500-2.500M21 20v-5.500h-5.500"/>', ok: '<path d="m4 12 6 6L20 6"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.5"/>', zurueck: '<path d="m15 4-8 8 8 8"/>', pfeil: '<path d="m9 4 8 8-8 8"/>', datei: '<path d="M6 2h8l5 5v15H6zM14 2v6h5"/>', werkzeug: '<path d="M14.500 6.500a4 4 0 0 1 5-3.800l-2.500 2.500 1.800 1.800 2.500-2.500a4 4 0 0 1-5.300 4.800L8 17.300a2 2 0 0 1-3-2.800z"/>', lesen: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5"/>', laden: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'
};
export const icon = n => roh(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`);

export function meldung(text, fehler) {
  const m = document.getElementById('meldung');
  m.textContent = text; m.className = fehler ? 'an fehler' : 'an';
  clearTimeout(meldung.t); meldung.t = setTimeout(() => { m.className = ''; }, fehler ? 7000 : 3200);
}

// ---------- Formularfelder ----------
// Feld: { k, name, typ:'text'|'zahl'|'select'|'text+'|'check'|'zeit', wert, opt, pflicht, einheit, hilfe }
export function feld(f) {
  const id = 'f_' + f.k, w = f.wert ?? '';
  const hilfe = f.hilfe ? h`<small>${f.hilfe}</small>` : '';
  if (f.typ === 'check') return h`<label class="check"><input type="checkbox" name="${f.k}" ${w ? roh('checked') : ''}><span>${f.name}</span></label>`;
  let e;
  if (f.typ === 'select') e = h`<select id="${id}" name="${f.k}">${f.opt.map(([v, n]) => h`<option value="${v}" ${String(v) === String(w) ? roh('selected') : ''}>${n}</option>`)}</select>`;
  else if (f.typ === 'text+') e = h`<textarea id="${id}" name="${f.k}" rows="5">${w}</textarea>`;
  else if (f.typ === 'zeit') e = h`<input id="${id}" name="${f.k}" type="datetime-local" value="${lokalZeit(w || Date.now())}">`;
  else if (f.typ === 'zahl') e = h`<span class="mitEinheit"><input id="${id}" name="${f.k}" inputmode="decimal" autocomplete="off" value="${w === '' ? '' : typeof w === 'number' ? eingabe(w) : w}">${f.wahl && EINHEIT_WAHL[f.einheit] ? einheitWahl(f.k, f.einheit) : h`<i>${f.einheit || ''}</i>`}</span>`;
  else e = h`<input id="${id}" name="${f.k}" autocomplete="off" maxlength="200" value="${w}">`;
  return h`<div class="feld ${f.breit ? 'breit' : ''}"><label for="${id}">${f.name}${f.pflicht ? ' *' : ''}</label>${e}${hilfe}</div>`;
}
export const einheitWahl = (k, basis, gewaehlt = basis) => h`<select class="einheit" name="e_${k}" aria-label="Einheit">${EINHEIT_WAHL[basis].map(x => h`<option ${x === gewaehlt ? roh('selected') : ''}>${x}</option>`)}</select>`;
export const eingabe = n => Number.isFinite(n) ? String(n).replace('.', ',') : '';
export const lokalZeit = ts => { const d = new Date(ts); return new Date(ts - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

export function lies(form, felder) {
  const o = {};
  for (const f of felder) {
    const e = form.elements[f.k]; if (!e) continue;
    if (f.typ === 'check') { o[f.k] = e.checked; continue; }
    const t = e.value.trim();
    if (f.pflicht && !t) { e.focus(); throw new Error(`Bitte „${f.name}“ ausfüllen.`); }
    if (f.typ === 'zahl') {
      if (!t) { o[f.k] = undefined; continue; }
      const z = zahl(t);
      if (!Number.isFinite(z) || (z < 0 && !f.neg) || (f.max && z > f.max) || (f.min !== undefined && z < f.min) || (f.ganz && !Number.isInteger(z))) { e.focus(); throw new Error(`„${f.name}“ ist keine passende Zahl.`); }
      o[f.k] = z;
    } else if (f.typ === 'zeit') { const ts = new Date(t).getTime(); if (!Number.isFinite(ts)) { e.focus(); throw new Error('Bitte Datum und Uhrzeit prüfen.'); } o[f.k] = ts; }
    else o[f.k] = t;
  }
  return o;
}

// Dialog mit Formular. Liefert die Werte oder null bei Abbruch.
export function dialog({ titel, felder = [], inhalt = '', ok = 'Speichern', gefahr, abbrechen = 'Abbrechen', pruefe }) {
  return new Promise(fertig => {
    const d = document.createElement('dialog');
    d.innerHTML = h`<form novalidate><h2>${titel}</h2>${inhalt}<div class="felder">${felder.map(feld)}</div><p class="fehlertext" role="alert"></p>
      <div class="knopfreihe"><button type="button" class="k2" data-ab>${abbrechen}</button><button type="submit" class="${gefahr ? 'kGefahr' : 'k1'}">${ok}</button></div></form>`.s;
    let erg = null, aus = false; const ende = () => { if (aus) return; aus = true; if (d.open) d.close(); d.remove(); fertig(erg); }; // nicht auf das close-Ereignis warten, das kommt manchmal spät
    d.querySelector('[data-ab]').onclick = ende;
    d.querySelector('form').onsubmit = e => { e.preventDefault(); try { const w = lies(e.target, felder); pruefe?.(w); erg = w; ende(); } catch (x) { d.querySelector('.fehlertext').textContent = x.message; } };
    d.onclose = ende;
    document.body.append(d); d.showModal();
  });
}
export const frage = (titel, text, ok, gefahr) => dialog({ titel, inhalt: h`<p>${text}</p>`, ok, gefahr }).then(x => x !== null);

export function ladeHerunter(blob, name) {
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
}
export const dateiname = s => s.replace(/[^\wäöüÄÖÜß.-]+/g, '_').slice(0, 80) || 'Datei';
// CSV für Excel: ="..." verhindert, dass Bezeichnungen wie -X1 als Formel gelesen werden.
export function csv(kopf, zeilen) {
  const z = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s)) s = `="${s.replace(/"/g, '""')}"`; return '"' + s.replace(/"/g, '""') + '"'; };
  return new Blob(['\ufeff' + [kopf, ...zeilen].map(r => r.map(z).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
}
export const groesse = b => b > 1048576 ? fmt(b / 1048576, 3) + ' MB' : fmt(Math.max(1, b / 1024), 3) + ' KB';
export const leer = (text, knopf = '') => h`<div class="leer"><p>${text}</p>${knopf}</div>`;
