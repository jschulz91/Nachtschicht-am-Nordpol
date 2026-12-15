// Wertung: Punkte im Spiel, Geschenke nach Platzierung, Rangliste und Statistik.

export const GESCHENKE_NACH_PLATZ = [10, 7, 5];
export const GESCHENKE_FUERS_MITMACHEN = 2;

export function geschenkeFuerPlatz(platz) {
  return GESCHENKE_NACH_PLATZ[platz - 1] ?? GESCHENKE_FUERS_MITMACHEN;
}

// Punkte je Spieler über alle Runden eines Spiels, mit Platz und Geschenken.
// Gleichstand heißt gleicher Platz und gleich viele Geschenke.
export function platzierung(spiel, ergebnisse) {
  const zeilen = spiel.spieler.map((spielerId) => ({
    spielerId,
    punkte: ergebnisse
      .filter((e) => e.spielId === spiel.id && e.spielerId === spielerId)
      .reduce((summe, e) => summe + e.punkte, 0),
  }));
  zeilen.sort((a, b) => b.punkte - a.punkte);
  let platz = 0;
  let vorher = null;
  zeilen.forEach((z, i) => {
    if (z.punkte !== vorher) { platz = i + 1; vorher = z.punkte; }
    z.platz = platz;
    z.geschenke = geschenkeFuerPlatz(platz);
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

// Persönliche Statistik eines Spielers.
export function statistik(spielerId, spiele, ergebnisse) {
  const beendet = spiele.filter((s) => s.status === 'beendet' && s.spieler.includes(spielerId));
  const werte = { gespielt: beendet.length, gewonnen: 0, podest: 0, geschenke: 0, lieblingsspiel: null, besteTreffer: null };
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
  }
  return werte;
}
