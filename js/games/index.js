// Die Minispiele. Noch nicht gebaute stehen als „kommt bald“ in der Auswahl.

import schneeballjagd from './schneeballjagd.js';

export const MINISPIELE = [
  schneeballjagd,
  {
    id: 'rentierrennen',
    name: 'Rentierrennen',
    kurz: 'Auf drei Spuren ins Ziel, Hindernissen ausweichen.',
    verfuegbar: false,
  },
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
