// Grenz- und Richtwerte mit Herkunft. Voreinstellung: Österreich.
// status: 'at'         = in einer österreichischen Quelle nachgelesen (Stand OVE E 8101:2019, nicht im Normtext selbst)
//         'andere'     = andere Quelle (Hersteller, deutsche Norm, Lexikon), für Österreich nicht bestätigt
//         'ungeprueft' = Arbeitswert dieser App, KEIN Normwert
// Alle Werte sind in der App unter Mehr > Grenzwerte änderbar.

export const NORMSTAND = 'Die österreichischen Werte haben den Stand OVE E 8101:2019. Seit 1.10.2025 gibt es eine neue Ausgabe, die hier nicht eingesehen werden konnte. Vor Prüfungen in der aktuellen Norm gegenprüfen.';

const E10 = { status: 'at', quelle: 'OVE-Fachinformation E10 (2023-01-13), zitiert OVE E 8101:2019+AC1:2020, 525.001.AT', url: 'https://shop.ove.at/free-download/740808' };
const REI = (seite, stelle) => ({ status: 'at', quelle: `Skriptum „Prüfen elektrischer Anlagen“, ET Reiterer 2020, S. ${seite}, gibt OVE E 8101:2019 wieder (${stelle})`, url: 'https://www.rekirsch.at/user_html/1282834349/pix/a/media/Pdf/01_34795_Skriptum_Dokumentation_E-Anlage_2.0a_Rei_KFE_s.pdf' });
const ABB = { status: 'andere', quelle: 'ABB-Druckschrift 2CDC423006B0101, S. 5, nach deutscher VDE 0664', url: 'https://library.e.abb.com/public/aaf06975d9a7d2f3c1257d9e00422af6/2CDC423006B0101.pdf' };
const EIGEN = { status: 'ungeprueft', quelle: 'Arbeitswert dieser App, kein Normwert', url: '' };

