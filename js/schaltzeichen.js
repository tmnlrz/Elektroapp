// Schaltzeichen und Zeichnung: Aussehen, Anschlüsse, Leitungen, Ausgabe als SVG und PDF, Auswertung für die Messpunkte.
// Zeichnung: { blaetter: [{ name, teile: [{ t, x, y, n, b, a }], leit: [{ a, b, v }], texte: [{ x, y, s, g }] }] }
// n = Kennzeichen, b = Bezeichnung, a = Anschlussnummern, v = Leitung zuerst senkrecht. Raster 20, Blatt 1188 × 840.
import { h, roh, esc } from './ui.js';
import { Pdf, breite } from './pdf.js';

export const R = 20, B = 1188, H = 840, MIME = 'application/x-elektro-zeichnung';
// Grundformen: l Linie, d gestrichelt, p Linienzug, f gefüllt, r Rechteck, t Text [x, y, Text, Größe, Ausrichtung, fett]
const l = (a, b, c, d) => ['l', a, b, c, d], str = (a, b, c, d) => ['d', a, b, c, d], p = (...q) => ['p', q], r = (x, y, b, hh) => ['r', x, y, b, hh], t = (x, y, s, g = 11, a = 'start', f = false) => ['t', x, y, s, g, a, f];
const bogen = (cx, cy, ra, von, bis, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const w = (von + (bis - von) * i / n) * Math.PI / 180; return [cx + ra * Math.cos(w), cy + ra * Math.sin(w)]; });
const kreis = (x, y, ra) => ['p', bogen(x, y, ra, 0, 360, 24)], punkt = (x, y, ra = 3.5) => ['f', bogen(x, y, ra, 0, 360, 12)];
let BET = false; // in der Simulation: Kontakt anders zeichnen als in Ruhe
const no = (x = 0) => [l(x, 0, x, 18), BET ? l(x, 42, x, 18) : l(x, 42, x - 13, 16), l(x, 42, x, 60)], nc = (x = 0) => [l(x, 0, x, 18), l(x, 18, x + 13, 18), BET ? l(x, 42, x + 21, 20) : l(x, 42, x + 11, 13), l(x, 42, x, 60)];
const taste = zu => [str(-50, 29, zu ? 4 : -7, 29), p([-44, 20], [-50, 20], [-50, 38], [-44, 38])], sich = x => [r(x - 6, 12, 12, 36), l(x, 0, x, 60)];
const verz = zu => [l(-24, 27, zu ? 4 : -8, 27), l(-24, 31, zu ? 5 : -6, 31), ['p', bogen(-14, 29, 12, 130, 230)]], drei = f => [0, 40, 80].flatMap(f);
const halb = x => ['p', bogen(x, 14, 4, -90, 90)], kreuz = x => [l(x - 4, 14, x + 4, 22), l(x + 4, 14, x - 4, 22)], thermo = x => [p([x, 0], [x, 18], [x - 10, 18], [x - 10, 42], [x, 42], [x, 60])];
const P2 = [[0, 0], [0, 60]], P6 = [[0, 0], [0, 60], [40, 0], [40, 60], [80, 0], [80, 60]], HK = ['1', '2', '3', '4', '5', '6'], PA = [[0, 1], [2, 3], [4, 5]];
const verzR = zu => [l(-20, 27, zu ? 4 : -8, 27), l(-20, 31, zu ? 5 : -6, 31), ['p', bogen(-32, 29, 12, -50, 50)]];
const oval = (x, y, a, b) => ['p', Array.from({ length: 25 }, (_, i) => [x + a * Math.cos(i * Math.PI / 12), y + b * Math.sin(i * Math.PI / 12)])], rolle = x => p([x, 29], [x - 13, 22], [x - 13, 36], [x, 29]), fuehler = (s, zu) => [str(-28, 29, zu ? 4 : -7, 29), r(-48, 19, 20, 20), t(-38, 34, s, 13, 'middle')];
const zu4 = [[0, 0], [60, 0], [0, 80], [60, 80]], ein3 = [[0, 0], [40, 0], [80, 0]], stummel = (...q) => q.map(([x, a, b]) => l(x, a, x, b));
const wickl = (y, s) => ['p', [0, 1, 2].flatMap(i => bogen(10 + i * 20, y, 10, 180, s ? 360 : 0, 8))];

