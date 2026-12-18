# Nachtschicht am Nordpol – Umsetzungsreihenfolge

> Stand: 16.12.2026. Grundlage ist [das Spielkonzept](konzept.md).

Das Spiel hat zwei Backends mit derselben Schnittstelle: ein **lokales Ersatz-Backend**, bei dem
mehrere Browser-Tabs auf einem Rechner gegeneinander spielen, und das **Supabase-Backend** für die
Handys. Welches läuft, steht in `js/config.js`. Eingestellt ist Supabase, mit
`?backend=lokal` in der Adresse läuft das lokale.

## Reihenfolge

| #  | Schritt                         | Inhalt                                                                                                   | Status   |
|----|---------------------------------|----------------------------------------------------------------------------------------------------------|----------|
| 1  | Grundgerüst                     | Seitenstruktur, Design (Farben, Schrift, Buttons, Chips), Wechsel zwischen den Bildschirmen              | fertig   |
| 2  | Wichtel-Generator               | Wichtel aus einem Zufallswert als SVG, mit den Bausteinen aus dem Entwurf                                | fertig   |
| 3  | Anmeldung                       | Name, ein oder zwei Fakten-Chips, Wichtel wird automatisch erzeugt und gespeichert                       | fertig   |
| 4  | Lokales Backend                 | Spieler, Spiele, Ergebnisse und Live-Kanal, so geschnitten wie später bei Supabase                      | fertig   |
| 5  | Lobby und Spielablauf           | Spiel eröffnen (Minispiel, 1–5 Runden), beitreten (2–8 Wichtel), Start, 5-Sekunden-Countdown, Rundenwechsel | fertig   |
| 6  | Wertung, Rangliste, Statistik   | Punkte, Platzierung, Geschenke nach Platz und Anzahl der Wichtel, Rangliste über den Abend, persönliche Statistik               | fertig   |
| 7  | Grinch-Schneeballjagd           | Erstes Minispiel: braucht keine Live-Daten, nur das Ergebnis am Ende                                     | fertig   |
| 8  | Rentierrennen                   | Drei Spuren, Wischen, Strecke aus Startwert, Fortschritt der anderen live                                | fertig   |
| 9  | Zeichnen und Raten              | Live-Zeichnen, sechs Antworten, ein Tipp pro Zug, Runde = jeder malt einmal                              | fertig   |
| 10 | Supabase anbinden               | SQL für Tabellen und Row Level Security, Supabase-Backend statt des lokalen                              | fertig |
| 11 | Veröffentlichen                 | GitHub Pages einschalten, Code nach `main`                                                               | fertig, jeder Push auf `main` geht online |
| 12 | Glühweinstand                   | Viertes Minispiel: drei Kessel im Sollbereich halten, Ereignisse aus dem Startwert, ohne Live-Daten     | fertig |

Die Reihenfolge folgt dem Zeitplan im Konzept: erst die Basis, dann die Minispiele nach Aufwand.
Der Geschenketurm bleibt Reserve, falls eines der Spiele nicht rechtzeitig fertig wird.

Wie das Supabase-Projekt eingerichtet wird, steht in [supabase.md](supabase.md).

## Lokal testen

Die Seite nutzt JavaScript-Module und muss deshalb über einen kleinen Webserver laufen, nicht als Datei:

```sh
python3 -m http.server 8000
```

Dann im Browser mehrere Tabs öffnen, jeder ist ein eigener Wichtel:

- `http://localhost:8000/?backend=lokal&slot=1`
- `http://localhost:8000/?backend=lokal&slot=2`
- …

Ohne `?slot=` gibt es einen Wichtel pro Browser, so wie später auf den Handys.
