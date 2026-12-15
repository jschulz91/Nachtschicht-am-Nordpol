// Kleine Helfer zum Bauen der Oberfläche, ohne Framework.

import { aussehenAusStartwert, wichtelSvg } from './wichtel.js';

// Erzeugt ein Element. Text wird immer als Text eingesetzt, nie als HTML.
export function h(tag, eigenschaften = {}, ...kinder) {
  const el = document.createElement(tag);
  for (const [name, wert] of Object.entries(eigenschaften || {})) {
    if (wert == null || wert === false) continue;
    if (name === 'class') el.className = wert;
    else if (name.startsWith('on') && typeof wert === 'function') el.addEventListener(name.slice(2).toLowerCase(), wert);
    else if (wert === true) el.setAttribute(name, '');
    else el.setAttribute(name, String(wert));
  }
  for (const kind of kinder.flat(Infinity)) {
    if (kind == null || kind === false) continue;
    el.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
  return el;
}

// Der Wichtel eines Spielers. Das SVG kommt aus dem Generator, der Name ist darin maskiert.
export function wichtelBild(spieler, groesse = 56) {
  const el = h('div', { class: 'wichtel' });
  el.innerHTML = wichtelSvg(aussehenAusStartwert(spieler.seed), { groesse, titel: `Wichtel von ${spieler.name}` });
  return el;
}

export function faktenChips(fakten = []) {
  if (!fakten.length) return null;
  return h('div', { class: 'chips chips-klein' }, fakten.map((f) => h('span', { class: 'chip-anzeige' }, f)));
}

export function geschenkIcon(groesse = 18) {
  const span = h('span', { 'aria-hidden': 'true', style: 'line-height:0' });
  span.innerHTML = `<svg width="${groesse}" height="${groesse}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><path d="M2.5 9h19M12 9v11.5M12 9c-1.5-3.5-6.5-4.5-6.5-1.5 0 1.5 3 1.5 6.5 1.5Zm0 0c1.5-3.5 6.5-4.5 6.5-1.5 0 1.5-3 1.5-6.5 1.5Z"/></svg>`;
  return span;
}

export function wuerfelKnopf(beiKlick) {
  const icon = h('span', { 'aria-hidden': 'true', style: 'line-height:0' });
  icon.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/></svg>';
  return h('button', { type: 'button', class: 'knopf knopf-rand knopf-klein', onclick: beiKlick }, icon, 'Neu würfeln');
}

export function warten(text) {
  return h('div', { class: 'warten', role: 'status' }, h('span', { class: 'punkt-puls', 'aria-hidden': 'true' }), h('span', {}, text));
}
