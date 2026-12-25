// Widerstands-Schaltung zum Zusammenbauen (Reihe und Parallel, beliebig verschachtelt).
// Baum: Widerstand { t:'R', nr, v:'Eingabetext', e:'Ω' }  oder Gruppe { t:'reihe'|'parallel', k:[…] }
import { RechenFehler, zahl, fmt, umrechnen, EINHEIT_WAHL } from './calc.js';
import { h, icon, einheitWahl } from './ui.js';
import { ergebnisHtml } from './rechner.js';

// ---------- Baum bearbeiten ----------
export const blaetter = n => n.t === 'R' ? [n] : n.k.flatMap(blaetter);
export function elternVon(wurzel, n) { if (wurzel.t === 'R') return null; if (wurzel.k.includes(n)) return wurzel; for (const x of wurzel.k) { const e = elternVon(x, n); if (e) return e; } return null; }
const freieNr = w => { const s = new Set(blaetter(w).map(b => b.nr)); let i = 1; while (s.has(i)) i++; return i; };
const ersetze = (w, alt, neu) => { const e = elternVon(w, alt); if (!e) return neu; e.k[e.k.indexOf(alt)] = neu; return w; };
// Hängt einen neuen Widerstand in Reihe oder parallel an n. Liefert { wurzel, neu }.
export function haengeAn(wurzel, n, art) {
  const neu = { t: 'R', nr: freieNr(wurzel), v: '', e: 'Ω' }, e = elternVon(wurzel, n);
  if (e?.t === art) e.k.splice(e.k.indexOf(n) + 1, 0, neu);
  else if (n.t === art) n.k.push(neu);
  else wurzel = ersetze(wurzel, n, { t: art, k: [n, neu] });
  return { wurzel, neu };
}
// Entfernt n. Der letzte Widerstand bleibt stehen.
export function entferne(wurzel, n) {
  const e = elternVon(wurzel, n); if (!e) return wurzel;
  e.k.splice(e.k.indexOf(n), 1); if (e.k.length > 1) return wurzel;
  const rest = e.k[0], oma = elternVon(wurzel, e);
  if (oma && rest.t === oma.t) { oma.k.splice(oma.k.indexOf(e), 1, ...rest.k); return wurzel; }
  return ersetze(wurzel, e, rest);
}

