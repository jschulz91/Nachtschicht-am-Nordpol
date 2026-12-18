// Wertung: Punkte im Spiel, Geschenke nach Platzierung, Rangliste und Statistik.

import { istGegangen } from './regeln.js';

// Für jeden Wichtel, den man hinter sich lässt, ein Geschenk, plus eins fürs Mitmachen.
// Bei 8 Wichteln bekommt Platz 1 also 8 Geschenke, bei 2 Wichteln nur 2. Der letzte Platz bekommt 1.
export function geschenkeFuerPlatz(platz, anzahlWichtel) {
  return Math.max(1, anzahlWichtel - platz + 1);
}

// Punkte je Spieler über alle Runden eines Spiels, mit Platz und Geschenken.
// Die Punkte entscheiden nur über die Reihenfolge. Gleichstand heißt gleicher (besserer) Platz
// und gleich viele Geschenke. Wer vorzeitig gegangen ist, landet hinter allen, die bis zum Schluss
// dabei waren, egal wie viele Punkte er hatte. So wie die Funktion rangliste in supabase/schema.sql.
export function platzierung(spiel, ergebnisse) {
  const zeilen = spiel.spieler.map((spielerId) => ({
    spielerId,
    gegangen: istGegangen(spiel, spielerId),
    punkte: ergebnisse
      .filter((e) => e.spielId === spiel.id && e.spielerId === spielerId)
      .reduce((summe, e) => summe + e.punkte, 0),
  }));
  zeilen.sort((a, b) => a.gegangen - b.gegangen || b.punkte - a.punkte);
  let platz = 0;
  let vorher = null;
  zeilen.forEach((z, i) => {
    const wert = `${z.gegangen}:${z.punkte}`;
    if (wert !== vorher) { platz = i + 1; vorher = wert; }
    z.platz = platz;
    z.geschenke = geschenkeFuerPlatz(platz, zeilen.length);
  });
  return zeilen;
}

// Geschenke über den ganzen Abend, aus allen beendeten Spielen.
export function rangliste(spieler, spiele, ergebnisse) {
  const summe = new Map(spieler.map((s) => [s.id, 0]));
  for (const spiel of spiele.filter((s) => s.status === 'beendet')) {
    for (const z of platzierung(spiel, ergebnisse)) {
      summe.set(z.spielerId, (summe.get(z.spielerId) || 0) + z.geschenke);
    }
  }
  const zeilen = spieler.map((s) => ({ spieler: s, geschenke: summe.get(s.id) || 0 }));
  zeilen.sort((a, b) => b.geschenke - a.geschenke || a.spieler.name.localeCompare(b.spieler.name, 'de'));
  let platz = 0;
  let vorher = null;
  zeilen.forEach((z, i) => {
    if (z.geschenke !== vorher) { platz = i + 1; vorher = z.geschenke; }
    z.platz = platz;
  });
  return zeilen;
}

// Die ersten 50 und man selbst, wie die Funktion rangliste in supabase/schema.sql.
export function ranglistenAuszug(zeilen, ich) {
  return zeilen.filter((z, i) => i < 50 || z.spieler.id === ich);
}

// Persönliche Statistik eines Spielers.
export function statistik(spielerId, spiele, ergebnisse) {
  const beendet = spiele.filter((s) => s.status === 'beendet' && s.spieler.includes(spielerId));
  const werte = { gespielt: beendet.length, gewonnen: 0, podest: 0, geschenke: 0, lieblingsspiel: null, besteTreffer: null, besteZeit: null, geraten: null, laengstesLot: null };
  const zaehler = {};
  for (const spiel of beendet) {
    const ich = platzierung(spiel, ergebnisse).find((z) => z.spielerId === spielerId);
    if (ich.platz === 1) werte.gewonnen++;
    if (ich.platz <= 3) werte.podest++;
    werte.geschenke += ich.geschenke;
    zaehler[spiel.minispiel] = (zaehler[spiel.minispiel] || 0) + 1;
  }
  const lieblings = Object.entries(zaehler).sort((a, b) => b[1] - a[1])[0];
  werte.lieblingsspiel = lieblings ? lieblings[0] : null;
  for (const e of ergebnisse) {
    if (e.spielerId !== spielerId || !e.details) continue;
    if (typeof e.details.treffer === 'number') {
      werte.besteTreffer = Math.max(werte.besteTreffer ?? 0, e.details.treffer);
    }
    if (typeof e.details.laengstesLot === 'number') {
      werte.laengstesLot = Math.max(werte.laengstesLot ?? 0, e.details.laengstesLot);
    }
    if (typeof e.details.geraten === 'number') {
      werte.geraten = (werte.geraten ?? 0) + e.details.geraten;
    }
    if (e.details.imZiel && typeof e.details.zeit === 'number') {
      werte.besteZeit = Math.min(werte.besteZeit ?? Infinity, e.details.zeit);
    }
  }
  return werte;
}
