// Beschreibung der Messarten. Oberfläche, Diagnose und Verlauf lesen alle diese Tabelle.
// Ein Messwert ist { v: Zahl|null, op: '=' | '>' | 'OL' }  ('>' = Messbereich überschritten, 'OL' = kein Durchgang)

const f = (k, name, einheit, extra = {}) => ({ k, name, einheit, ...extra });
const PH = ['L1', 'L2', 'L3'];

// Systeme: '1' = Wechselstrom, '3' = Drehstrom, 'dc' = Gleichstrom
export const MESSARTEN = {
  iso: {
    name: 'Isolation', kurz: 'Riso', symbol: 'MΩ', spannungsfrei: true, op: true,
    zustand: { name: 'Verbraucher', opt: [['ab', 'abgeklemmt'], ['an', 'angeklemmt']] },
    felder: s => s === 'dc' ? [f('P-PE', '+ gegen PE', 'MΩ'), f('M-PE', '− gegen PE', 'MΩ'), f('P-M', '+ gegen −', 'MΩ')]
      : s === '1' ? [f('L1-PE', 'L gegen PE', 'MΩ'), f('N-PE', 'N gegen PE', 'MΩ'), f('L1-N', 'L gegen N', 'MΩ')]
        : [...PH.map(p => f(p + '-PE', p + ' gegen PE', 'MΩ')), f('N-PE', 'N gegen PE', 'MΩ'), f('L1-L2', 'L1 gegen L2', 'MΩ'), f('L2-L3', 'L2 gegen L3', 'MΩ'), f('L1-L3', 'L1 gegen L3', 'MΩ'), ...PH.map(p => f(p + '-N', p + ' gegen N', 'MΩ'))],
    zusatz: [{ k: 'testU', name: 'Prüfspannung', einheit: 'V', opt: [['500', '500 V'], ['250', '250 V'], ['1000', '1000 V'], ['100', '100 V']] }]
  },
  durchgang: {
    name: 'Durchgang der Leiter', kurz: 'R', symbol: 'Ω', spannungsfrei: true, op: true,
    felder: s => s === 'dc' ? [f('P', '+ Leiter', 'Ω'), f('M', '− Leiter', 'Ω')] : s === '1' ? [f('L1', 'L', 'Ω'), f('N', 'N', 'Ω')] : [...PH.map(p => f(p, p, 'Ω')), f('N', 'N', 'Ω')],
    hilfe: 'Einfache Leiterlänge vom Verteiler bis zur Messstelle, Messleitungen abgeglichen.'
  },
  pe: {
    name: 'Schutzleiter', kurz: 'RPE', symbol: 'PE', spannungsfrei: true, op: true,
    felder: () => [f('PE', 'Schutzleiterwiderstand', 'Ω')],
    hilfe: 'Vom Schutzleiteranschluss im Schrank bis zur Messstelle, Messleitungen abgeglichen.'
  },
  zs: {
    name: 'Schleifenimpedanz', kurz: 'Zs', symbol: 'Zs', op: true, systeme: ['1', '3'],
    felder: s => [...(s === '1' ? ['L1'] : PH).map(p => f(p + '-PE', (s === '1' ? 'L' : p) + ' gegen PE (Zs)', 'Ω')), ...(s === '1' ? ['L1'] : PH).map(p => f(p + '-N', (s === '1' ? 'L' : p) + ' gegen N (Zi)', 'Ω'))],
    hilfe: 'Zi (L gegen N) mitmessen hilft enorm: Damit lässt sich der Schutzleiterweg vom Außenleiter unterscheiden.'
  },
  spannung: {
    name: 'Netzspannung', kurz: 'U', symbol: 'V',
    zustand: { name: 'Last', opt: [['aus', 'ohne Last'], ['ein', 'unter Last']] },
    felder: s => s === 'dc' ? [f('P-M', '+ gegen −', 'V'), f('P-PE', '+ gegen PE', 'V'), f('M-PE', '− gegen PE', 'V')]
      : s === '1' ? [f('L1-N', 'L gegen N', 'V'), f('L1-PE', 'L gegen PE', 'V'), f('N-PE', 'N gegen PE', 'V')]
        : [...PH.map(p => f(p + '-N', p + ' gegen N', 'V')), f('L1-L2', 'L1 gegen L2', 'V'), f('L2-L3', 'L2 gegen L3', 'V'), f('L1-L3', 'L3 gegen L1', 'V'), ...PH.map(p => f(p + '-PE', p + ' gegen PE', 'V')), f('N-PE', 'N gegen PE', 'V')]
  },
  drehfeld: {
    name: 'Drehfeld', kurz: 'Drehfeld', symbol: '↻', systeme: ['3'], felder: () => [],
    zusatz: [{ k: 'richtung', name: 'Drehfeld', pflicht: true, opt: [['rechts', 'rechts'], ['links', 'links'], ['keins', 'nicht erkennbar']] }]
  },
  rcd: {
    name: 'RCD / FI', kurz: 'RCD', symbol: 'FI', systeme: ['1', '3'],
    felder: () => [f('ia', 'Auslösestrom (Rampe)', 'mA'), f('t1', 'Auslösezeit bei 1 × IΔn', 'ms'), f('t5', 'Auslösezeit bei 5 × IΔn', 'ms'), f('ub', 'Berührungsspannung', 'V')],
    zusatz: [
      { k: 'ausgeloest', name: 'Bei IΔn ausgelöst?', opt: [['ja', 'ja'], ['nein', 'nein']] },
      { k: 'halb', name: 'Bei ½ × IΔn ausgelöst?', opt: [['nein', 'nein'], ['ja', 'ja']] },
      { k: 'taste', name: 'Prüftaste löst aus?', opt: [['ja', 'ja'], ['nein', 'nein']] },
      { k: 'form', name: 'Prüfstrom', opt: [['ac', 'sinusförmig'], ['pdc', 'pulsierend DC'], ['dc', 'glatt DC']] }]
  },
  widerstand: {
    name: 'Widerstand / Wicklung', kurz: 'R', symbol: 'R', spannungsfrei: true, op: true,
    felder: s => s === '3' ? [f('U-V', 'U gegen V', 'Ω'), f('V-W', 'V gegen W', 'Ω'), f('W-U', 'W gegen U', 'Ω'), f('R', 'Einzelwert', 'Ω')] : [f('R', 'Widerstand', 'Ω')],
    zusatz: [{ k: 'soll', name: 'Sollwert (falls bekannt)', einheit: 'Ω', zahl: true }, { k: 'schaltung', name: 'Wicklung', nur3: true, opt: [['stern', 'Stern'], ['dreieck', 'Dreieck']] }]
  },
  strom: {
    name: 'Strom', kurz: 'I', symbol: 'A',
    felder: s => s === 'dc' ? [f('P', '+ Leiter', 'A'), f('M', '− Leiter', 'A')]
      : [...(s === '1' ? [f('L1', 'L', 'A')] : PH.map(p => f(p, p, 'A'))), f('N', 'N', 'A'), f('PE', 'PE', 'mA'), f('diff', 'Differenzstrom (alle Leiter in der Zange)', 'mA')]
  }
};

export const POSITIONEN = [['anfang', 'Schrank / Abgang'], ['zwischen', 'dazwischen'], ['ende', 'Verbraucher / Ende']];
export const posName = p => (POSITIONEN.find(x => x[0] === p) || [, 'ohne Angabe'])[1];
export const artenFuer = system => Object.entries(MESSARTEN).filter(([, a]) => !a.systeme || a.systeme.includes(system));
export function feldName(typ, key, system) {
  const x = MESSARTEN[typ]?.felder(system).find(y => y.k === key) || MESSARTEN[typ]?.felder('3').find(y => y.k === key);
  return x ? x.name : key;
}
export function feldEinheit(typ, key) {
  for (const s of ['3', '1', 'dc']) { const x = MESSARTEN[typ].felder(s).find(y => y.k === key); if (x) return x.einheit; }
  return '';
}