// g Gruppe, name Bezeichnung, kz Kennbuchstabe, pins Anschlüsse, paar zusammengehörige Anschlüsse, box Umriss, z Aussehen, eig Hauptteil (bestimmt den Namen), art Kontaktart
export const ZEICHEN = {
  potenzial: { g: 'Anschluss', name: 'Potenzial', kurz: 'L1 / +24 V', pins: [[0, 0]], box: [-10, -10, 10, 10], z: () => [kreis(0, 0, 4)] },
  klemme: { g: 'Anschluss', name: 'Klemme', kz: 'X', pins: [[0, 0]], nr: ['1'], box: [-10, -10, 10, 10], z: () => [kreis(0, 0, 5)] },
  punkt: { g: 'Anschluss', name: 'Klemmpunkt', pins: [[0, 0]], box: [-9, -9, 9, 9], z: () => [punkt(0, 0, 4.5)] },
  klemmleiste: { g: 'Anschluss', name: 'Klemmleiste', kurz: 'Klemmleiste (5 Klemmen)', macro: ['', '', '', '', ''], pins: [], box: [-10, -10, 130, 10], z: () => [0, 30, 60, 90, 120].map(x => kreis(x, 0, 6)) },
  klemmen3: { g: 'Anschluss', name: 'Klemmen L, N, PE', macro: ['L', 'N', 'PE'], pins: [], box: [-10, -20, 90, 10], z: () => [0, 40, 80].flatMap((x, i) => [kreis(x, 0, 6), t(x, -10, ['L', 'N', 'PE'][i], 13, 'middle')]) },
  klemmenl: { g: 'Anschluss', name: 'Klemmen L1, L2, L3', macro: ['L1', 'L2', 'L3'], pins: [], box: [-10, -20, 90, 10], z: () => [0, 40, 80].flatMap((x, i) => [kreis(x, 0, 6), t(x, -10, 'L' + (i + 1), 13, 'middle')]) },
  klemmen5: { g: 'Anschluss', name: 'Klemmen L1, L2, L3, N, PE', macro: ['L1', 'L2', 'L3', 'N', 'PE'], pins: [], box: [-10, -20, 150, 10], z: () => ['L1', 'L2', 'L3', 'N', 'PE'].flatMap((s, i) => [kreis(i * 35, 0, 6), t(i * 35, -10, s, 13, 'middle')]) },
  ein230: { g: 'Einspeisung', name: 'Einspeisung 230 V', oben: true, pins: [[0, 0], [0, 20], [0, 40]], nr: ['L1', 'N', 'PE'], box: [-90, -14, 4, 54], z: () => [r(-90, -14, 80, 68), t(-50, 16, '230 V', 15, 'middle', true), t(-50, 34, '1 ~ 50 Hz', 10, 'middle'), ...[0, 20, 40].map(y => l(-10, y, 0, y))] },
  ein400: { g: 'Einspeisung', name: 'Einspeisung 400 V', oben: true, pins: [[0, 0], [0, 20], [0, 40], [0, 60], [0, 80]], nr: ['L1', 'L2', 'L3', 'N', 'PE'], box: [-90, -14, 4, 94], z: () => [r(-90, -14, 80, 108), t(-50, 36, '400 V', 15, 'middle', true), t(-50, 54, '3 ~ 50 Hz', 10, 'middle'), ...[0, 20, 40, 60, 80].map(y => l(-10, y, 0, y))] },
  dc24: { g: 'Einspeisung', name: 'Einspeisung 24 V DC', oben: true, pins: [[0, 0], [0, 40]], nr: ['+24 V', '0 V'], box: [-90, -14, 4, 54], z: () => [r(-90, -14, 80, 68), t(-50, 26, '24 V DC', 14, 'middle', true), ...[0, 40].map(y => l(-10, y, 0, y))] },
  erde: { g: 'Anschluss', name: 'Schutzleiter', pins: [[0, 0]], box: [-14, 0, 14, 32], z: () => [l(0, 0, 0, 16), l(-14, 16, 14, 16), l(-9, 22, 9, 22), l(-4, 28, 4, 28)] },
  sicherung3: { g: 'Schutz', name: 'Sicherung 3-polig', kz: 'F', eig: true, pins: P6, nr: HK, paar: PA, box: [-10, 0, 90, 60], z: () => drei(sich) },
  sicherung1: { g: 'Schutz', name: 'Sicherung', kz: 'F', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-10, 0, 10, 60], z: () => sich(0) },
  ls3: { g: 'Schutz', name: 'Leistungsschalter 3-polig', kurz: 'LS 3-polig', kz: 'F', eig: true, pins: P6, nr: HK, paar: PA, box: [-16, 0, 90, 60], z: () => [...drei(x => [...no(x), ...kreuz(x)]), str(-7, 29, 73, 29)] },
  ls1: { g: 'Schutz', name: 'LS-Schalter', kz: 'F', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-16, 0, 10, 60], z: () => [...no(), ...kreuz(0)] },
  ls4: { g: 'Schutz', name: 'Leistungsschalter 4-polig', kurz: 'LS 4-polig (L1, L2, L3, N)', kz: 'F', eig: true, pins: [...P6, [120, 0], [120, 60]], nr: [...HK, 'N', 'N'], paar: PA, box: [-16, 0, 130, 60], z: () => [...[0, 40, 80, 120].flatMap(x => [...no(x), ...kreuz(x)]), str(-7, 29, 113, 29)] },
  ls2: { g: 'Schutz', name: 'LS-Schalter 1-polig + N', kurz: 'LS 1-polig + N', kz: 'F', eig: true, pins: [[0, 0], [0, 60], [40, 0], [40, 60]], nr: ['1', '2', 'N', 'N'], paar: [[0, 1]], box: [-16, 0, 50, 60], z: () => [...no(0), ...kreuz(0), ...no(40), str(-7, 29, 33, 29)] },
  fils: { g: 'Schutz', name: 'FI/LS-Schalter', kurz: 'FI/LS kombiniert', kz: 'F', eig: true, pins: [[0, 0], [0, 60], [40, 0], [40, 60]], nr: ['1', '2', 'N', 'N'], paar: [[0, 1]], box: [-16, 0, 58, 60], z: () => [...no(0), ...kreuz(0), ...no(40), str(-7, 29, 33, 29), oval(20, 50, 34, 5)] },
  mss3: { g: 'Schutz', name: 'Motorschutzschalter', kz: 'F', eig: true, pins: [[0, 0], [0, 100], [40, 0], [40, 100], [80, 0], [80, 100]], nr: HK, paar: PA, box: [-20, 0, 98, 100], z: () => [...drei(x => [...no(x), ...kreuz(x), p([x, 60], [x, 66], [x - 9, 66], [x - 9, 84], [x, 84], [x, 100])]), str(-7, 29, 73, 29), r(-20, 60, 118, 30)] },
  fi2: { g: 'Schutz', name: 'FI-Schutzschalter 2-polig', kurz: 'FI 2-polig', kz: 'F', eig: true, pins: [[0, 0], [0, 60], [40, 0], [40, 60]], nr: ['1', '2', 'N', 'N'], paar: [[0, 1]], box: [-16, 0, 58, 60], z: () => [...no(0), ...no(40), str(-7, 29, 33, 29), oval(20, 50, 34, 5)] },
  fi4: { g: 'Schutz', name: 'FI-Schutzschalter 4-polig', kurz: 'FI 4-polig', kz: 'F', eig: true, pins: [...P6, [120, 0], [120, 60]], nr: [...HK, 'N', 'N'], paar: PA, box: [-16, 0, 138, 60], z: () => [...[0, 40, 80, 120].flatMap(x => no(x)), str(-7, 29, 113, 29), oval(60, 50, 76, 5)] },
  haupts3: { g: 'Schutz', name: 'Hauptschalter', kz: 'Q', eig: true, pins: P6, nr: HK, paar: PA, box: [-52, 0, 90, 60], z: () => [...drei(x => [...no(x), l(x - 6, 18, x + 6, 18), kreis(x, 14, 3)]), str(-44, 29, 73, 29), p([-50, 20], [-44, 20], [-44, 38], [-38, 38])] },
  ableiter: { g: 'Schutz', name: 'Überspannungsableiter', kz: 'F', eig: true, pins: P2, nr: ['L', 'PE'], box: [-14, 0, 14, 60], z: () => [r(-9, 14, 18, 32), l(0, 0, 0, 24), ['f', [[-4, 20], [4, 20], [0, 28]]], ['f', [[-4, 40], [4, 40], [0, 32]]], l(0, 36, 0, 60)] },
  ueberlast3: { g: 'Schutz', name: 'Motorschutzrelais', kz: 'F', eig: true, pins: P6, nr: HK, paar: PA, box: [-20, 6, 98, 54], z: () => [...drei(thermo), r(-20, 8, 118, 44)] },
  ueberlastk: { g: 'Schutz', name: 'Kontakt vom Motorschutz', kurz: 'Motorschutz-Kontakt', folgt: 'ueberlast3', kz: 'F', art: 'oeffner', pins: P2, nr: ['95', '96'], paar: [[0, 1]], box: [-42, 0, 16, 60], z: () => [...nc(), str(-30, 29, 4, 29), p([-30, 22], [-42, 22], [-42, 36], [-30, 36], [-30, 29])] },
  haupt3: { g: 'Schütz', name: 'Hauptkontakte', folgt: 'spule', kz: 'K', pins: P6, nr: HK, paar: PA, box: [-16, 0, 90, 60], z: () => [...drei(x => [...no(x), halb(x)]), str(-7, 29, 73, 29)] },
  spule: { g: 'Schütz', name: 'Schütz', kurz: 'Schützspule', kz: 'K', eig: true, pins: P2, nr: ['A1', 'A2'], paar: [[0, 1]], box: [-20, 0, 20, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), l(0, 44, 0, 60)] },
  schliesser: { g: 'Schütz', name: 'Schließer', folgt: 'spule', kz: 'K', art: 'schliesser', zi: '34', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-16, 0, 10, 60], z: () => no() },
  oeffner: { g: 'Schütz', name: 'Öffner', folgt: 'spule', kz: 'K', art: 'oeffner', zi: '12', pins: P2, nr: ['21', '22'], paar: [[0, 1]], box: [-10, 0, 16, 60], z: () => nc() },
  haupt1: { g: 'Schütz', name: 'Hauptkontakt 1-polig', folgt: 'spule', kz: 'K', pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-16, 0, 10, 60], z: () => [...no(), halb(0)] },
  wechsler: { g: 'Schütz', name: 'Wechsler', folgt: 'spule', kz: 'K', zi: '124', pins: [[0, 60], [20, 0], [-20, 0]], nr: ['11', '12', '14'], paar: [[0, 1], [0, 2]], box: [-26, 0, 28, 60], z: () => [l(0, 60, 0, 42), BET ? l(0, 42, -13, 13) : l(0, 42, 13, 13), l(20, 0, 20, 18), l(20, 18, 8, 18), l(-20, 0, -20, 18), l(-20, 18, -10, 18)] },
  halbleiter: { g: 'Schütz', name: 'Halbleiterrelais', kz: 'K', eig: true, pins: zu4, nr: ['A1', 'A2', '1', '2'], box: [-20, 0, 80, 80], z: () => [...stummel([0, 0, 14], [60, 0, 14], [0, 66, 80], [60, 66, 80]), r(-20, 14, 100, 52), ['f', [[22, 26], [38, 26], [30, 38]]], l(21, 38, 39, 38), str(30, 42, 30, 50), l(8, 60, 22, 52), l(22, 60, 52, 60)] },
  spulev: { g: 'Zeitrelais', name: 'Zeitrelais', kurz: 'Zeitrelais-Spule', kz: 'K', eig: true, pins: P2, nr: ['A1', 'A2'], paar: [[0, 1]], box: [-36, 0, 20, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), r(-36, 16, 16, 28), l(-36, 16, -20, 44), l(-20, 16, -36, 44), l(0, 44, 0, 60)] },
  schliesserv: { g: 'Zeitrelais', name: 'Schließer verzögert', folgt: 'spulev', kz: 'K', art: 'schliesser', zi: '78', pins: P2, nr: ['17', '18'], paar: [[0, 1]], box: [-28, 0, 10, 60], z: () => [...no(), ...verz(false)] },
  oeffnerv: { g: 'Zeitrelais', name: 'Öffner verzögert', folgt: 'spulev', kz: 'K', art: 'oeffner', zi: '56', pins: P2, nr: ['15', '16'], paar: [[0, 1]], box: [-28, 0, 16, 60], z: () => [...nc(), ...verz(true)] },
  spuleb: { g: 'Zeitrelais', name: 'Zeitrelais', kurz: 'Blinkrelais (Taktgeber)', kz: 'K', eig: true, pins: P2, nr: ['A1', 'A2'], paar: [[0, 1]], box: [-40, 0, 20, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), r(-40, 16, 20, 28), p([-37, 36], [-33, 36], [-33, 24], [-28, 24], [-28, 36], [-23, 36]), l(0, 44, 0, 60)] },
  spules: { g: 'Zeitrelais', name: 'Stromstoßschalter', kz: 'K', eig: true, pins: P2, nr: ['A1', 'A2'], paar: [[0, 1]], box: [-20, 0, 20, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), p([-12, 36], [-3, 36], [-3, 24], [3, 24], [3, 36], [12, 36]), l(0, 44, 0, 60)] },
  spuler: { g: 'Zeitrelais', name: 'Zeitrelais', kurz: 'Zeitrelais-Spule rückfallverzögert', kz: 'K', eig: true, pins: P2, nr: ['A1', 'A2'], paar: [[0, 1]], box: [-36, 0, 20, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), ['f', [[-36, 16], [-20, 16], [-20, 44], [-36, 44]]], l(0, 44, 0, 60)] },
  schliesserr: { g: 'Zeitrelais', name: 'Schließer rückfallverzögert', folgt: 'spuler', kz: 'K', art: 'schliesser', zi: '78', pins: P2, nr: ['17', '18'], paar: [[0, 1]], box: [-28, 0, 10, 60], z: () => [...no(), ...verzR(false)] },
  oeffnerr: { g: 'Zeitrelais', name: 'Öffner rückfallverzögert', folgt: 'spuler', kz: 'K', art: 'oeffner', zi: '56', pins: P2, nr: ['15', '16'], paar: [[0, 1]], box: [-28, 0, 16, 60], z: () => [...nc(), ...verzR(true)] },
  tasters: { g: 'Taster', name: 'Taster', kurz: 'Taster Schließer', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-52, 0, 10, 60], z: () => [...no(), ...taste(false)] },
  tastero: { g: 'Taster', name: 'Taster', kurz: 'Taster Öffner', kz: 'S', eig: true, art: 'oeffner', pins: P2, nr: ['11', '12'], paar: [[0, 1]], box: [-52, 0, 16, 60], z: () => [...nc(), ...taste(true)] },
  nothalt: { g: 'Taster', name: 'Not-Halt-Taster', kz: 'S', eig: true, art: 'oeffner', pins: P2, nr: ['11', '12'], paar: [[0, 1]], box: [-58, 0, 16, 60], z: () => [...nc(), str(-46, 29, 4, 29), ['p', bogen(-46, 29, 12, 90, 270)], l(-46, 17, -46, 41)] },
  schalter: { g: 'Taster', name: 'Schalter', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-52, 0, 10, 60], z: () => [...no(), str(-44, 29, -7, 29), p([-50, 20], [-44, 20], [-44, 38], [-38, 38])] },
  schluessel: { g: 'Taster', name: 'Schlüsselschalter', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-56, 0, 10, 60], z: () => [...no(), str(-42, 29, -7, 29), kreis(-48, 25, 6), l(-48, 31, -48, 42)] },
  ends: { g: 'Sensoren', name: 'Endschalter', kurz: 'Endschalter Schließer', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-24, 0, 10, 60], z: () => [...no(), rolle(-7)] },
  endo: { g: 'Sensoren', name: 'Endschalter', kurz: 'Endschalter Öffner', kz: 'S', eig: true, art: 'oeffner', pins: P2, nr: ['11', '12'], paar: [[0, 1]], box: [-14, 0, 16, 60], z: () => [...nc(), rolle(4)] },
  druck: { g: 'Sensoren', name: 'Druckschalter', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-50, 0, 10, 60], z: () => [...no(), ...fuehler('p')] },
  thermostat: { g: 'Sensoren', name: 'Thermostat', kz: 'S', eig: true, art: 'oeffner', pins: P2, nr: ['11', '12'], paar: [[0, 1]], box: [-50, 0, 16, 60], z: () => [...nc(), ...fuehler('T', true)] },
  schwimmer: { g: 'Sensoren', name: 'Schwimmerschalter', kz: 'S', eig: true, art: 'schliesser', pins: P2, nr: ['13', '14'], paar: [[0, 1]], box: [-50, 0, 10, 60], z: () => [...no(), str(-30, 29, -7, 29), kreis(-38, 29, 8), l(-50, 29, -26, 29)] },
  naeherung: { g: 'Sensoren', name: 'Näherungsschalter', kz: 'B', eig: true, pins: [[0, 0], [0, 80], [40, 80]], nr: ['BN', 'BU', 'BK'], box: [-20, 0, 60, 80], z: () => [...stummel([0, 0, 14], [0, 66, 80], [40, 66, 80]), r(-20, 14, 80, 52), p([20, 24], [36, 40], [20, 56], [4, 40], [20, 24]), l(13, 40, 27, 40)] },
  licht: { g: 'Sensoren', name: 'Lichtschranke', kz: 'B', eig: true, pins: [[0, 0], [0, 80], [40, 80]], nr: ['BN', 'BU', 'BK'], box: [-20, 0, 60, 80], z: () => [...stummel([0, 0, 14], [0, 66, 80], [40, 66, 80]), r(-20, 14, 80, 52), l(2, 32, 34, 32), ['f', [[34, 27], [34, 37], [42, 32]]], l(2, 48, 34, 48), ['f', [[34, 43], [34, 53], [42, 48]]]] },
  motor: { g: 'Verbraucher', pe: 3, name: 'Drehstrommotor', kz: 'M', eig: true, pins: [[0, 0], [40, 0], [80, 0], [100, 60]], nr: ['U1', 'V1', 'W1', 'PE'], box: [-6, 0, 100, 106], z: () => [l(0, 0, 0, 40), l(40, 0, 40, 15), l(80, 0, 80, 40), kreis(40, 60, 45), l(85, 60, 100, 60), t(40, 59, 'M', 20, 'middle', true), t(40, 79, '3 ~', 14, 'middle')] },
  motor6: { g: 'Verbraucher', pe: 6, name: 'Drehstrommotor', kurz: 'Motor mit 6 Klemmen (Stern-Dreieck)', kz: 'M', eig: true, pins: [...ein3, [0, 120], [40, 120], [80, 120], [100, 60]], nr: ['U1', 'V1', 'W1', 'W2', 'U2', 'V2', 'PE'], box: [-6, 0, 100, 120], z: () => [...stummel([0, 0, 40], [40, 0, 15], [80, 0, 40], [0, 80, 120], [40, 105, 120], [80, 80, 120]), kreis(40, 60, 45), l(85, 60, 100, 60), t(40, 59, 'M', 20, 'middle', true), t(40, 79, '3 ~', 14, 'middle')] },
  motor1: { g: 'Verbraucher', pe: 2, name: 'Wechselstrommotor', kz: 'M', eig: true, pins: [[0, 0], [40, 0], [80, 60]], nr: ['L', 'N', 'PE'], box: [-16, 0, 80, 96], z: () => [...stummel([0, 0, 31], [40, 0, 31]), kreis(20, 60, 35), l(55, 60, 80, 60), t(20, 59, 'M', 20, 'middle', true), t(20, 78, '1 ~', 14, 'middle')] },
  motorg: { g: 'Verbraucher', name: 'Gleichstrommotor', kz: 'M', eig: true, pins: [[0, 0], [40, 0]], nr: ['+', '−'], box: [-16, 0, 56, 96], z: () => [...stummel([0, 0, 31], [40, 0, 31]), kreis(20, 60, 35), t(20, 59, 'M', 20, 'middle', true), t(20, 78, '=', 16, 'middle')] },
  heizung: { g: 'Verbraucher', name: 'Heizung', kz: 'E', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-10, 0, 10, 60], z: () => [l(0, 0, 0, 10), r(-8, 10, 16, 40), l(-8, 20, 8, 20), l(-8, 30, 8, 30), l(-8, 40, 8, 40), l(0, 50, 0, 60)] },
  hupe: { g: 'Verbraucher', name: 'Hupe', kz: 'H', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-20, 0, 20, 60], z: () => [l(0, 0, 0, 14), r(-9, 14, 18, 32), p([9, 20], [20, 12], [20, 48], [9, 40]), l(0, 46, 0, 60)] },
  steckdose: { g: 'Verbraucher', pe: 2, name: 'Steckdose', kz: 'X', eig: true, pins: ein3, nr: ['L', 'N', 'PE'], box: [-16, 0, 96, 54], z: () => [...stummel([0, 0, 24], [40, 0, 14], [80, 0, 24]), ['p', [...bogen(40, 54, 40, 180, 360, 16)]], l(-10, 54, 90, 54), l(0, 24, 14, 24), l(80, 24, 66, 24)] },
  lampe: { g: 'Verbraucher', name: 'Meldeleuchte', kz: 'H', eig: true, pins: P2, nr: ['X1', 'X2'], paar: [[0, 1]], box: [-16, 0, 16, 60], z: () => [l(0, 0, 0, 16), kreis(0, 30, 14), l(-10, 20, 10, 40), l(10, 20, -10, 40), l(0, 44, 0, 60)] },
  ventil: { g: 'Verbraucher', name: 'Magnetventil', kz: 'Y', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-20, 0, 36, 60], z: () => [l(0, 0, 0, 16), r(-20, 16, 40, 28), l(-20, 44, 20, 16), l(0, 44, 0, 60)] },
  trafo: { g: 'Versorgung', name: 'Trafo', kz: 'T', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['1', '2', '3', '4'], box: [-10, 0, 70, 80], z: () => [l(0, 0, 0, 28), l(60, 0, 60, 28), wickl(28, false), l(-4, 41, 64, 41), wickl(54, true), l(0, 54, 0, 80), l(60, 54, 60, 80)] },
  netzteil: { g: 'Versorgung', name: 'Netzteil', kz: 'T', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['L', 'N', '+', '−'], box: [-20, 0, 80, 80], z: () => [l(0, 0, 0, 14), l(60, 0, 60, 14), r(-20, 14, 100, 52), l(-20, 66, 80, 14), t(6, 34, '~', 16, 'middle'), t(56, 58, '=', 16, 'middle'), l(0, 66, 0, 80), l(60, 66, 60, 80)] },
  gleichrichter: { g: 'Versorgung', name: 'Gleichrichter', kz: 'V', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['~', '~', '+', '−'], box: [-20, 0, 80, 80], z: () => [l(0, 0, 0, 14), l(60, 0, 60, 14), r(-20, 14, 100, 52), l(10, 40, 50, 40), ['f', [[22, 31], [22, 49], [37, 40]]], l(37, 30, 37, 50), l(0, 66, 0, 80), l(60, 66, 60, 80)] },
  batterie: { g: 'Versorgung', name: 'Batterie', kz: 'G', eig: true, pins: P2, nr: ['+', '−'], box: [-16, 0, 16, 60], z: () => [l(0, 0, 0, 24), l(-14, 24, 14, 24), l(-7, 32, 7, 32), l(0, 32, 0, 60)] },
  fu: { g: 'Antrieb und SPS', pe: 6, name: 'Frequenzumrichter', kz: 'T', eig: true, pins: [...ein3, [0, 120], [40, 120], [80, 120], [120, 60]], nr: ['L1', 'L2', 'L3', 'U', 'V', 'W', 'PE'], box: [-20, 0, 120, 120], z: () => [...stummel([0, 0, 14], [40, 0, 14], [80, 0, 14], [0, 106, 120], [40, 106, 120], [80, 106, 120]), r(-20, 14, 120, 92), l(-20, 106, 100, 14), l(100, 60, 120, 60), t(10, 46, '3 ~', 15, 'middle'), t(70, 88, '3 ~', 15, 'middle')] },
  sanft: { g: 'Antrieb und SPS', name: 'Sanftanlasser', kz: 'T', eig: true, pins: [...ein3, [0, 120], [40, 120], [80, 120]], nr: ['1', '3', '5', '2', '4', '6'], box: [-20, 0, 100, 120], z: () => [...stummel([0, 0, 14], [40, 0, 14], [80, 0, 14], [0, 106, 120], [40, 106, 120], [80, 106, 120]), r(-20, 14, 120, 92), l(0, 84, 0, 34), l(0, 84, 80, 84), p([0, 84], [36, 44], [80, 44])] },
  spse: { g: 'Antrieb und SPS', name: 'SPS Eingänge', kz: 'A', eig: true, pins: [...ein3, [120, 0]], nr: ['I0.0', 'I0.1', 'I0.2', 'I0.3'], box: [-20, 0, 140, 60], z: () => [...stummel([0, 0, 16], [40, 0, 16], [80, 0, 16], [120, 0, 16]), r(-20, 16, 160, 44), t(60, 44, 'SPS Eingang', 14, 'middle')] },
  spsa: { g: 'Antrieb und SPS', name: 'SPS Ausgänge', kz: 'A', eig: true, pins: [[0, 60], [40, 60], [80, 60], [120, 60]], nr: ['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3'], box: [-20, 0, 140, 60], z: () => [...stummel([0, 44, 60], [40, 44, 60], [80, 44, 60], [120, 44, 60]), r(-20, 0, 160, 44), t(60, 27, 'SPS Ausgang', 14, 'middle')] },
  widerstand: { g: 'Elektronik', name: 'Widerstand', kz: 'R', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-10, 0, 10, 60], z: () => [l(0, 0, 0, 14), r(-6, 14, 12, 32), l(0, 46, 0, 60)] },
  kondensator: { g: 'Elektronik', name: 'Kondensator', kz: 'C', eig: true, pins: P2, nr: ['1', '2'], box: [-14, 0, 14, 60], z: () => [l(0, 0, 0, 27), l(-13, 27, 13, 27), l(-13, 33, 13, 33), l(0, 33, 0, 60)] },
  drossel: { g: 'Elektronik', name: 'Drossel', kz: 'L', eig: true, pins: P2, nr: ['1', '2'], paar: [[0, 1]], box: [-10, 0, 12, 60], z: () => [l(0, 0, 0, 12), ['p', [0, 1, 2].flatMap(i => bogen(0, 18 + i * 12, 6, -90, 90, 8))], l(0, 48, 0, 60)] },
  diode: { g: 'Elektronik', name: 'Diode', kz: 'V', eig: true, pins: P2, nr: ['A', 'K'], box: [-12, 0, 12, 60], z: () => [l(0, 0, 0, 60), ['f', [[-10, 22], [10, 22], [0, 38]]], l(-10, 38, 10, 38)] },
  led: { g: 'Elektronik', name: 'Leuchtdiode', kz: 'V', eig: true, pins: P2, nr: ['A', 'K'], box: [-12, 0, 32, 60], z: () => [l(0, 0, 0, 60), ['f', [[-10, 22], [10, 22], [0, 38]]], l(-10, 38, 10, 38), l(13, 28, 24, 18), ['f', [[27, 15], [25, 21], [21, 17]]], l(13, 38, 24, 28), ['f', [[27, 25], [25, 31], [21, 27]]]] },
  amperemeter: { g: 'Messen', name: 'Amperemeter', kz: 'P', eig: true, pins: P2, nr: ['1', '2'], box: [-16, 0, 16, 60], z: () => [l(0, 0, 0, 16), kreis(0, 30, 14), t(0, 35, 'A', 15, 'middle', true), l(0, 44, 0, 60)] },
  voltmeter: { g: 'Messen', name: 'Voltmeter', kz: 'P', eig: true, pins: P2, nr: ['1', '2'], box: [-16, 0, 16, 60], z: () => [l(0, 0, 0, 16), kreis(0, 30, 14), t(0, 35, 'V', 15, 'middle', true), l(0, 44, 0, 60)] },
  stromwandler: { g: 'Messen', name: 'Stromwandler', kz: 'T', eig: true, pins: [[0, 0], [0, 60], [40, 20], [40, 40]], nr: ['P1', 'P2', 'S1', 'S2'], box: [-14, 0, 40, 60], z: () => [l(0, 0, 0, 60), kreis(0, 30, 12), l(7, 20, 40, 20), l(7, 40, 40, 40)] },
  verweis: { g: 'Anschluss', name: 'Verweis', kurz: 'Verweis auf anderes Blatt', pins: [[0, 0]], box: [-22, -10, 6, 10], z: () => [p([0, 0], [-8, -8], [-20, -8], [-20, 8], [-8, 8], [0, 0])] },
  geraet: { g: 'Versorgung', name: 'Gerät', kurz: 'Gerät (Kasten)', kz: 'A', eig: true, pins: [[0, 0], [60, 0], [0, 80], [60, 80]], nr: ['1', '2', '3', '4'], box: [-20, 0, 80, 80], z: () => [l(0, 0, 0, 14), l(60, 0, 60, 14), r(-20, 14, 100, 52), l(0, 66, 0, 80), l(60, 66, 60, 80)] }
};
export const SPULEN = ['spule', 'spulev', 'spuler', 'spuleb', 'spules'];
// Aderfarben: nur zur Darstellung, Spannung kommt aus Einspeisungen und Potenzialen
export const ADERN = { '': ['schwarz (Standard)', '#000000'], L: ['braun: L oder L1', '#8a4a1c'], L3: ['grau: L3', '#7b8088'], N: ['hellblau: N', '#1e90d8'], PE: ['grün-gelb: PE', '#2f9e3f'], DC: ['dunkelblau: 24 V DC', '#1f3a93'], ROT: ['rot: Steuerung AC', '#c62828'], OR: ['orange: Fremdspannung', '#e07b00'], VI: ['violett', '#7b3fa0'], WS: ['weiß (grau gezeichnet)', '#a9b0ba'] };
export const aderFarbe = w => (Object.hasOwn(ADERN, w.f || '') ? ADERN[w.f || ''] : ADERN[''])[1];
// Beschriftung einer Leitung (Drahtnummer, Querschnitt) in der Mitte des längsten Stücks
export function drahtText(w) { if (!w.q) return []; const st = strecken(w).sort((a, b) => Math.abs(b[1][0] - b[0][0]) + Math.abs(b[1][1] - b[0][1]) - Math.abs(a[1][0] - a[0][0]) - Math.abs(a[1][1] - a[0][1]))[0]; if (!st) return []; const x = (st[0][0] + st[1][0]) / 2, y = (st[0][1] + st[1][1]) / 2; return [st[0][0] === st[1][0] ? t(x + 6, y + 4, w.q, 10) : t(x, y - 5, w.q, 10, 'middle')]; }
export const def = e => Object.hasOwn(ZEICHEN, e?.t) ? ZEICHEN[e.t] : null;
export const pins = e => (def(e)?.pins || []).map(([x, y]) => [e.x + x, e.y + y]);
const gleich = (a, b) => a[0] === b[0] && a[1] === b[1];
// m = Lage des mittleren Stücks, wenn die Leitung verschoben wurde (v: waagrecht auf Höhe m, sonst senkrecht bei x = m)
export function weg(w) { const { a, b, m } = w, k = Number.isFinite(m) ? (w.v ? [[a[0], m], [b[0], m]] : [[m, a[1]], [m, b[1]]]) : [w.v ? [a[0], b[1]] : [b[0], a[1]]]; return [a, ...k, b].filter((q, i, l) => !i || !gleich(q, l[i - 1])); }
const strecken = w => { const q = weg(w); return q.slice(1).map((b, i) => [q[i], b]); };
const auf = (q, [a, b]) => a[0] === b[0] ? q[0] === a[0] && q[1] >= Math.min(a[1], b[1]) && q[1] <= Math.max(a[1], b[1]) : a[1] === b[1] && q[1] === a[1] && q[0] >= Math.min(a[0], b[0]) && q[0] <= Math.max(a[0], b[0]);

