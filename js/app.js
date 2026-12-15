// Einstieg: lädt das Profil und wechselt zwischen den Bildschirmen.

import { backend } from './backend/index.js';
import { ladeProfil, speichereProfil } from './profil.js';
import { h, warten } from './ui.js';
import * as anmeldung from './screens/anmeldung.js';
import * as start from './screens/start.js';
import * as eroeffnen from './screens/eroeffnen.js';
import * as spiel from './screens/spiel.js';
import * as rangliste from './screens/rangliste.js';
import * as statistik from './screens/statistik.js';

const BILDSCHIRME = { anmeldung, start, eroeffnen, spiel, rangliste, statistik };

const wurzel = document.getElementById('app');
const kopf = document.querySelector('.kopf');
let aufraeumen = null;

const ctx = { backend, profil: null, gehe };

function gehe(name, parameter = {}) {
  if (aufraeumen) { aufraeumen(); aufraeumen = null; }
  wurzel.replaceChildren();
  document.body.dataset.modus = name === 'spiel' ? 'spiel' : '';
  kopf.hidden = !ctx.profil;
  for (const link of kopf.querySelectorAll('.navi a')) {
    if (link.dataset.ziel === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  aufraeumen = BILDSCHIRME[name].anzeigen(wurzel, ctx, parameter) || null;
  window.scrollTo(0, 0);
}

kopf.addEventListener('click', (e) => {
  const link = e.target.closest('[data-ziel]');
  if (!link) return;
  e.preventDefault();
  if (document.body.dataset.modus === 'spiel') return;
  gehe(link.dataset.ziel);
});

function keineVerbindung(fehler) {
  kopf.hidden = true;
  wurzel.replaceChildren(h('div', { class: 'stapel', style: 'padding-top:12vh' },
    h('h1', {}, 'Hoppla!'),
    h('p', { class: 'leise' }, fehler.message),
    h('button', { type: 'button', class: 'knopf knopf-gold knopf-breit', onclick: () => location.reload() }, 'Nochmal versuchen'),
  ));
}

async function starte() {
  kopf.hidden = true;
  wurzel.replaceChildren(h('div', { style: 'padding-top:20vh;display:flex;justify-content:center' }, warten('Verbinde mit dem Nordpol …')));
  try {
    await backend.start();
    ctx.profil = ladeProfil();
    // Mit Supabase ist die Spieler-ID die der Anmeldung. Ein älteres Profil bekommt sie hier.
    const id = backend.meineId();
    if (ctx.profil && id && ctx.profil.id !== id) {
      ctx.profil = { ...ctx.profil, id };
      speichereProfil(ctx.profil);
    }
    if (!ctx.profil) { gehe('anmeldung'); return; }
    await backend.spielerSpeichern(ctx.profil);
    // Wer mitten in einem Spiel neu lädt, landet wieder darin.
    const spiele = await backend.alleSpiele();
    const laufend = spiele.find((s) => s.spieler.includes(ctx.profil.id) && !['beendet', 'abgebrochen'].includes(s.status));
    if (laufend) gehe('spiel', { id: laufend.id });
    else gehe('start');
  } catch (fehler) {
    console.error(fehler);
    keineVerbindung(fehler);
  }
}

starte();
