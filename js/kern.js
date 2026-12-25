// Gemeinsamer Zustand und Navigation
import { limitWerte } from './limits.js';
import { einstellung } from './db.js';
import { h } from './ui.js';

// Versionsnummer: steht oben rechts in der App. Muss zu VERSION in sw.js passen (der Selbsttest prüft das).
export const VERSION = '1.7';
export const K = { eigene: {}, L: limitWerte() };
export async function ladeGrenzwerte() { K.eigene = await einstellung('grenzwerte') || {}; K.L = limitWerte(K.eigene); }
export const neu = () => dispatchEvent(new Event('app-neu'));
export const geh = ziel => { if (location.hash === ziel) neu(); else location.hash = ziel; };

const col = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
export const vergl = (a, b) => col.compare(a || '', b || '');
export const ART = { maschine: 'Maschine / Anlage', schrank: 'Schaltschrank', kreis: 'Stromkreis' };
export const knotenName = k => k ? [k.bmk, k.name].filter(Boolean).join(' ') : '';
export const pfadText = (knoten, k) => { const t = []; for (let i = 0; k && i < 9; i++) { t.unshift(knotenName(k)); k = knoten.find(x => x.id === k.elternId); } return t.join(' › '); };

export const reiter = (basis, liste, aktiv) => h`<nav class="reiter" aria-label="Bereiche">${liste.map(([id, name, zahl]) => h`<a href="${basis}/${id}" ${id === aktiv ? h`aria-current="page"` : ''}>${name}${zahl ? h` <b>${zahl}</b>` : ''}</a>`)}</nav>`;
export const SICHERHEIT = h`<p class="hinweis"><b>Nur ein Hinweis.</b> Die Diagnose zeigt mögliche Ursachen. Sie bestätigt keinen Fehler und ist keine Freigabe der Anlage. Beurteilen muss immer die Elektrofachkraft.</p>`;