// Verbindungspunkte: wo sich mindestens drei Wege treffen und einer davon dort endet
export function knoten(bl) {
  const st = bl.leit.flatMap(strecken), z = new Map(), pi = bl.teile.filter(e => def(e)).flatMap(pins);
  for (const q of bl.leit.flatMap(w => [w.a, w.b])) { const k = q.join(); if (z.has(k)) continue; let n = pi.filter(x => gleich(x, q)).length; for (const s of st) if (auf(q, s)) n += gleich(q, s[0]) || gleich(q, s[1]) ? 1 : 2; z.set(k, [q, n]); }
  const kl = bl.teile.filter(e => e.t === 'klemme' || e.t === 'potenzial').map(e => [e.x, e.y]);
  return [...z.values()].filter(([q, n]) => n > 2 && !kl.some(p => gleich(p, q))).map(([q]) => q);
}
// Alle Punkte (Anschlüsse, Leitungsenden), die über Leitungen direkt mit p verbunden sind. ohne = Leitung, die nicht zählt
export function netzVon(bl, p, ohne = -1) {
  const st = bl.leit.map(strecken), pk = [...bl.teile.filter(def).flatMap(pins), ...bl.leit.flatMap((w, i) => i === ohne ? [] : [w.a, w.b])], da = new Set([p.join()]), offen = [p];
  while (offen.length) { const q = offen.pop(); st.forEach((s, i) => { if (i === ohne || !s.some(x => auf(q, x))) return; for (const x of pk) if (!da.has(x.join()) && s.some(y => auf(x, y))) { da.add(x.join()); offen.push(x); } }); } return da;
}
// Sucht für eine Leitung den besten Weg: nicht über fremde Anschlüsse, nicht durch Bauteile, möglichst kurz und mit wenig Ecken
export function leiteUm(bl, w, selbst = -1) {
  const eigen = new Set([...netzVon(bl, w.a, selbst), ...netzVon(bl, w.b, selbst)]), teile = bl.teile.filter(def), punkte = [...teile.flatMap(pins), ...bl.leit.flatMap((v, i) => i === selbst ? [] : [v.a, v.b])].filter(q => !gleich(q, w.a) && !gleich(q, w.b)), andere = bl.leit.flatMap((v, i) => i === selbst ? [] : strecken(v)), box = teile.map(e => { const b = def(e).box; return [e.x + b[0] + 3, e.y + b[1] + 3, e.x + b[2] - 3, e.y + b[3] - 3]; });
  const preis = v => { const s = strecken(v); let k = s.length * 8; for (const [a, b] of s) { const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); k += (x1 - x0 + y1 - y0) / 20; for (const q of punkte) if (auf(q, [a, b])) k += eigen.has(q.join()) ? 30 : 5000; for (const q of box) if (y1 >= q[1] && y0 <= q[3]) k += x1 >= q[0] && x0 <= q[2] ? 200 : x1 >= q[0] - 16 && x0 <= q[2] + 16 ? 45 : 0;
      for (const [c, d] of andere) { const u0 = Math.min(c[0], d[0]), u1 = Math.max(c[0], d[0]), o0 = Math.min(c[1], d[1]), o1 = Math.max(c[1], d[1]); if (x0 === x1 && u0 === u1 && x0 === u0 && Math.min(y1, o1) > Math.max(y0, o0) || y0 === y1 && o0 === o1 && y0 === o0 && Math.min(x1, u1) > Math.max(x0, u0)) k += 25; else if (x0 === x1 && o0 === o1 && u0 < x0 && u1 > x0 && y0 < o0 && y1 > o0 || y0 === y1 && u0 === u1 && o0 < y0 && o1 > y0 && x0 < u0 && x1 > u0) k += 4; } } return k; };
  const { m, ...ohne } = w, wahl = [{ ...ohne }, { ...ohne, v: !ohne.v }]; for (let y = 60; y <= 760; y += R) wahl.push({ ...ohne, v: true, m: y }); for (let x = 60; x <= 1140; x += R) wahl.push({ ...ohne, v: false, m: x });
  let best = null, wert = Infinity; for (const v of wahl) { const k = preis(v); if (k < wert) { wert = k; best = v; } } return best;
}
// Bauteile, deren beide Anschlüsse durch Leitungen direkt verbunden sind. Sie können nichts mehr bewirken.
export function ueberbrueckt(z) { const r = []; z.blaetter.forEach((bl, i) => bl.teile.forEach((e, k) => { const d = def(e); for (const [a, b] of d?.paar || []) { const p = pins(e); if (netzVon(bl, p[a]).has(p[b].join())) { r.push({ e, blatt: i, i: k, text: `${e.n || d.name}${e.a?.[a] ? ` ${e.a[a]}-${e.a[b]}` : ''} ist durch eine Leitung überbrückt und hat keine Wirkung. Die Leitung läuft über das Bauteil: anklicken und wegziehen oder „Anders abbiegen“.` }); break; } } })); return r; }
// Setzt man ein Zeichen auf eine durchgehende Leitung, wird sie dazwischen aufgetrennt
const einbau = e => { const d = def(e), q = d ? pins(e) : []; return (d?.paar || (q.length === 2 ? [[0, 1]] : [])).filter(([i, j]) => q[i][0] === q[j][0] && q[i][1] !== q[j][1]); };
// Rastet ein Zeichen in eine senkrechte Leitung ein und trennt sie auf. klick: e steht mit dem oberen Anschluss am Klickpunkt, soll aber mittig hin.
// Liefert 'drin', 'eng' (Leitung getroffen, aber zu wenig Platz) oder ''.
export function setzeEin(bl, e, klick) {
  const pa = einbau(e); if (!pa.length) return ''; const q = pins(e), st = bl.leit.flatMap(strecken).filter(s => s[0][0] === s[1][0]), breit = Math.max(...pa.map(([i]) => q[i][0])) - e.x, halb = klick ? Math.abs(q[pa[0][0]][1] - q[pa[0][1]][1]) / 2 : 0, mx = klick ? breit / 2 : 0;
  const punkte = [...bl.teile.filter(x => x !== e && def(x)).flatMap(pins), ...bl.leit.flatMap(w => [w.a, w.b])], passt = (a, b) => st.some(s => auf(a, s) && auf(b, s)) && !punkte.some(x => auf(x, [a, b]) && !gleich(x, a) && !gleich(x, b));
  let best = null, wert = Infinity; for (let dx = klick ? -breit - R : -R; dx <= R; dx += R) for (let dy = klick ? -4 * R : -2 * R; dy <= 2 * R; dy += R) { const k = Math.abs(dx + mx) * 2 + Math.abs(dy + halb); if (k < wert && pa.every(([i, j]) => passt([q[i][0] + dx, q[i][1] + dy], [q[j][0] + dx, q[j][1] + dy]))) { wert = k; best = [dx, dy]; } }
  if (best) { e.x += best[0]; e.y += best[1]; trenneLeitung(bl, e); return 'drin'; }
  return pa.length === 1 && st.some(s => auf([q[pa[0][0]][0], q[pa[0][0]][1] + (klick ? 0 : R)], s)) ? 'eng' : '';
}
export const einbaubar = t => einbau({ t, x: 0, y: 0 }).length > 0;
export function trenneLeitung(bl, e) {
  for (const [i, j] of einbau(e)) { const [a, b] = [pins(e)[i], pins(e)[j]];
    bl.leit = bl.leit.flatMap(w => { const st = strecken(w), k = st.findIndex(s => s[0][0] === s[1][0] && auf(a, s) && auf(b, s)); if (k < 0) return [w];
      const [s, z] = st[k], runter = s[1] < z[1]; return [...st.slice(0, k), [s, runter ? a : b], [runter ? b : a, z], ...st.slice(k + 1)].filter(([u, v]) => !gleich(u, v)).map(([u, v], n) => ({ a: [...u], b: [...v], v: false, ...(w.f ? { f: w.f } : {}), ...(w.q && !n ? { q: w.q } : {}) })); }); }
}
// Verschiebt ein Zeichen, angeschlossene Leitungsenden gehen mit
export function verschiebe(bl, e, dx, dy) { const vor = pins(e), alt = bl.leit.map(strecken), neu = bl.leit.flatMap((w, i) => vor.some(q => gleich(q, w.a) || gleich(q, w.b)) ? [i] : []); versetze(bl, e, vor, dx, dy); zieheNach(bl, alt, neu); }
// Abzweige bleiben dran: Enden, die auf einer verlegten Leitung lagen, wandern auf ihren neuen Weg
function zieheNach(bl, alt, start) {
  const offen = [...start], da = new Set(start), pi = bl.teile.filter(def).flatMap(pins); while (offen.length) { const i = offen.pop(), st = strecken(bl.leit[i]); if (!st.length) continue;
    bl.leit.forEach((v, j) => { if (j === i) return; for (const k of ['a', 'b']) { const q = v[k]; if (!alt[i].some(s => auf(q, s)) || st.some(s => auf(q, s)) || pi.some(p => gleich(p, q))) continue;
      const nah = st.map(([a, b]) => [Math.min(Math.max(q[0], Math.min(a[0], b[0])), Math.max(a[0], b[0])), Math.min(Math.max(q[1], Math.min(a[1], b[1])), Math.max(a[1], b[1]))]).sort((a, b) => Math.hypot(a[0] - q[0], a[1] - q[1]) - Math.hypot(b[0] - q[0], b[1] - q[1]))[0]; v[k] = nah; if (!da.has(j)) { da.add(j); offen.push(j); } } }); }
}
function versetze(bl, e, vor, dx, dy) { e.x += dx; e.y += dy; for (const w of bl.leit) { let n = 0; for (const k of ['a', 'b']) if (vor.some(q => gleich(q, w[k]))) { w[k] = [w[k][0] + dx, w[k][1] + dy]; n++; } if (n === 2 && Number.isFinite(w.m)) w.m += w.v ? dy : dx; } }
// Leitung anfassen: welches Stück, was hängt daran, hängt sie irgendwo fest?
export function fasseLeitung(bl, i, q) {
  const w = bl.leit[i], ab = ([a, b]) => { const x = Math.min(Math.max(q[0], Math.min(a[0], b[0])), Math.max(a[0], b[0])), y = Math.min(Math.max(q[1], Math.min(a[1], b[1])), Math.max(a[1], b[1])); return Math.hypot(q[0] - x, q[1] - y); }, s = strecken(w).sort((a, b) => ab(a) - ab(b))[0]; if (!s) return null;
  const fest = p => bl.teile.some(e => def(e) && pins(e).some(x => gleich(x, p))) || bl.leit.some((v, j) => j !== i && strecken(v).some(x => auf(p, x)));
  return { w: structuredClone(w), waag: s[0][1] === s[1][1], lage: s[0][1] === s[1][1] ? s[0][1] : s[0][0], frei: !fest(w.a) && !fest(w.b), anhang: bl.leit.flatMap((v, j) => j === i ? [] : ['a', 'b'].filter(k => auf(v[k], s) && !gleich(v[k], w.a) && !gleich(v[k], w.b)).map(k => ({ j, k, q: [...v[k]] }))) };
}
// Verschiebt das gefasste Stück um dx, dy. Freie Leitungen wandern ganz, angeschlossene behalten ihre Enden.
export function schiebeLeitung(bl, i, f, dx, dy) {
  const { w } = f; if (f.frei) { bl.leit[i] = { ...w, a: [w.a[0] + dx, w.a[1] + dy], b: [w.b[0] + dx, w.b[1] + dy], ...(Number.isFinite(w.m) ? { m: w.m + (w.v ? dy : dx) } : {}) }; return; }
  const m = f.lage + (f.waag ? dy : dx); bl.leit[i] = { ...w, v: f.waag, m }; for (const x of f.anhang) bl.leit[x.j][x.k] = f.waag ? [x.q[0], m] : [m, x.q[1]];
}
// Kennzeichen ändern. Bei Spule oder Motorschutz ziehen die zugehörigen Kontakte mit. Liefert die Zahl der mitgeänderten Stellen.
// Einheitliche Schreibweise: k1, K 1 und -k1 werden zu -K1, sonst fänden sich Spule und Kontakt nicht
export const kennzeichen = (e, neu) => { const n = String(neu ?? '').trim(); if (!def(e)?.kz) return n; const k = n.replace(/\s+/g, '').toUpperCase(); return /^-?\d*[A-Z]{1,3}\d/.test(k) ? (k[0] === '-' ? k : '-' + k) : n; };
export function normiere(z) { let c = 0; for (const b of z.blaetter) for (const e of b.teile) if (e.n) { const k = kennzeichen(e, e.n); if (k !== e.n) { e.n = k; c++; } } return c; }
// Gibt es das Kennzeichen schon? 'verbinden' = gehört vermutlich zum selben Gerät, 'doppelt' = zwei eigenständige Geräte mit gleichem Namen
export function partner(z, e, n) {
  const d = def(e); if (!d?.kz || e.t === 'klemme' || n === e.n) return null; const l = z.blaetter.flatMap((b, i) => b.teile.filter(x => x !== e && x.n === n && def(x) && x.t !== 'klemme').map(x => ({ e: x, blatt: i }))); if (!l.length) return null;
  const haupt = l.find(x => def(x.e).eig), sps = ['spse', 'spsa']; return { art: d.eig && haupt && d.kz !== 'S' && !(sps.includes(e.t) && sps.includes(haupt.e.t)) ? 'doppelt' : 'verbinden', zahl: l.length, ...(haupt || l[0]), fremd: !!(d.folgt && haupt && SPULEN.includes(haupt.e.t) && ['spulev', 'spuler'].includes(d.folgt) && haupt.e.t !== d.folgt) };
}
export function freiesKennzeichen(z, e) { const k = def(e).kz, re = new RegExp(`^-${k}(\\d+)$`); return `-${k}${Math.max(0, ...z.blaetter.flatMap(b => b.teile).filter(x => x !== e).map(x => Number(re.exec(x.n || '')?.[1] || 0))) + 1}`; }
// Ist die Kontaktnummer am selben Gerät schon vergeben, die nächste freie nehmen. Liefert true, wenn geändert.
export function freieNummern(z, e) {
  const d = def(e), zi = d?.zi || { schliesser: '34', oeffner: '12' }[d?.art]; if (!zi || e.t === 'ueberlastk') return false; const andere = z.blaetter.flatMap(b => b.teile).filter(x => x !== e && x.n === e.n && def(x)), da = new Set(andere.flatMap(x => x.a || [])); if (!(e.a || []).some(x => x && da.has(x))) return false;
  const erste = new Set([...da].filter(x => /^\d\d$/.test(x)).map(x => x[0])); let o = 1; while (erste.has(String(o)) && o < 9) o++; e.a = [...zi].map(x => o + x); return true;
}
export function benenne(z, e, neu) {
  const alt = e.n, d = def(e), n = kennzeichen(e, neu); e.n = n; if (!alt || alt === n || !d?.eig) return 0;
  const alle = z.blaetter.flatMap(b => b.teile).filter(x => x !== e && x.n === alt && def(x)); if (alle.some(x => def(x).eig && x.t === e.t)) return 0; const mit = alle.filter(x => def(x).folgt); for (const x of mit) x.n = n; return mit.length;
}

