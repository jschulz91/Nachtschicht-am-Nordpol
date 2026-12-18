// Die Minispiele.
//
// Jedes Minispiel bringt mit:
//   einbauen(el, {...})   baut das Spiel ein und gibt eine Aufräumfunktion zurück
//   dauer                 längste Spielzeit einer Runde in ms, auch als Funktion der Anzahl Wichtel
//   ergebnisText(e)       Ergebnis einer Runde, z. B. „317 Punkte“ oder „38,4 s“
//   rundeText(e)          was eine Runde zum Stand beiträgt, z. B. „+317“
//   summeText(liste)      Stand über alle Runden eines Spielers
// Die Punkte im Ergebnis entscheiden über die Reihenfolge, mehr ist besser.

import schneeballjagd from './schneeballjagd.js';
import rentierrennen from './rentierrennen.js';
import zeichnen from './zeichnen.js';
import gluehwein from './gluehwein.js';
import { rundenSpieler } from '../regeln.js';

export const MINISPIELE = [
  schneeballjagd,
  rentierrennen,
  zeichnen,
  gluehwein,
];

export function minispiel(id) {
  return MINISPIELE.find((m) => m.id === id);
}

// Die längste Spielzeit einer Runde in einem bestimmten Spiel.
export function rundenDauer(spiel) {
  const { dauer } = minispiel(spiel.minispiel);
  return typeof dauer === 'function' ? dauer(rundenSpieler(spiel).length) : dauer;
}
