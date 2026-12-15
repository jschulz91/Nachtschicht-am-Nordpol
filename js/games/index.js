// Die Minispiele. Noch nicht gebaute stehen als „kommt bald“ in der Auswahl.
//
// Jedes Minispiel bringt mit:
//   einbauen(el, {...})   baut das Spiel ein und gibt eine Aufräumfunktion zurück
//   dauer                 längste Spielzeit einer Runde in ms
//   ergebnisText(e)       Ergebnis einer Runde, z. B. „317 Punkte“ oder „38,4 s“
//   rundeText(e)          was eine Runde zum Stand beiträgt, z. B. „+317“
//   summeText(liste)      Stand über alle Runden eines Spielers
// Die Punkte im Ergebnis entscheiden über die Reihenfolge, mehr ist besser.

import schneeballjagd from './schneeballjagd.js';
import rentierrennen from './rentierrennen.js';

export const MINISPIELE = [
  schneeballjagd,
  rentierrennen,
  {
    id: 'zeichnen',
    name: 'Zeichnen und Raten',
    kurz: 'Einer malt, alle anderen raten.',
    verfuegbar: false,
  },
];

export function minispiel(id) {
  return MINISPIELE.find((m) => m.id === id);
}