// ---------- Rechnen ----------
export function berechne(wurzel, U) {
  const l = blaetter(wurzel), R = new Map(), name = new Map(), schritte = [], teile = []; let g = 0;
  for (const b of l) {
    const v = umrechnen(zahl(b.v), b.e, 'Ω');
    if (!String(b.v).trim()) throw new RechenFehler(`Bitte den Wert von R${b.nr} eingeben.`);
    if (!(v > 0) || !Number.isFinite(v)) throw new RechenFehler(`R${b.nr} muss eine Zahl größer als 0 sein.`);
    R.set(b, v); name.set(b, `R${b.nr}`);
  }
  if (U !== undefined && !(U > 0)) throw new RechenFehler('Die Spannung muss größer als 0 sein.');
  const hoch = n => {
    if (n.t === 'R') return;
    n.k.forEach(hoch); const w = n.k.map(x => R.get(x)), s = n.k.map(x => name.get(x)), reihe = n.t === 'reihe';
    const r = reihe ? w.reduce((a, b) => a + b, 0) : 1 / w.reduce((a, b) => a + 1 / b, 0), nm = n === wurzel ? 'Rges' : `R${String.fromCharCode(97 + g % 26)}${g > 25 ? Math.floor(g / 26) : ''}`;
    if (n !== wurzel) g++;
    R.set(n, r); name.set(n, nm);
    schritte.push(`${nm} (${s.join(', ')} ${reihe ? 'in Reihe' : 'parallel'}) = ${reihe ? w.map(x => fmt(x)).join(' + ') : `1 / (${w.map(x => '1/' + fmt(x)).join(' + ')})`} = ${fmt(r)} Ω`);
  };
  hoch(wurzel); const Rg = R.get(wurzel);
  if (l.length === 1) schritte.push(`Rges = R${l[0].nr} = ${fmt(Rg)} Ω`);
  const erg = [{ name: 'Gesamtwiderstand', wert: Rg, einheit: 'Ω' }];
  if (U) {
    const Ig = U / Rg; erg.push({ name: 'Gesamtstrom', wert: Ig, einheit: 'A' }, { name: 'Gesamtleistung', wert: U * Ig, einheit: 'W' });
    schritte.push(`Iges = U / Rges = ${fmt(U)} V / ${fmt(Rg)} Ω = ${fmt(Ig)} A`);
    const runter = (n, u) => { const i = u / R.get(n); if (n.t === 'R') teile.push({ name: name.get(n), R: R.get(n), U: u, I: i, P: u * i }); else for (const x of n.k) runter(x, n.t === 'reihe' ? i * R.get(x) : u); };
    runter(wurzel, U); teile.sort((a, b) => parseInt(a.name.slice(1)) - parseInt(b.name.slice(1)));
  }
  const arten = new Set(); (function s(n) { if (n.t !== 'R') { arten.add(n.t); n.k.forEach(s); } })(wurzel);
  return { werte: { R: Rg }, ergebnisse: erg, teile, schritte, formeln: [...(arten.has('reihe') ? ['Reihe: R = R1 + R2 + …'] : []), ...(arten.has('parallel') ? ['Parallel: 1/R = 1/R1 + 1/R2 + …'] : []), ...(U ? ['I = U / R,  P = U · I'] : []), ...(!arten.size && !U ? ['R = R1'] : [])],
    hinweise: [...(U ? ['In Reihe fließt überall derselbe Strom, parallel liegt überall dieselbe Spannung an.', 'Vergleiche P mit der zulässigen Leistung laut Datenblatt.'] : []), 'Gilt für reine Widerstände. Brückenschaltungen lassen sich so nicht eingeben.'] };
}

