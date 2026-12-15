// Startseite: eigener Wichtel, Spiel eröffnen, offenen Spielen beitreten.

import { h, wichtelBild, faktenChips, wuerfelKnopf } from '../ui.js';
import { minispiel } from '../games/index.js';
import { MAX_SPIELER } from '../backend/lokal.js';
import { zufallsStartwert } from '../rng.js';
import { speichereProfil } from '../profil.js';

const OFFEN_HOECHSTENS = 3 * 60 * 60 * 1000; // ältere Lobbys gelten als verwaist

export function anzeigen(wurzel, ctx) {
  const { profil, backend } = ctx;
  const liste = h('div', { class: 'stapel' });
  const fehler = h('p', { class: 'fehler', role: 'alert' });
  const bild = h('div', {}, wichtelBild(profil, 96));

  // Neuer Startwert, neuer Wichtel. Er gilt sofort überall, auch in Rangliste und Lobby.
  async function neuWuerfeln() {
    profil.seed = zufallsStartwert();
    speichereProfil(profil);
    bild.replaceChildren(wichtelBild(profil, 96));
    await backend.spielerSpeichern(profil);
  }

  wurzel.append(h('div', { class: 'stapel-gross' },
    h('div', { class: 'stapel' },
      h('p', { class: 'augenbraue' }, 'Schön, dass du da bist'),
      h('div', { class: 'karte' },
        h('div', { class: 'profil' },
          bild,
          h('div', { class: 'profil-text' },
            h('h1', { style: 'font-size:28px' }, profil.name),
            faktenChips(profil.fakten),
            wuerfelKnopf(neuWuerfeln),
          ),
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

  async function aktualisiere() {
    const [spiele, spieler] = await Promise.all([backend.alleSpiele(), backend.alleSpieler()]);
    const namen = new Map(spieler.map((s) => [s.id, s.name]));
    const jetzt = Date.now();
    const meine = spiele.filter((s) => s.spieler.includes(profil.id) && !['beendet', 'abgebrochen'].includes(s.status));
    const offen = spiele
      .filter((s) => s.status === 'lobby' && !s.spieler.includes(profil.id) && jetzt - s.erstelltAm < OFFEN_HOECHSTENS)
      .sort((a, b) => b.erstelltAm - a.erstelltAm);

    const zeilen = [];
    for (const spiel of meine) {
      zeilen.push(spielZeile(spiel, namen, h('button', { type: 'button', class: 'knopf knopf-gold', onclick: () => ctx.gehe('spiel', { id: spiel.id }) }, 'Zurück')));
    }
    for (const spiel of offen) {
      const voll = spiel.spieler.length >= MAX_SPIELER;
      zeilen.push(spielZeile(spiel, namen, h('button', { type: 'button', class: 'knopf knopf-rand', disabled: voll, onclick: () => beitreten(spiel) }, voll ? 'Voll' : 'Beitreten')));
    }
    liste.replaceChildren(...(zeilen.length ? zeilen : [h('div', { class: 'karte leer' }, 'Gerade ist kein Spiel offen. Eröffne doch eins!')]));
  }

  aktualisiere();
  return backend.beobachten(aktualisiere);
}

function spielZeile(spiel, namen, knopf) {
  const m = minispiel(spiel.minispiel);
  return h('div', { class: 'zeile', style: 'padding:14px 14px 14px 18px' },
    h('div', { class: 'zeile-text' },
      h('span', { class: 'zeile-name' }, m ? m.name : spiel.minispiel),
      h('span', { class: 'leise klein' },
        `von ${namen.get(spiel.hostId) || 'unbekannt'} · ${spiel.spieler.length}/${MAX_SPIELER} Wichtel · ${spiel.runden} ${spiel.runden === 1 ? 'Runde' : 'Runden'}`),
    ),
    knopf,
  );
}
