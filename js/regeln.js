// Feste Spielregeln, die Frontend und Backend teilen.
// Die Höchstzahl und die Zeiten stehen auch in supabase/schema.sql (spiel_beitreten und
// spiel_weiterschalten).

import { zufallsStartwert } from './rng.js';

export const MAX_SPIELER = 8;
export const MIN_SPIELER = 2;

export const COUNTDOWN_MS = 5000;
export const ZWISCHENSTAND_MS = 6000;
export const NACHFRIST_MS = 8000; // so lange wartet der Spielleiter höchstens auf fehlende Ergebnisse
export const UEBERNAHME_MS = 7000; // so lange warten die anderen dann noch auf den Spielleiter

// Wer ein laufendes Spiel verlässt, bleibt in spiel.spieler, damit Reihenfolge und Endstand stabil
// bleiben. In spiel.gegangen steht, wann er gegangen ist. Auf ihn wartet niemand mehr.
export const istGegangen = (spiel, id) => Boolean(spiel.gegangen && spiel.gegangen[id]);
export const imSpiel = (spiel, id) => spiel.spieler.includes(id) && !istGegangen(spiel, id);
export const aktive = (spiel) => spiel.spieler.filter((id) => !istGegangen(spiel, id));

// Wer in der laufenden Runde mitspielt: alle außer denen, die schon vor dem Countdown gegangen
// sind. Wer währenddessen geht, bleibt drin, damit jedes Handy dieselbe Reihenfolge rechnet.
export function rundenSpieler(spiel) {
  const beginn = spiel.startAt - COUNTDOWN_MS;
  return spiel.spieler.filter((id) => !istGegangen(spiel, id) || spiel.gegangen[id] >= beginn);
}

export function naechsteRunde(spiel, jetzt) {
  return { status: 'runde', runde: spiel.runde + 1, startwert: zufallsStartwert(), startAt: jetzt + COUNTDOWN_MS, rundenendeAt: null };
}

// Was nach einer Runde oder nach dem Zwischenstand kommt.
export function naechsterSchritt(spiel, jetzt) {
  if (spiel.status === 'rundenende') return naechsteRunde(spiel, jetzt);
  return spiel.runde >= spiel.runden
    ? { status: 'beendet', beendetAm: jetzt }
    : { status: 'rundenende', rundenendeAt: jetzt };
}

// Hätte der Spielleiter längst weiterschalten müssen? Dann ist sein Handy wohl aus oder weg.
export function ueberfaellig(spiel, dauer, ergebnisse, jetzt) {
  if (spiel.status === 'rundenende') return jetzt > spiel.rundenendeAt + ZWISCHENSTAND_MS + UEBERNAHME_MS;
  if (spiel.status !== 'runde') return false;
  if (jetzt > spiel.startAt + dauer + NACHFRIST_MS + UEBERNAHME_MS) return true;
  const dieseRunde = ergebnisse.filter((e) => e.runde === spiel.runde);
  return aktive(spiel).every((id) => dieseRunde.some((e) => e.spielerId === id))
    && jetzt > Math.max(...dieseRunde.map((e) => e.am)) + UEBERNAHME_MS;
}
