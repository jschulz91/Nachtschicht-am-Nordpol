// Anmeldung: Name und ein oder zwei lustige Fakten. Der Wichtel wird automatisch erzeugt und
// kann nur hier neu gewürfelt werden. Danach bleibt er den ganzen Abend gleich.

import { h, wichtelBild, wuerfelKnopf } from '../ui.js';
import { FAKTEN, MAX_FAKTEN } from '../fakten.js';
import { zufallsStartwert } from '../rng.js';
import { speichereProfil } from '../profil.js';

export function anzeigen(wurzel, ctx) {
  let startwert = zufallsStartwert();
  const gewaehlt = [];

  const name = h('input', { id: 'name', type: 'text', maxlength: 20, autocomplete: 'nickname', placeholder: 'Wie heißt du?', required: true });
  const fehler = h('p', { class: 'fehler', role: 'alert' });

  const chipKnoepfe = FAKTEN.map((fakt) => {
    const knopf = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false' }, fakt);
    knopf.addEventListener('click', () => {
      const i = gewaehlt.indexOf(fakt);
      if (i >= 0) gewaehlt.splice(i, 1);
      else if (gewaehlt.length < MAX_FAKTEN) gewaehlt.push(fakt);
      aktualisiereChips();
    });
    return knopf;
  });

  function aktualisiereChips() {
    chipKnoepfe.forEach((knopf, i) => {
      const an = gewaehlt.includes(FAKTEN[i]);
      knopf.setAttribute('aria-pressed', String(an));
      knopf.disabled = !an && gewaehlt.length >= MAX_FAKTEN;
    });
  }

  const bild = h('div', {}, wichtelBild({ seed: startwert, name: 'dich' }, 96));
  const vorschau = h('div', { class: 'profil' },
    bild,
    h('div', { class: 'profil-text' },
      h('h3', {}, 'Dein Wichtel'),
      h('p', { class: 'leise klein' }, 'Gefällt er dir nicht? Dann würfel neu. Nach der Anmeldung bleibt er dir den ganzen Abend treu.'),
      wuerfelKnopf(() => {
        startwert = zufallsStartwert();
        bild.replaceChildren(wichtelBild({ seed: startwert, name: 'dich' }, 96));
      }),
    ),
  );

  const formular = h('form', { class: 'stapel-gross', novalidate: true },
    h('div', { class: 'stapel' },
      h('p', { class: 'augenbraue' }, 'Willkommen'),
      h('h1', {}, 'Ab in die Nachtschicht'),
      h('p', { class: 'leise' }, 'Melde dich an, dann kann es losgehen.'),
    ),
    h('div', { class: 'feld' }, h('label', { for: 'name' }, 'Name'), name),
    h('fieldset', { class: 'feld' },
      h('legend', {}, 'Wähle ein oder zwei Fakten über dich'),
      h('div', { class: 'chips' }, chipKnoepfe),
    ),
    h('div', { class: 'karte' }, vorschau),
    h('div', { class: 'stapel' },
      fehler,
      h('button', { type: 'submit', class: 'knopf knopf-gold knopf-breit' }, 'Los geht’s'),
    ),
  );

  formular.addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = name.value.trim();
    if (!n) { fehler.textContent = 'Bitte gib deinen Namen ein.'; name.focus(); return; }
    if (!gewaehlt.length) { fehler.textContent = 'Bitte wähle mindestens einen Fakt.'; return; }
    const profil = { id: ctx.backend.meineId() || crypto.randomUUID(), name: n, fakten: [...gewaehlt], seed: startwert };
    fehler.textContent = '';
    try {
      await ctx.backend.spielerSpeichern(profil);
    } catch (err) {
      fehler.textContent = err.message;
      return;
    }
    speichereProfil(profil);
    ctx.profil = profil;
    ctx.gehe('start');
  });

  wurzel.append(formular);
}
