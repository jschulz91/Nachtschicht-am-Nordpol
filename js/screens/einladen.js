// Einladen: QR-Code zum Abscannen und der Link zum Verschicken.

import { h } from '../ui.js';
import { CONFIG } from '../config.js';

const TEXT = 'Komm mit in die Nachtschicht am Nordpol! Hier geht es zum Spiel:';

export function anzeigen(wurzel) {
  const adresse = h('p', { class: 'leise klein adresse' }, CONFIG.adresse.replace(/^https:\/\/|\/$/g, ''));

  async function kopiere() {
    try {
      await navigator.clipboard.writeText(CONFIG.adresse);
      kopieren.textContent = 'Link kopiert';
    } catch {
      kopieren.textContent = 'Kopieren hat nicht geklappt';
    }
    setTimeout(() => { kopieren.textContent = 'Link kopieren'; }, 2000);
  }
  const kopieren = h('button', { type: 'button', class: 'knopf knopf-leise', 'aria-live': 'polite', onclick: kopiere }, 'Link kopieren');

  wurzel.append(h('div', { class: 'stapel-gross' },
    h('div', { class: 'stapel' },
      h('p', { class: 'augenbraue' }, 'Mehr Wichtel, mehr Geschenke'),
      h('h1', {}, 'Einladen'),
      h('p', { class: 'leise' }, 'Lass den Code mit der Handykamera abscannen oder verschick den Link.'),
    ),
    h('div', { class: 'stapel' },
      h('div', { class: 'qr' }, h('img', { src: 'qr.svg', width: 252, height: 252, alt: `QR-Code zum Spiel: ${CONFIG.adresse}` })),
      adresse,
    ),
    h('div', { class: 'stapel' },
      h('a', {
        class: 'knopf knopf-gold knopf-breit',
        href: `https://wa.me/?text=${encodeURIComponent(`${TEXT} ${CONFIG.adresse}`)}`,
        target: '_blank',
        rel: 'noopener',
      }, 'Per WhatsApp teilen'),
      kopieren,
    ),
  ));
}
