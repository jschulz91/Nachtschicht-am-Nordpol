// Rangliste: Geschenke über den ganzen Abend.

import { h, wichtelBild, faktenChips, geschenkIcon } from '../ui.js';
import { rangliste } from '../wertung.js';

export function anzeigen(wurzel, ctx) {
  const liste = h('ol', { class: 'liste', 'aria-label': 'Rangliste' });
  wurzel.append(h('div', { class: 'stapel-gross' },
    h('div', { class: 'stapel' },
      h('p', { class: 'augenbraue' }, 'Der ganze Abend'),
      h('h1', {}, 'Rangliste'),
      h('p', { class: 'leise' }, 'Nach jedem Spiel gibt es für jeden Wichtel, den du hinter dir lässt, ein Geschenk, plus eins fürs Mitmachen.'),
    ),
    liste,
  ));

  async function aktualisiere() {
    const [spieler, spiele, ergebnisse] = await Promise.all([ctx.backend.alleSpieler(), ctx.backend.alleSpiele(), ctx.backend.ergebnisse()]);
    const zeilen = rangliste(spieler, spiele, ergebnisse);
    liste.replaceChildren(...zeilen.map((z) => h('li', { class: `zeile ${z.spieler.id === ctx.profil.id ? 'zeile-ich' : ''}` },
      h('span', { class: `platz ${z.platz === 1 && z.geschenke > 0 ? 'platz-1' : ''}` }, `${z.platz}.`),
      wichtelBild(z.spieler, 48),
      h('div', { class: 'zeile-text' },
        h('span', { class: 'zeile-name' }, z.spieler.name),
        faktenChips(z.spieler.fakten),
      ),
      h('span', { class: 'zeile-wert', 'aria-label': `${z.geschenke} Geschenke` }, geschenkIcon(18), String(z.geschenke)),
    )));
  }

  aktualisiere();
  return ctx.backend.beobachten(aktualisiere);
}
