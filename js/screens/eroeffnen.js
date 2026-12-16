// Spiel eröffnen: Minispiel und Rundenzahl wählen.

import { h } from '../ui.js';
import { MINISPIELE } from '../games/index.js';

export function anzeigen(wurzel, ctx) {
  let gewaehlt = MINISPIELE.find((m) => m.verfuegbar).id;
  let runden = 3;
  let rundenGewaehlt = false; // sonst schlägt jedes Minispiel eine passende Anzahl vor
  const fehler = h('p', { class: 'fehler', role: 'alert' });
  const rundenHinweis = h('p', { class: 'leise klein' });

  const wahlKnoepfe = MINISPIELE.map((m) => h('button', {
    type: 'button',
    class: 'wahl',
    'aria-pressed': String(m.id === gewaehlt),
    disabled: !m.verfuegbar,
    onclick: () => { gewaehlt = m.id; if (!rundenGewaehlt) runden = m.id === 'zeichnen' ? 1 : 3; aktualisiere(); },
  },
  h('span', { class: 'wahl-text' },
    h('span', { class: 'wahl-titel' }, m.name),
    h('span', { class: 'wahl-unter' }, m.kurz),
  ),
  m.verfuegbar ? null : h('span', { class: 'marke-bald' }, 'kommt bald'),
  ));

  const segmentKnoepfe = [1, 2, 3, 4, 5].map((n) => h('button', {
    type: 'button',
    class: 'segment',
    'aria-pressed': String(n === runden),
    'aria-label': `${n} ${n === 1 ? 'Runde' : 'Runden'}`,
    onclick: () => { runden = n; rundenGewaehlt = true; aktualisiere(); },
  }, String(n)));

  function aktualisiere() {
    wahlKnoepfe.forEach((k, i) => k.setAttribute('aria-pressed', String(MINISPIELE[i].id === gewaehlt)));
    segmentKnoepfe.forEach((k, i) => k.setAttribute('aria-pressed', String(i + 1 === runden)));
    rundenHinweis.textContent = gewaehlt === 'zeichnen'
      ? 'Eine Runde heißt: Jeder malt einmal. Das dauert pro Wichtel eine halbe Minute.'
      : 'Eine Runde ist ein Durchgang.';
  }
  aktualisiere();

  async function eroeffne() {
    fehler.textContent = '';
    try {
      const spiel = await ctx.backend.spielEroeffnen({ hostId: ctx.profil.id, minispiel: gewaehlt, runden });
      ctx.gehe('spiel', { id: spiel.id });
    } catch (err) {
      fehler.textContent = err.message;
    }
  }

  wurzel.append(h('div', { class: 'stapel-gross' },
    h('div', { class: 'stapel' },
      h('p', { class: 'augenbraue' }, 'Neues Spiel'),
      h('h1', {}, 'Spiel eröffnen'),
    ),
    h('fieldset', { class: 'feld' }, h('legend', {}, 'Minispiel'), h('div', { class: 'wahlen' }, wahlKnoepfe)),
    h('fieldset', { class: 'feld' }, h('legend', {}, 'Runden'), h('div', { class: 'segmente' }, segmentKnoepfe), rundenHinweis),
    h('div', { class: 'stapel' },
      fehler,
      h('button', { type: 'button', class: 'knopf knopf-gold knopf-breit', onclick: eroeffne }, 'Eröffnen'),
      h('button', { type: 'button', class: 'knopf knopf-leise', onclick: () => ctx.gehe('start') }, 'Zurück'),
    ),
  ));
}
