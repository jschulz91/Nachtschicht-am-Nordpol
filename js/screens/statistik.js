// Persönliche Statistik.

import { h, wichtelBild, faktenChips } from '../ui.js';
import { statistik } from '../wertung.js';
import { minispiel } from '../games/index.js';
import { zeitText } from '../games/rentierrennen.js';

export const TAKT_MS = 20000;

function kachel(zahl, text) {
  return h('div', { class: 'kachel' }, h('span', { class: 'kachel-zahl' }, zahl), h('span', { class: 'kachel-text' }, text));
}

export function anzeigen(wurzel, ctx) {
  const { profil } = ctx;
  const kacheln = h('div', { class: 'kacheln' });
  const mehr = h('div', { class: 'stapel' });

  wurzel.append(h('div', { class: 'stapel-gross' },
    h('div', { class: 'stapel' },
      h('p', { class: 'augenbraue' }, 'Deine Nachtschicht'),
      h('h1', {}, 'Statistik'),
    ),
    h('div', { class: 'karte' },
      h('div', { class: 'profil' },
        wichtelBild(profil, 72),
        h('div', { class: 'profil-text' }, h('h2', {}, profil.name), faktenChips(profil.fakten)),
      ),
    ),
    kacheln,
    mehr,
  ));

  async function aktualisiere() {
    const { spiele, ergebnisse } = await ctx.backend.meineSpiele();
    const s = statistik(profil.id, spiele, ergebnisse);
    kacheln.replaceChildren(
      kachel(String(s.gespielt), s.gespielt === 1 ? 'Spiel gespielt' : 'Spiele gespielt'),
      kachel(String(s.gewonnen), s.gewonnen === 1 ? 'Spiel gewonnen' : 'Spiele gewonnen'),
      kachel(String(s.podest), s.podest === 1 ? 'Podestplatz' : 'Podestplätze'),
      kachel(String(s.geschenke), 'Geschenke'),
    );
    const lieblings = s.lieblingsspiel ? minispiel(s.lieblingsspiel) : null;
    mehr.replaceChildren(
      h('div', { class: 'zeile', style: 'padding:14px 18px' },
        h('span', { class: 'zeile-text leise' }, 'Lieblingsspiel'),
        h('span', { class: 'zeile-name' }, lieblings ? lieblings.name : 'noch keins'),
      ),
      h('div', { class: 'zeile', style: 'padding:14px 18px' },
        h('span', { class: 'zeile-text leise' }, 'Meiste Treffer bei der Schneeballjagd'),
        h('span', { class: 'zeile-name' }, s.besteTreffer == null ? 'noch keine' : String(s.besteTreffer)),
      ),
      h('div', { class: 'zeile', style: 'padding:14px 18px' },
        h('span', { class: 'zeile-text leise' }, 'Schnellste Zeit im Rentierrennen'),
        h('span', { class: 'zeile-name' }, s.besteZeit == null ? 'noch keine' : zeitText(s.besteZeit)),
      ),
      h('div', { class: 'zeile', style: 'padding:14px 18px' },
        h('span', { class: 'zeile-text leise' }, 'Richtig geraten bei Zeichnen und Raten'),
        h('span', { class: 'zeile-name' }, s.geraten == null ? 'noch nichts' : String(s.geraten)),
      ),
      h('div', { class: 'zeile', style: 'padding:14px 18px' },
        h('span', { class: 'zeile-text leise' }, 'Längste Zeit alles im Lot am Glühweinstand'),
        h('span', { class: 'zeile-name' }, s.laengstesLot == null ? 'noch nie' : zeitText(s.laengstesLot)),
      ),
    );
  }

  return aktualisiere;
}
