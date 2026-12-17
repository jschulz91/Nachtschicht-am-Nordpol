// Feste Spielregeln, die Frontend und Backend teilen.
// Die Höchstzahl und die Zeiten stehen auch in supabase/schema.sql (spiel_beitreten und
// spiel_weiterschalten).

import { zufallsStartwert } from './rng.js';
import { jetzt as uhrJetzt } from './uhr.js';

export const MAX_SPIELER = 8;
export const MIN_SPIELER = 2;

export const COUNTDOWN_MS = 5000;
export const ZWISCHENSTAND_MS = 6000;
export const NACHFRIST_MS = 8000; // so lange wartet der Spielleiter höchstens auf fehlende Ergebnisse
export const UEBERNAHME_MS = 7000; // so lange warten die anderen dann noch auf den Spielleiter
export const WEG_MS = 5000; // wer während einer Runde so lange die App verlässt, ist raus

// Wer ein laufendes Spiel verlässt, bleibt in spiel.spieler, damit Reihenfolge und Endstand stabil
// bleiben. In spiel.gegangen steht, wann er gegangen ist. Auf ihn wartet niemand mehr.
//
// Dasselbe gilt für Handys, die während einer Runde länger als WEG_MS minimiert oder gesperrt sind.
// Beim Minimieren meldet sich das Handy ab (spiel.weg: seit wann). Die Zeit zählt frühestens ab dem
// Countdown der Runde und nur, solange es für diese Runde noch kein Ergebnis hat (spiel.fertig).
// Wer in der Lobby oder im Zwischenstand das Handy wegsteckt, muss also zum Start der nächsten
// Runde zurück sein. Dieselbe Regel steht in supabase/schema.sql (raus_ab).
export function rausAb(spiel, id) {
  const verlassen = spiel.gegangen && spiel.gegangen[id];
  if (verlassen != null) return verlassen;
  const weg = spiel.weg && spiel.weg[id];
  if (weg == null || spiel.status !== 'runde' || (spiel.fertig || []).includes(id)) return null;
  return Math.max(weg, spiel.startAt - COUNTDOWN_MS) + WEG_MS;
}

// Seit wann jemand raus ist, oder null.
export function gegangenAm(spiel, id, jetzt = uhrJetzt()) {
  const ab = rausAb(spiel, id);
  return ab != null && ab <= jetzt ? ab : null;
}

export const istGegangen = (spiel, id, jetzt) => gegangenAm(spiel, id, jetzt) != null;
export const istWeg = (spiel, id) => Boolean(spiel.weg && spiel.weg[id] != null);
export const zuLangeWeg = (spiel, id) => istGegangen(spiel, id) && istWeg(spiel, id);
export const imSpiel = (spiel, id, jetzt) => spiel.spieler.includes(id) && !istGegangen(spiel, id, jetzt);
export const aktive = (spiel, jetzt) => spiel.spieler.filter((id) => !istGegangen(spiel, id, jetzt));

// Wer in der laufenden Runde mitspielt: alle außer denen, die schon vor dem Countdown gegangen
// sind. Wer währenddessen geht, bleibt drin, damit jedes Handy dieselbe Reihenfolge rechnet.
export function rundenSpieler(spiel) {
  const beginn = spiel.startAt - COUNTDOWN_MS;
  return spiel.spieler.filter((id) => {
    const ab = rausAb(spiel, id);
    return ab == null || ab >= beginn;
  });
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
// Ist es minimiert oder raus, springt ein anderes Handy ohne die Wartezeit ein.
export function ueberfaellig(spiel, dauer, ergebnisse, jetzt) {
  const frist = istWeg(spiel, spiel.hostId) || istGegangen(spiel, spiel.hostId, jetzt) ? 0 : UEBERNAHME_MS;
  if (spiel.status === 'rundenende') return jetzt > spiel.rundenendeAt + ZWISCHENSTAND_MS + frist;
  if (spiel.status !== 'runde') return false;
  if (jetzt > spiel.startAt + dauer + NACHFRIST_MS + frist) return true;
  const dieseRunde = ergebnisse.filter((e) => e.runde === spiel.runde);
  return aktive(spiel, jetzt).every((id) => dieseRunde.some((e) => e.spielerId === id))
    && jetzt > Math.max(0, ...dieseRunde.map((e) => e.am)) + frist;
}