export const LIMITS = [
  { gruppe: 'Isolation', id: 'isoMin', name: 'Mindestwert bis 500 V (Prüfspannung 500 V)', wert: 1, einheit: 'MΩ', ...REI(37, 'Tab. 6.1') },
  { gruppe: 'Isolation', id: 'isoMinSelv', name: 'Mindestwert SELV/PELV (Prüfspannung 250 V)', wert: 0.5, einheit: 'MΩ', ...REI(37, 'Tab. 6.1') },
  { gruppe: 'Isolation', id: 'isoMin1000', name: 'Mindestwert über 500 V (Prüfspannung 1000 V)', wert: 1, einheit: 'MΩ', ...REI(37, 'Tab. 6.1') },

  { gruppe: 'Motor', id: 'motorIso', name: 'Isolation Motor, Mindestwert (Prüfspannung 500 V)', wert: 1, einheit: 'MΩ', status: 'andere', quelle: 'Chauvin Arnoux Austria zu EN 60204-1 (Maschinen), nur Auszug gelesen', url: 'https://www.chauvin-arnoux.at/sites/default/files/documents/linkedin_isolationsmessung_.pdf', hinweis: 'Gilt für die elektrische Ausrüstung von Maschinen. Angaben des Motorherstellers gehen vor.' },
  { gruppe: 'Motor', id: 'motorNeu', name: 'Isolation Motor, neu oder instand gesetzt', wert: 10, einheit: 'MΩ', status: 'andere', quelle: 'Siemens-Betriebsanleitung 1LP3, S. B14, nur Auszug gelesen', url: 'https://www.manualslib.com/manual/1716343/Siemens-1lp3.html?page=14', hinweis: 'Bei 20 bis 30 °C. Andere Hersteller nennen andere Werte.' },

  { gruppe: 'Spannungsfall', id: 'duGesamt', name: 'Übergabestelle bis letztes Verbrauchsgerät', wert: 4, einheit: '%', ...E10 },
  { gruppe: 'Spannungsfall', id: 'duVerbraucher', name: 'Nach der Messeinrichtung', wert: 3, einheit: '%', ...E10, hinweis: 'Aufteilung 1 % + 3 %, in Ausnahmefällen mit dem Netzbetreiber anders vereinbar.' },

  { gruppe: 'Netzspannung', id: 'uTol', name: 'Abweichung von der Nennspannung', wert: 10, einheit: '%', status: 'andere', quelle: 'Wikipedia zu EN 50160 (±10 %, 10-min-Mittelwerte)', url: 'https://de.wikipedia.org/wiki/EN_50160', hinweis: 'Gilt für das öffentliche Netz an der Übergabestelle, nicht als Grenzwert in der Anlage.' },
  { gruppe: 'Netzspannung', id: 'uUnsym', name: 'Auffällige Abweichung zwischen den Außenleitern', wert: 3, einheit: '%', ...EIGEN },
  { gruppe: 'Netzspannung', id: 'nPe', name: 'Auffällige Spannung N gegen PE', wert: 5, einheit: 'V', ...EIGEN },

  { gruppe: 'Schleifenimpedanz', id: 'mB', name: 'Ausschaltstromfaktor m, LS B, Endstromkreis bis 32 A', wert: 5, einheit: '× In', ...REI(44, '411.4.4.002.2.AT') },
  { gruppe: 'Schleifenimpedanz', id: 'mC', name: 'Ausschaltstromfaktor m, LS C, Endstromkreis bis 32 A', wert: 10, einheit: '× In', ...REI(44, '411.4.4.002.2.AT') },
  { gruppe: 'Schleifenimpedanz', id: 'mD', name: 'Ausschaltstromfaktor m, LS D, Endstromkreis bis 32 A', wert: 20, einheit: '× In', ...REI(44, '411.4.4.002.2.AT') },
  { gruppe: 'Schleifenimpedanz', id: 'mG', name: 'Ausschaltstromfaktor m, Schmelzsicherung gG, Endstromkreis bis 32 A', wert: 10, einheit: '× In', ...REI(44, '411.4.4.002.2.AT') },
  { gruppe: 'Schleifenimpedanz', id: 'mV', name: 'Ausschaltstromfaktor m, Verteilungsleitung oder über 32 A', wert: 3.5, einheit: '× In', ...REI(44, '411.4.4.002.1.AT') },
  { gruppe: 'Schleifenimpedanz', id: 'zsFaktor', name: 'Bewertung des Messwerts (2/3-Regel, Erwärmung im Fehlerfall)', wert: 2 / 3, einheit: '', ...REI('43 und 52', 'Teil 6 Anhang D') },
  { gruppe: 'Schleifenimpedanz', id: 'ttFaktor', name: 'TT mit RCD: Zs ≤ U0 / (Faktor × IΔn)', wert: 5, einheit: '× IΔn', ...REI(39, '411.5.3') },
  { gruppe: 'Schleifenimpedanz', id: 'ttMax', name: 'TT mit RCD: Zs höchstens', wert: 100, einheit: 'Ω', ...REI(39, '411.5.3') },
  { gruppe: 'Schleifenimpedanz', id: 'uBeruehr', name: 'Auffällige Berührungsspannung', wert: 50, einheit: 'V', status: 'andere', quelle: 'Fachblog, im Normtext nicht geprüft. Sonderbereiche können strenger sein', url: 'https://www.maherzahra.com/blog/wiederkehrende-pruefung' },

  { gruppe: 'RCD', id: 'rcdT1', name: 'Ausschaltzeit bei 1 × IΔn, allgemein und G, max.', wert: 300, einheit: 'ms', ...REI(40, 'Tab. 6.001.AT') },
  { gruppe: 'RCD', id: 'rcdS1max', name: 'Selektiv [S] bei 1 × IΔn, max.', wert: 500, einheit: 'ms', ...REI(40, 'Tab. 6.001.AT') },
  { gruppe: 'RCD', id: 'rcdS1min', name: 'Selektiv [S] bei 1 × IΔn, min.', wert: 130, einheit: 'ms', ...ABB },
  { gruppe: 'RCD', id: 'rcdT5', name: 'Ausschaltzeit bei 5 × IΔn, allgemein, max.', wert: 40, einheit: 'ms', ...ABB },
  { gruppe: 'RCD', id: 'rcdS5min', name: 'Selektiv [S] bei 5 × IΔn, min.', wert: 50, einheit: 'ms', ...ABB },
  { gruppe: 'RCD', id: 'rcdS5max', name: 'Selektiv [S] bei 5 × IΔn, max.', wert: 150, einheit: 'ms', ...ABB },
  { gruppe: 'RCD', id: 'rcdImax', name: 'Auslösestrom sinusförmig, max.', wert: 1, einheit: '× IΔn', ...REI(40, 'Teil 6, Ausschaltung bei höchstens IΔn') },
  { gruppe: 'RCD', id: 'rcdImin', name: 'Auslösestrom sinusförmig, min.', wert: 0.5, einheit: '× IΔn', ...ABB },
  { gruppe: 'RCD', id: 'rcdIminP', name: 'Auslösestrom pulsierender Gleichstrom, min.', wert: 0.35, einheit: '× IΔn', ...ABB },
  { gruppe: 'RCD', id: 'rcdImaxP', name: 'Auslösestrom pulsierender Gleichstrom, max.', wert: 1.4, einheit: '× IΔn', ...ABB },
  { gruppe: 'RCD', id: 'rcdIminD', name: 'Auslösestrom glatter Gleichstrom (Typ B), min.', wert: 0.5, einheit: '× IΔn', ...ABB },
  { gruppe: 'RCD', id: 'rcdImaxD', name: 'Auslösestrom glatter Gleichstrom (Typ B), max.', wert: 2, einheit: '× IΔn', ...ABB },
  { gruppe: 'RCD', id: 'ableit', name: 'Auffälliger Ableitstrom im Betrieb', wert: 0.4, einheit: '× IΔn', ...ABB, quelle: 'ABB-Druckschrift 2CDC423006B0101, S. 11, nach deutscher DIN VDE 0100-530' },

  { gruppe: 'Leiterwiderstand', id: 'kappaCu', name: 'Leitfähigkeit Kupfer', wert: 56, einheit: 'm/(Ω·mm²)', ...REI('60 der PDF-Datei', 'Rechenblatt') },
  { gruppe: 'Leiterwiderstand', id: 'kappaAl', name: 'Leitfähigkeit Aluminium', wert: 36, einheit: 'm/(Ω·mm²)', ...REI('60 der PDF-Datei', 'Rechenblatt') },
  { gruppe: 'Leiterwiderstand', id: 'alpha', name: 'Temperaturbeiwert (Kupfer)', wert: 0.00393, einheit: '1/K', status: 'andere', quelle: 'Tabelle Multi-CB, hier auch für Aluminium verwendet', url: 'https://www.multi-circuit-boards.eu/fileadmin/pdf/grundwissen-elektronik/LP_Passive_elektronische_Bauelemente_www.multi-cb.de.pdf' },
  { gruppe: 'Leiterwiderstand', id: 'rFaktor', name: 'Auffällig ab diesem Vielfachen des Rechenwerts', wert: 1.5, einheit: '×', ...EIGEN },
  { gruppe: 'Leiterwiderstand', id: 'rZuschlag', name: 'Zuschlag für Klemmen und Messspitzen', wert: 0.1, einheit: 'Ω', ...EIGEN },
  { gruppe: 'Leiterwiderstand', id: 'peRicht', name: 'Schutzleiter-Richtwert, wenn Länge oder Querschnitt fehlen', wert: 1, einheit: 'Ω', ...EIGEN },

  { gruppe: 'Schaltschrank', id: 'kSchrank', name: 'Wärmedurchgang Stahlblech, innen, ruhende Luft', wert: 5.5, einheit: 'W/(m²·K)', status: 'andere', quelle: 'Rittal-Unterlage zur Schaltschrank-Klimatisierung (nur Auszug gelesen)', url: 'https://www.rittal.com/imf/none/5_263' },
  { gruppe: 'Schaltschrank', id: 'tInnen', name: 'Gewünschte höchste Innentemperatur', wert: 35, einheit: '°C', ...EIGEN },

  { gruppe: 'Vergleich', id: 'wicklung', name: 'Auffälliger Unterschied zwischen Wicklungen', wert: 5, einheit: '%', ...EIGEN },
  { gruppe: 'Vergleich', id: 'sollR', name: 'Auffällige Abweichung vom eingetragenen Sollwiderstand', wert: 20, einheit: '%', ...EIGEN },
  { gruppe: 'Vergleich', id: 'iUnsym', name: 'Auffälliger Stromunterschied zwischen Leitern', wert: 10, einheit: '%', ...EIGEN },
  { gruppe: 'Vergleich', id: 'trendIso', name: 'Verlauf: Isolation verändert um', wert: 50, einheit: '%', ...EIGEN },
  { gruppe: 'Vergleich', id: 'trendR', name: 'Verlauf: Widerstand, Zeit oder Strom verändert um', wert: 30, einheit: '%', ...EIGEN },
  { gruppe: 'Vergleich', id: 'trendU', name: 'Verlauf: Spannung verändert um', wert: 5, einheit: '%', ...EIGEN },
  { gruppe: 'Vergleich', id: 'tage', name: 'Messungen nur vergleichen, wenn höchstens so weit auseinander', wert: 7, einheit: 'Tage', ...EIGEN }
];

export const STATUS_TEXT = { at: 'Österreichische Quelle', andere: 'Andere Quelle, für Österreich nicht bestätigt', ungeprueft: 'Ungeprüfter Arbeitswert', eigen: 'Eigener Wert' };
export const limitDef = id => LIMITS.find(l => l.id === id);

// eigene: { id: zahl }
export function limitWerte(eigene = {}) {
  const w = {};
  for (const l of LIMITS) w[l.id] = Number.isFinite(eigene?.[l.id]) ? eigene[l.id] : l.wert;
  return w;
}
