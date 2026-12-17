// Einstieg: lädt das Profil und wechselt zwischen den Bildschirmen.

import { backend } from './backend/index.js';
import { imSpiel } from './regeln.js';
import { ladeProfil, speichereProfil } from './profil.js';
import { h, warten } from './ui.js';
import * as anmeldung from './screens/anmeldung.js';
import * as eroeffnen from './screens/eroeffnen.js';
import * as spiel from './screens/spiel.js';
import * as karussell from './screens/karussell.js';

const BILDSCHIRME = { anmeldung, eroeffnen, spiel };

const wurzel = document.getElementById('app');
const kopf = document.querySelector('.kopf');
let aufraeumen = null;

const ctx = { backend, profil: null, gehe };

// Start, Rangliste, Statistik und Einladen liegen nebeneinander im Karussell, der Rest ersetzt es.
function gehe(name, parameter = {}) {
  const imKarussell = karussell.SEITEN.includes(name);
  if (imKarussell && aufraeumen && aufraeumen.zeigeSeite) { aufraeumen.zeigeSeite(name); return; }
  if (aufraeumen) { aufraeumen(); aufraeumen = null; }
  wurzel.replaceChildren();
  document.body.dataset.modus = imKarussell ? 'karussell' : name === 'spiel' ? 'spiel' : '';
  kopf.hidden = !ctx.profil;
  aufraeumen = imKarussell
    ? karussell.anzeigen(wurzel, ctx, { seite: name, navi: kopf.querySelector('.navi') })
    : BILDSCHIRME[name].anzeigen(wurzel, ctx, parameter) || null;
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
    const { spiele } = await backend.offeneSpiele(Date.now());
    const laufend = spiele.find((s) => imSpiel(s, ctx.profil.id));
    if (laufend) gehe('spiel', { id: laufend.id });
    else gehe('start');
  } catch (fehler) {
    console.error(fehler);
    keineVerbindung(fehler);
  }
}

starte();