// ---------- Zeichnen ----------
const RB = 108, RO = 34, RU = 34, LUECKE = 8, RAND = 20;
function mass(n, m) {
  if (n.t === 'R') { m.set(n, { b: RB, o: RO, u: RU }); return m; }
  n.k.forEach(x => mass(x, m)); const k = n.k.map(x => m.get(x));
  if (n.t === 'reihe') m.set(n, { b: k.reduce((s, x) => s + x.b, 0), o: Math.max(...k.map(x => x.o)), u: Math.max(...k.map(x => x.u)) });
  else { const ho = k.reduce((s, x) => s + x.o + x.u, 0) + LUECKE * (k.length - 1); m.set(n, { b: Math.max(...k.map(x => x.b)) + 2 * RAND, o: ho / 2, u: ho / 2 }); }
  return m;
}
const wertText = b => String(b.v).trim() ? `${b.v} ${b.e}` : '? Ω';
export function zeichne(wurzel, wahl) {
  const m = mass(wurzel, new Map()), W = m.get(wurzel), B = W.b + 40, H = W.o + W.u + 12, teil = [];
  const linie = (x1, y1, x2, y2) => teil.push(h`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
  const punkt = (x, y) => teil.push(h`<circle class="knoten" cx="${x}" cy="${y}" r="3.500"/>`);
  const mal = (n, x, y) => {
    const s = m.get(n);
    if (n === wahl && n.t !== 'R') teil.push(h`<rect class="rahmen" x="${x + 2}" y="${y - s.o + 1}" width="${s.b - 4}" height="${s.o + s.u - 2}" rx="10"/>`);
    if (n.t === 'R') { const l = x + 24, r = x + s.b - 24; linie(x, y, l, y); linie(r, y, x + s.b, y);
      teil.push(h`<g class="wid ${n === wahl ? 'an' : ''}" data-nr="${n.nr}" tabindex="0" role="button" aria-pressed="${String(n === wahl)}" aria-label="R${n.nr}, ${wertText(n)}"><rect class="ziel" x="${x + 2}" y="${y - s.o}" width="${s.b - 4}" height="${s.o + s.u}"/><rect class="koerper" x="${l}" y="${y - 11}" width="${r - l}" height="22" rx="3"/><text x="${x + s.b / 2}" y="${y - 17}">R${n.nr}</text><text class="w" x="${x + s.b / 2}" y="${y + 27}">${wertText(n)}</text></g>`); }
    else if (n.t === 'reihe') { let p = x; for (const c of n.k) { mal(c, p, y); p += m.get(c).b; } }
    else { let p = y - s.o; const li = x + RAND / 2, re = x + s.b - RAND / 2, ys = [];
      linie(x, y, li, y); linie(re, y, x + s.b, y);
      for (const c of n.k) { const q = m.get(c), cy = p + q.o, cx = x + (s.b - q.b) / 2; linie(li, cy, cx, cy); linie(cx + q.b, cy, re, cy); mal(c, cx, cy); ys.push(cy); p += q.o + q.u + LUECKE; }
      linie(li, ys[0], li, ys[ys.length - 1]); linie(re, ys[0], re, ys[ys.length - 1]); punkt(li, y); punkt(re, y); }
  };
  const y = W.o + 6; linie(6, y, 20, y); linie(20 + W.b, y, B - 6, y); mal(wurzel, 20, y);
  teil.push(h`<circle class="klemme" cx="6" cy="${y}" r="4"/><circle class="klemme" cx="${B - 6}" cy="${y}" r="4"/>`);
  return h`<svg class="schaltbild" width="${B}" height="${H}" viewBox="0 0 ${B} ${H}" role="group" aria-label="Schaltbild mit ${blaetter(wurzel).length} Widerständen">${teil}</svg>`;
}

// ---------- Seite ----------
const SPEICHER = 'elektro-app-schaltung', LEER = () => ({ t: 'R', nr: 1, v: '', e: 'Ω' });
const gueltig = n => !!n && (n.t === 'R' ? Number.isInteger(n.nr) && typeof n.v === 'string' && EINHEIT_WAHL['Ω'].includes(n.e) : ['reihe', 'parallel'].includes(n.t) && Array.isArray(n.k) && n.k.length > 1 && n.k.every(gueltig));
function lade() { try { const d = JSON.parse(localStorage.getItem(SPEICHER)); if (gueltig(d?.w)) return { w: d.w, u: typeof d.u === 'string' ? d.u : '', ue: EINHEIT_WAHL.V.includes(d.ue) ? d.ue : 'V' }; } catch { /* dann eben leer */ } return { w: LEER(), u: '', ue: 'V' }; }

export function schaltungSeite() {
  return { titel: 'Widerstands-Schaltung', zurueck: '#/rechner', html: h`<div class="zwei"><div><p class="leise">Widerstand antippen, Wert eingeben, dann den nächsten in Reihe oder parallel dazuhängen.</p>
      <div class="karte schaltkarte"><div id="bild"></div></div><form id="baukasten" class="karte" novalidate></form>
      <div class="karte"><div class="feld"><label for="f_U">Spannung an der ganzen Schaltung (freiwillig)</label><span class="mitEinheit"><input id="f_U" inputmode="decimal" autocomplete="off"><span id="uEinheit"></span></span><small>Dann siehst du auch Strom, Spannung und Leistung an jedem Widerstand.</small></div></div></div><div id="erg"></div></div>`,
    nach(el) {
      const st = lade(); let wahl = blaetter(st.w)[0];
      const $ = q => el.querySelector(q), bild = $('#bild'), kasten = $('#baukasten'), aus = $('#erg'), fu = $('#f_U');
      $('#uEinheit').innerHTML = einheitWahl('U', 'V', st.ue).s; fu.value = st.u; const ue = $('#uEinheit select');
      const merke = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(st)); } catch { /* nicht schlimm */ } };
      const maleBild = () => { bild.innerHTML = zeichne(st.w, wahl).s; };
      const rechne = () => {
        merke(); let a;
        try { const t = st.u.trim(), U = t ? umrechnen(zahl(t), st.ue, 'V') : undefined; if (t && !Number.isFinite(U)) throw new RechenFehler('Die Spannung ist keine Zahl.'); a = berechne(st.w, U); }
        catch (x) { if (!(x instanceof RechenFehler)) throw x; aus.innerHTML = h`<p class="karte leise">${x.message}</p>`.s; return; }
        aus.innerHTML = h`${ergebnisHtml(a)}${a.teile.length ? h`<section class="karte"><h2>An jedem Widerstand</h2><table><thead><tr><th></th><th>U</th><th>I</th><th>P</th></tr></thead><tbody>${a.teile.map(t => h`<tr><td><b>${t.name}</b></td><td>${fmt(t.U)} V</td><td>${t.I < 0.1 ? `${fmt(t.I * 1000)} mA` : `${fmt(t.I)} A`}</td><td>${fmt(t.P)} W</td></tr>`)}</tbody></table></section>` : ''}`.s;
      };
      const maleKasten = fokus => {
        const r = wahl.t === 'R', e = elternVon(st.w, wahl), namen = blaetter(wahl).map(b => 'R' + b.nr).join(', ');
        kasten.innerHTML = h`<h2>${r ? `R${wahl.nr}` : `Gruppe: ${namen}`}</h2>${r ? h`<div class="messfeld"><label for="rWert">Wert</label><div><input id="rWert" inputmode="decimal" autocomplete="off" enterkeyhint="done" value="${wahl.v}">${einheitWahl('R', 'Ω', wahl.e)}</div></div>` : h`<p class="leise">Ein neuer Widerstand wird an die ganze Gruppe gehängt.</p>`}
          <div class="baureihe"><button type="button" class="k1" data-b="reihe">${icon('plus')}in Reihe</button><button type="button" class="k1" data-b="parallel">${icon('plus')}parallel</button></div>
          <div class="knopfreihe links">${e ? h`<button type="button" class="k2" data-b="gruppe">Ganze Gruppe wählen</button><button type="button" class="kWeg" data-b="weg">${icon('weg')}${r ? `R${wahl.nr}` : 'Gruppe'} löschen</button>` : ''}${st.w.t !== 'R' ? h`<button type="button" class="k3" data-b="neu">Neu anfangen</button>` : ''}</div>`.s;
        if (fokus) kasten.querySelector('#rWert')?.focus();
      };
      const alles = fokus => { maleBild(); maleKasten(fokus); rechne(); };
      const waehle = g => { const n = blaetter(st.w).find(b => b.nr === Number(g.dataset.nr)); if (n) { wahl = n; maleBild(); maleKasten(true); } };
      bild.onclick = ev => { const g = ev.target.closest('.wid'); if (g) waehle(g); };
      bild.onkeydown = ev => { const g = ev.target.closest('.wid'); if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); waehle(g); } };
      kasten.onsubmit = ev => { ev.preventDefault(); document.activeElement?.blur(); };
      kasten.oninput = ev => { if (ev.target.id === 'rWert') wahl.v = ev.target.value.trim(); else if (ev.target.name === 'e_R') wahl.e = ev.target.value; maleBild(); rechne(); };
      kasten.onclick = ev => {
        const b = ev.target.closest('[data-b]')?.dataset.b; if (!b) return;
        if (b === 'reihe' || b === 'parallel') { if (blaetter(st.w).length >= 40) { aus.innerHTML = h`<p class="karte leise">Höchstens 40 Widerstände.</p>`.s; return; } const x = haengeAn(st.w, wahl, b); st.w = x.wurzel; wahl = x.neu; alles(true); bild.querySelector('.an')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
        else if (b === 'gruppe') { wahl = elternVon(st.w, wahl) || wahl; alles(); }
        else if (b === 'weg') { st.w = entferne(st.w, wahl); wahl = blaetter(st.w)[0]; alles(); }
        else { st.w = LEER(); wahl = st.w; alles(); }
      };
      fu.oninput = () => { st.u = fu.value; rechne(); }; ue.onchange = () => { st.ue = ue.value; rechne(); };
      alles();
    } };
}