// ---------- Ausgabe ----------
const zahl = x => Number.isFinite(Number(x)) ? Number(x) : 0;
export function formen(e, bl, betaetigt = false) {
  const d = def(e); if (!d) return []; BET = betaetigt; let grund; try { grund = d.z(); } finally { BET = false; } const x = zahl(e.x), y = zahl(e.y), f = [...grund], [x0, y0, , y1] = d.box, m = (y0 + y1) / 2, // Klemmen in einer Reihe: der Name der Leiste steht nur einmal links
    reihe = e.t === 'klemme' && bl?.teile.some(o => o !== e && o.t === 'klemme' && o.n === e.n && o.y === e.y && o.x < e.x && e.x - o.x <= 80), name = reihe ? '' : e.n; if (e.t === 'klemme' && e.a?.[0]) f.push([...t(9, -5, e.a[0], 11), 'a0']);
  if (name) f.push([...t(x0 - 6, m + (e.b ? 0 : 5), name, 14, 'end', true), 'n']); if (e.b) f.push([...t(x0 - 6, m + 14, e.b, 10, 'end'), 'b']);
  if (e.t !== 'klemme') d.pins.forEach(([px, py], i) => { const s = e.a?.[i]; if (s) f.push([...t(px + 5, d.oben ? py - 3 : py === 0 ? py + 11 : i === d.pe ? py - 5 : py - 3, s, 10), 'a' + i]); });
  return f.map(q => q[0] === 'p' || q[0] === 'f' ? [q[0], q[1].map(([a, b]) => [a + x, b + y])] : q[0] === 't' || q[0] === 'r' ? [q[0], q[1] + x, q[2] + y, ...q.slice(3)] : [q[0], q[1] + x, q[2] + y, q[3] + x, q[4] + y]);
}
// Blatteinteilung: oben 1 bis 10, links A bis F. Adresse einer Stelle, zum Beispiel C4
const REIHEN = 'ABCDEF', RH = (768 - 36) / REIHEN.length, grenze = (x, n) => Math.min(n - 1, Math.max(0, Math.floor(x)));
export const adresse = (x, y) => REIHEN[grenze((y - 36) / RH, REIHEN.length)] + (grenze((x - 20) / 114.8, 10) + 1);
// Adresse eines Zeichens nach seiner Mitte, einer Leitung nach ihrem Anfang
export function adresseVon(bl, x) { const e = bl?.teile[x.i], d = def(e), w = bl?.leit[x.leit]; return d ? adresse(e.x + (d.box[0] + d.box[2]) / 2, e.y + (d.box[1] + d.box[3]) / 2) : w ? adresse(...w.a) : ''; }
// Rahmen mit Einteilung und Schriftfeld
export function rahmen(z, i, name) {
  const f = [['r', 20, 20, 1148, 800], l(20, 36, 1168, 36), l(36, 36, 36, 768), ...[...REIHEN].flatMap((b, k) => [...(k ? [l(20, 36 + RH * k, 36, 36 + RH * k)] : []), t(28, 36 + RH * (k + 0.5) + 4, b, 11, 'middle')]), r(20, 768, 1148, 52), ...[640, 860, 1020].map(x => l(x, 768, x, 820)), t(32, 790, name, name.length > 38 ? 10.5 : 15, 'start', true), t(32, 808, z.zusatz || '', 11), t(652, 799, z.blaetter[i].name || '', 13, 'start', true), t(872, 799, z.datum || '', 12), t(1032, 799, `Blatt ${i + 1} von ${z.blaetter.length}`, 13, 'start', true)];
  for (let k = 0; k < 10; k++) { const x = 20 + 114.8 * k; if (k) f.push(l(x, 20, x, 36)); f.push(t(x + 57, 33, String(k + 1), 11, 'middle')); }
  const s = z.sign; f.push(l(430, 768, 430, 820), t(438, 780, s?.name ? `Unterschrift: ${s.name}` : 'Unterschrift', 9)); if (s?.zug?.length) { for (const q of s.zug) { const u = []; for (let j = 0; j + 1 < q.length; j += 2) u.push([440 + zahl(q[j]) * 108, 782 + zahl(q[j + 1]) * 36]); if (u.length === 1) u.push([u[0][0] + 1, u[0][1]]); f.push(['p', u]); } f.push(t(634, 815, new Date(zahl(s.ts)).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' }), 9, 'end')); if (s.alt) f.push(t(634, 803, 'danach geändert', 8, 'end')); }
  return f;
}
// Wo sitzen die Kontakte einer Spule? { H: [...], S: [...], O: [...] } mit Angaben wie 1/C3 (Blatt/Feld)
export function kontaktOrte(z, n) {
  const r = { H: [], S: [], O: [] }; z.blaetter.forEach((b, i) => { b.teile.forEach((e, k) => { const d = def(e); if (!d || e.n !== n || !SPULEN.includes(d.folgt)) return; const wo = `${i + 1}/${adresseVon(b, { i: k })}`; if (/^haupt/.test(e.t)) r.H.push(wo); else if (e.t === 'wechsler') { r.S.push(wo); r.O.push(wo); } else r[d.art === 'oeffner' ? 'O' : 'S'].push(wo); }); }); return r;
}
// Zusätze, die sich aus der Zeichnung ergeben: HSÖ-Tabelle unter jeder Spule, gestrichelte Verbindung zwischen Kontakten desselben Tasters
export function beiwerk(z, i) {
  const f = [], bl = z.blaetter[i], SB = 33, ZH = 11;
  for (const e of bl.teile) { if (!SPULEN.includes(e.t) || !e.n) continue; const o = kontaktOrte(z, e.n), zl = Math.max(o.H.length, o.S.length, o.O.length); if (!zl) continue; const hh = 14 + zl * ZH + 3, unten = 764 - hh, daneben = e.y + 60 > unten - 4, x = Math.min(1160 - 3 * SB, Math.max(40, daneben ? e.x + 30 : e.x - 1.5 * SB)), y = daneben ? Math.min(e.y, unten) : unten;
    f.push(r(x, y, 3 * SB, hh), l(x, y + 14, x + 3 * SB, y + 14), l(x + SB, y, x + SB, y + hh), l(x + 2 * SB, y, x + 2 * SB, y + hh)); if (!daneben) f.push(t(x - 5, y + 11, e.n, 10, 'end', true)); [['H', o.H], ['S', o.S], ['Ö', o.O]].forEach(([k, q], s) => { f.push(t(x + SB * (s + 0.5), y + 11, k, 10, 'middle', true)); q.forEach((w, j) => f.push(t(x + SB * (s + 0.5), y + 23 + j * ZH, w, 9, 'middle'))); }); }
  const g = new Map(); for (const e of bl.teile) if (def(e)?.kz === 'S' && e.n) { const k = e.n + '|' + e.y; g.set(k, [...(g.get(k) || []), e]); }
  // Weitere Kontakte desselben Tasters an anderer Stelle oder auf anderen Blättern
  // Linie nur, wenn nichts dazwischen steht, sonst Verweis
  const paar = new Map(), dran = (a, b) => paar.get(a)?.has(b), merk = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) (paar.get(p) || paar.set(p, new Set()).get(p)).add(q); };
  for (const q of g.values()) { q.sort((a, b) => a.x - b.x); for (let k = 1; k < q.length; k++) { const [a, b] = [q[k - 1], q[k]]; if (!bl.teile.some(x => x !== a && x !== b && def(x) && x.y + def(x).box[1] < a.y + 34 && x.y + def(x).box[3] > a.y + 24 && x.x + def(x).box[2] > a.x && x.x + def(x).box[0] - 40 < b.x)) merk(a, b); } }
  for (const e of bl.teile) { const d = def(e); if (d?.kz !== 'S' || !e.n) continue; const wo = z.blaetter.flatMap((b, j) => b.teile.flatMap((x, k) => x !== e && x.n === e.n && def(x)?.kz === 'S' && !dran(e, x) ? [`${j + 1}/${adresseVon(b, { i: k })}`] : [])); if (wo.length) f.push(t(e.x + d.box[0] - 6, e.y + (d.box[1] + d.box[3]) / 2 + (e.b ? 25 : 17), '› ' + wo.slice(0, 3).join(', '), 9, 'end')); }
  for (const q of g.values()) { q.sort((a, b) => a.x - b.x); for (let k = 1; k < q.length; k++) { const a = q[k - 1], b = q[k], x0 = a.x + (def(a).art === 'oeffner' ? 5 : -6), x1 = b.x + def(b).box[0]; if (dran(a, b) && x1 > x0 + 6) f.push(str(x0, a.y + 29, x1, b.y + 29)); } }
  return f;
}
const n1 = x => Math.round(zahl(x) * 10) / 10;
export const svg = f => f.map(q => q[0] === 't' ? `<text x="${n1(q[1])}" y="${n1(q[2])}" font-size="${n1(q[4])}" text-anchor="${q[5]}"${q[6] ? ' font-weight="700"' : ''}${q[7] ? ` data-feld="${q[7]}"` : ''}>${esc(q[3])}</text>` : q[0] === 'r' ? `<rect x="${n1(q[1])}" y="${n1(q[2])}" width="${n1(q[3])}" height="${n1(q[4])}"/>` : q[0] === 'p' ? `<polyline points="${q[1].map(a => a.map(n1).join()).join(' ')}"/>` : q[0] === 'f' ? `<polygon points="${q[1].map(a => a.map(n1).join()).join(' ')}"/>` : `<line x1="${n1(q[1])}" y1="${n1(q[2])}" x2="${n1(q[3])}" y2="${n1(q[4])}"${q[0] === 'd' ? ' stroke-dasharray="6 4"' : ''}/>`).join('');
export const mini = k => { const [a, b, c, d] = ZEICHEN[k].box; return h`<svg class="mini" viewBox="${a - 6} ${b - 6} ${c - a + 12} ${d - b + 12}" aria-hidden="true">${roh(svg(ZEICHEN[k].z()))}</svg>`; };
export function zeichnungPdf(z, name) {
  const d = new Pdf(name, true), s = d.B / B, u = f => { for (const q of f) { if (q[0] === 't') { const g = q[4] * s, b = breite(q[3], g, q[6]); d.text(q[1] * s - (q[5] === 'end' ? b : q[5] === 'middle' ? b / 2 : 0), q[2] * s, q[3], g, { fett: q[6] }); } else if (q[0] === 'r') d.kasten(q[1] * s, q[2] * s, q[3] * s, q[4] * s, 1.1); else if (q[0] === 'p') d.zug(q[1].map(a => a.map(x => x * s)), 1.1); else if (q[0] === 'f') d.flaeche(q[1].map(a => a.map(x => x * s))); else d.linie(q[1] * s, q[2] * s, q[3] * s, q[4] * s, 1.1, q[0] === 'd'); } };
  z.blaetter.forEach((bl, i) => { if (i) d.neueSeite(); u(rahmen(z, i, name)); const ad = aderFarben(bl); bl.leit.forEach((w, j) => { const q = weg(w).map(a => a.map(x => x * s)), dick = ad[j].gg ? 1.6 : 1.1; d.farbe(ad[j].f); d.zug(q, dick, ad[j].n && [NSTRICH[0].map(x => x * s), 0]); if (ad[j].gg) { d.farbe('#f5d327'); d.zug(q, dick, [GELB[0].map(x => x * s), 0]); } d.farbe('#000000'); u(drahtText(w)); }); u(knoten(bl).map(([x, y]) => punkt(x, y))); u(beiwerk(z, i)); for (const e of bl.teile) u(formen(e, bl)); for (const x of bl.texte) u([t(x.x, x.y, x.s, x.g || 14)]); });
  return d.blob();
}

// ---------- Auswertung ----------
const KENN = /^-?\d{0,3}[A-Z]{1,3}\d/;
// Potenzial je Anschlusspunkt: alles, was über Leitungen direkt mit einem Potenzial verbunden ist
function potenziale(bl) {
  const st = bl.leit.map(strecken), pot = new Map(), quellen = bl.teile.flatMap(x => x.t === 'potenzial' && x.n ? [{ x: x.x, y: x.y, n: x.n }] : x.t === 'erde' ? [{ x: x.x, y: x.y, n: 'PE' }] : ['ein230', 'ein400', 'dc24'].includes(x.t) ? pins(x).map(([a, b], i) => ({ x: a, y: b, n: ZEICHEN[x.t].nr[i] })) : []);
  // Schwächer als eine Einspeisung: Anschlüsse, die selbst N oder PE heißen
  for (const x of bl.teile) if (def(x) && !['potenzial', 'ein230', 'ein400', 'dc24'].includes(x.t)) pins(x).forEach(([a, b], i) => { if (/^(N|PE|PEN)$/.test(x.a?.[i] || '')) quellen.push({ x: a, y: b, n: x.a[i] }); }); for (const e of quellen) { const offen = [[e.x, e.y]], da = new Set(); while (offen.length) { const q = offen.pop(), k = q.join(); if (da.has(k)) continue; da.add(k); if (!pot.has(k)) pot.set(k, e.n); else { const a = [pot.get(k), e.n].map(x => /^\d?N$/i.test(x) ? 'N' : /^PE$/i.test(x) ? 'PE' : ''); if (a.includes('N') && a.includes('PE')) pot.nPe ||= [e.x, e.y]; } bl.leit.forEach((w, i) => { if (st[i].some(s => auf(q, s))) { offen.push(w.a, w.b); for (const v of bl.leit) for (const p of [v.a, v.b]) if (st[i].some(s => auf(p, s))) offen.push(p); for (const x of bl.teile) if (x.t === 'klemme' && st[i].some(s => auf([x.x, x.y], s))) offen.push([x.x, x.y]); } }); } } return pot;
}
// PE: grüne und gelbe Striche im Wechsel, N: blau gestrichelt [Muster, Versatz]. Alle anderen Leitungen sind durchgezogen.
export const GELB = [[10, 10], 0], NSTRICH = [[12, 6], 0];
// Farbe jeder Leitung: N immer hellblau, PE immer grün-gelb, sonst die gewählte Aderfarbe
export function aderFarben(bl) { const pot = potenziale(bl); return bl.leit.map(w => { const p = String(pot.get(w.a.join()) || pot.get(w.b.join()) || '').trim().toUpperCase(); return /^\d?N$/.test(p) ? { f: ADERN.N[1], fest: 'N', n: true } : /^PEN?$/.test(p) ? { f: ADERN.PE[1], gg: true, fest: 'PE' } : { f: aderFarbe(w), gg: w.f === 'PE', n: w.f === 'N' }; }); }
export function ausZeichnung(z) {
  const teile = new Map(), kl = new Map();
  z.blaetter.forEach((bl, i) => { const pot = potenziale(bl);
    for (const e of bl.teile) { const d = def(e), n = String(e.n || '').trim(); if (!d?.kz || !KENN.test(n)) continue; const bmk = n.startsWith('-') ? n : '-' + n;
      if (e.t === 'klemme') { const nr = String(e.a?.[0] || '').trim(); if (nr && !kl.has(bmk + ':' + nr)) kl.set(bmk + ':' + nr, { leiste: bmk, nr, potenzial: pot.get([e.x, e.y].join()) || '', sicher: true, seiten: [i + 1] }); continue; }
      const b = teile.get(bmk) || { bmk, name: '', rang: -1, artikel: '', menge: 1, kontakte: [], sicher: true, seiten: [] }, rang = (d.eig ? 2 : 0) + (e.b ? 1 : 0); if (rang > b.rang) { b.rang = rang; b.name = d.eig ? [d.name, e.b].filter(Boolean).join(' ') : e.b || ''; }
      for (const [p, q] of d.paar || []) { const u = [e.a?.[p], e.a?.[q]]; if (u.every(x => /^(\d{1,2}|A[12])$/.test(x || '')) && !b.kontakte.includes(u.join('-'))) b.kontakte.push(u.join('-')); } if (!b.seiten.includes(i + 1)) b.seiten.push(i + 1); teile.set(bmk, b); } });
  return { bauteile: [...teile.values()].map(({ rang, ...b }) => ({ ...b, name: b.name || 'Bauteil (vermutet)', vermutet: !b.name })).sort((a, b) => a.bmk.localeCompare(b.bmk, 'de', { numeric: true })), klemmen: [...kl.values()].sort((a, b) => (a.leiste + a.nr).localeCompare(b.leiste + b.nr, 'de', { numeric: true })), kabel: [] };
}
// Einfache Kontrolle der Zeichnung. Sagt nichts darüber, ob die Schaltung richtig funktioniert.
export const kontrolle = z => fehlerListe(z).map(x => x.text);
export function fehlerListe(z) {
  const m = { l: [], push(text) { this.l.push({ text, blatt: this.b, i: this.i }); } }, spule = new Set(), kon = new Map(), haupt = new Map(), EINSP = ['ein230', 'ein400', 'dc24'];
  z.blaetter.forEach((bl, i) => { const wo = `Blatt ${i + 1}`, st = bl.leit.flatMap(strecken), alle = bl.teile.filter(def), np = potenziale(bl).nPe; m.b = i;
    if (np) { m.i = bl.teile.findIndex(e => def(e) && pins(e).some(q => gleich(q, np))); m.push(`${wo}: N und PE sind miteinander verbunden. Läuft eine Leitung über einen fremden Anschluss?`); }
    bl.leit.forEach(w => { for (const q of [w.a, w.b]) if (!alle.some(o => pins(o).some(p => gleich(p, q))) && !bl.leit.some(v => v !== w && strecken(v).some(s => auf(q, s)))) { m.i = undefined; m.l.push({ text: `${wo}: Eine Leitung endet im Nichts.`, blatt: i, leit: bl.leit.indexOf(w) }); break; } });
    for (const e of alle) { m.i = bl.teile.indexOf(e); const d = def(e), n = e.n || '', w = n || d.name; if (d.kz && !n) m.push(`${wo}: ${d.name} hat kein Kennzeichen.`);
      const offen = pins(e).filter((q, k) => k !== d.pe && !st.some(s => auf(q, s)) && !alle.some(o => o !== e && pins(o).some(p => gleich(p, q)))).length; if (offen && !EINSP.includes(e.t)) m.push(`${wo}: ${w} hat ${offen === 1 ? 'einen offenen Anschluss' : offen + ' offene Anschlüsse'}.`);
      if (d.pe !== undefined && !st.some(s => auf(pins(e)[d.pe], s)) && !alle.some(o => o !== e && pins(o).some(p => gleich(p, pins(e)[d.pe])))) m.push(`${wo}: ${w} hat keinen Schutzleiter.`);
      if (!n || !d.kz) continue; if (SPULEN.includes(e.t)) { if (spule.has(n)) m.push(`${wo}: Die Spule ${n} gibt es doppelt.`); spule.add(n); }
      if (d.eig && d.kz !== 'S' && !['spse', 'spsa'].includes(e.t)) { if (haupt.has(n) && !spule.has(n)) m.push(`${wo}: Das Kennzeichen ${n} ist doppelt vergeben.`); haupt.set(n, 1); }
      if (e.t === 'klemme') { const k = `${n}:${e.a?.[0]}`; kon.set(k, (kon.get(k) || 0) + 1); if (kon.get(k) === 2) m.push(`${wo}: Die Klemme ${k} gibt es doppelt.`); continue; }
      for (const [a, b] of d.paar || []) { const u = `${e.a?.[a] || ''}-${e.a?.[b] || ''}`; if (u === '-') continue; const k = n + ' ' + u; kon.set(k, (kon.get(k) || 0) + 1); if (kon.get(k) === 2) m.push(`${wo}: Der Kontakt ${u} von ${n} ist doppelt verwendet.`);
        const x = Number(e.a?.[a]) % 10; if (d.art && x && (d.art === 'oeffner' ? ![1, 5].includes(x) : ![3, 7].includes(x))) m.push(`${wo}: ${n} ${u} ist als ${d.art === 'oeffner' ? 'Öffner' : 'Schließer'} gezeichnet, die Nummer passt üblicherweise nicht dazu.`); } } });
  z.blaetter.forEach((bl, i) => { for (const e of bl.teile) if (SPULEN.includes(def(e)?.folgt) && e.n && !spule.has(e.n) && !z.blaetter.some(b => b.teile.some(q => def(q)?.kz === 'S' && q.n === e.n)) && !z.blaetter.some(b => b.teile.some(q => SPULEN.includes(q.t) && q.n === e.n))) { m.b = i; m.i = bl.teile.indexOf(e); m.push(`Blatt ${i + 1}: Zu ${e.n} ist keine Spule gezeichnet.`); spule.add(e.n); } });
  return m.l;
}

// ---------- Neue Zeichen vorbelegen ----------
export function beschrifte(z, e, zuletzt) {
  const d = def(e), alle = z.blaetter.flatMap(b => b.teile).filter(x => x !== e && def(x)); if (!d) return e; e.a = [...(d.nr || [])];
  if (e.t === 'potenzial') { const f = ['L1', 'L2', 'L3', 'N', 'PE', '+24 V', '0 V'], da = alle.filter(x => x.t === 'potenzial').map(x => x.n); e.n = f.find(x => !da.includes(x)) || 'L1'; return e; } if (e.t === 'verweis') e.n = 'Blatt 2'; if (!d.kz) return e;
  if (e.t === 'klemme') { e.n = alle.filter(x => x.t === 'klemme').at(-1)?.n || '-X1'; const nr = alle.filter(x => x.t === 'klemme' && x.n === e.n).map(x => parseInt(x.a?.[0], 10) || 0); e.a = [String(Math.max(0, ...nr) + 1)]; return e; }
  if (SPULEN.includes(e.t) && e.t !== 'spule' && e.t !== 'spules') e.z = e.t === 'spuleb' ? 1 : 5;
  if (d.folgt) { const s = alle.filter(x => d.folgt === 'spule' ? ['spule', 'spuleb', 'spules'].includes(x.t) : x.t === d.folgt); e.n = (zuletzt && s.some(x => x.n === zuletzt) ? zuletzt : s.at(-1)?.n) || alle.find(x => def(x).folgt === d.folgt && x.n && !alle.some(y => y.n === x.n && def(y).eig))?.n || freiesKennzeichen(z, e); } else { const re = new RegExp(`^-${d.kz}(\\d+)$`), nr = alle.map(x => Number(re.exec(x.n || '')?.[1] || 0)); e.n = `-${d.kz}${Math.max(0, ...nr) + 1}`; }
  // Spule oder Motorschutz nach dem Kontakt gesetzt: den Namen des Kontakts nehmen, der noch kein Gerät hat
  if (SPULEN.includes(e.t) || e.t === 'ueberlast3') { const passt = x => { const q = def(x).folgt; return q && (q === e.t || (q === 'spule' && ['spuleb', 'spules'].includes(e.t))); }, w = alle.find(x => passt(x) && x.n && !alle.some(y => y.n === x.n && def(y).eig)); if (w) e.n = w.n; }
  if (d.zi) { const da = new Set(alle.filter(x => x.n === e.n).flatMap(x => x.a || []).filter(x => /^\d\d$/.test(x)).map(x => x[0])); let o = 1; while (da.has(String(o)) && o < 9) o++; e.a = [...d.zi].map(x => o + x); }
  return e;
}
export const leeresBlatt = name => ({ name, teile: [], leit: [], texte: [] });
export function vorlageMotor() {
  const w = (a, b, v = false) => ({ a, b, v }), e = (t, x, y, n, a, b) => ({ t, x, y, n, ...(b ? { b } : {}), a: a || [...(ZEICHEN[t].nr || [])] });
  const h3 = leeresBlatt('Hauptstromkreis'), s = leeresBlatt('Steuerstromkreis');
  ['L1', 'L2', 'L3'].forEach((n, i) => { h3.teile.push(e('potenzial', 100, 80 + i * 20, n, [])); h3.leit.push(w([100, 80 + i * 20], [300 + i * 40, 160]), w([300 + i * 40, 220], [300 + i * 40, 260]), w([300 + i * 40, 320], [300 + i * 40, 360]), w([300 + i * 40, 420], [300 + i * 40, 480]), w([300 + i * 40, 480], [300 + i * 40, 540])); h3.teile.push(e('klemme', 300 + i * 40, 480, '-X1', [String(i + 1)])); });
  h3.teile.push(e('sicherung3', 300, 160, '-F1'), e('haupt3', 300, 260, '-K1'), e('ueberlast3', 300, 360, '-F2'), e('motor', 300, 540, '-M1'), e('potenzial', 100, 700, 'PE', [])); h3.leit.push(w([100, 700], [400, 600]));
  s.teile.push(e('potenzial', 120, 80, '+24 V', []), e('sicherung1', 120, 100, '-F3'), e('ueberlastk', 120, 180, '-F2'), e('tastero', 320, 280, '-S1', null, 'Aus'), e('tasters', 320, 380, '-S2', null, 'Ein'), e('schliesser', 440, 380, '-K1'), e('spule', 320, 540, '-K1'), e('potenzial', 120, 700, '0 V', []));
  s.leit.push(w([120, 80], [120, 100]), w([120, 160], [120, 180]), w([120, 240], [320, 280]), w([320, 340], [320, 380]), w([320, 360], [440, 380]), w([320, 440], [320, 540]), w([440, 440], [320, 480], true), w([120, 700], [320, 600]));
  return [h3, s];
}
