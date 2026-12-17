// Startseite: eigener Wichtel, Spiel eröffnen, offenen Spielen beitreten.
// Eine Seite im Karussell: anzeigen() gibt die Funktion zurück, die den Inhalt auffrischt.

import { h, wichtelBild, faktenChips } from '../ui.js';
import { minispiel } from '../games/index.js';
import { MAX_SPIELER, imSpiel } from '../regeln.js';
import { jetzt as uhrJetzt } from '../uhr.js';

const OFFEN_HOECHSTENS = 3 * 60 * 60 * 1000; // ältere Lobbys gelten als verwaist

export const TAKT_MS = 5000;

export function anzeigen(wurzel, ctx) {
  const { profil, backend } = ctx;
  const liste = h('div', { class: 'stapel' });
  const fehler = h('p', { class: 'fehler fehler-kompakt', role: 'alert' });

  wurzel.append(h('div', { class: 'stapel-gross' },
    h('div', { class: 'karte' },
      h('div', { class: 'profil' },
        wichtelBild(profil, 96),
        h('div', { class: 'profil-text' },
          h('h1', { style: 'font-size:28px' }, profil.name),
          faktenChips(profil.fakten),
        ),
      ),
    ),
    h('button', { type: 'button', class: 'knopf knopf-gold knopf-breit', onclick: () => ctx.gehe('eroeffnen') }, 'Spiel eröffnen'),
    h('section', { class: 'stapel', 'aria-labelledby': 'offen-titel' },
      h('h2', { id: 'offen-titel' }, 'Offene Spiele'),
      fehler,
      liste,
    ),
  ));

  async function beitreten(spiel) {
    fehler.textContent = '';
    try {
      await backend.spielBeitreten(spiel.id, profil.id);
      ctx.gehe('spiel', { id: spiel.id });
    } catch (err) {
      fehler.textContent = err.message;
    }
  }

  let gezeigt = null;

  async function aktualisiere() {
    const { spiele, spieler } = await backend.offeneSpiele(uhrJetzt() - OFFEN_HOECHSTENS);
    // Nur neu zeichnen, wenn sich etwas geändert hat, sonst geht ein Tipp auf „Beitreten“ verloren.
    const stand = JSON.stringify([spiele, spieler]);
    if (stand === gezeigt) return;
    gezeigt = stand;
    const spielerNachId = new Map(spieler.map((s) => [s.id, s]));
    const meine = spiele.filter((s) => imSpiel(s, profil.id));
    const offen = spiele
      .filter((s) => !s.spieler.includes(profil.id))
      .sort((a, b) => b.erstelltAm - a.erstelltAm);

    const zeilen = [];
    for (const spiel of meine) {
      zeilen.push(spielZeile(spiel, spielerNachId, h('button', { type: 'button', class: 'knopf knopf-gold knopf-zeile', onclick: () => ctx.gehe('spiel', { id: spiel.id }) }, 'Zurück')));
    }
    for (const spiel of offen) {
      const voll = spiel.spieler.length >= MAX_SPIELER;
      zeilen.push(spielZeile(spiel, spielerNachId, h('button', { type: 'button', class: 'knopf knopf-rand knopf-zeile', disabled: voll, onclick: () => beitreten(spiel) }, voll ? 'Voll' : 'Beitreten')));
    }
    liste.replaceChildren(...(zeilen.length ? zeilen : [h('div', { class: 'karte leer' }, 'Gerade ist kein Spiel offen. Eröffne doch eins!')]));
  }

  return aktualisiere;
}

// Eine Zeile pro Spiel, mit dem Wichtel des Spielleiters, damit man „Annas Spiel“ sofort findet.
function spielZeile(spiel, spielerNachId, knopf) {
  const m = minispiel(spiel.minispiel);
  const leiter = spielerNachId.get(spiel.hostId);
  return h('div', { class: 'zeile' },
    leiter ? wichtelBild(leiter, 48) : null,
    h('div', { class: 'zeile-text', style: 'gap:2px' },
      h('span', { class: 'zeile-name' }, leiter ? leiter.name : 'Unbekannt'),
      h('span', { class: 'klein' }, m ? m.name : spiel.minispiel),
      h('span', { class: 'leise klein' },
        `${spiel.spieler.length}/${MAX_SPIELER} Wichtel · ${spiel.runden} ${spiel.runden === 1 ? 'Runde' : 'Runden'}`),
    ),
    knopf,
  );
}
