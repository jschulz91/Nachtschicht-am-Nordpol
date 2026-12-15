# Nachtschicht am Nordpol – Umsetzungsreihenfolge

> Stand: 15.12.2026. Grundlage ist [das Spielkonzept](konzept.md).

Das Spiel hat zwei Backends mit derselben Schnittstelle: ein **lokales Ersatz-Backend**, bei dem
mehrere Browser-Tabs auf einem Rechner gegeneinander spielen, und das **Supabase-Backend** für die
Handys. Welches läuft, steht in `js/config.js`. Bis die Supabase-Zugangsdaten da sind, ist das
lokale eingestellt.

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
| 9  | Zeichnen und Raten              | Live-Zeichnen, vier Antworten, ein Tipp pro Zug, Runde = jeder malt einmal                               | offen    |
| 10 | Supabase anbinden               | SQL für Tabellen und Row Level Security, Supabase-Backend statt des lokalen                              | vorbereitet, wartet auf Zugangsdaten |
| 11 | Veröffentlichen                 | GitHub Pages einschalten, Code nach `main`                                                               | wartet auf Freigabe |

Die Reihenfolge folgt dem Zeitplan im Konzept: erst die Basis, dann die Minispiele nach Aufwand.
Der Geschenketurm bleibt Reserve, falls eines der Spiele nicht rechtzeitig fertig wird.

## Was für Schritt 10 und 11 gebraucht wird

- **Supabase:** Projekt-URL und öffentlicher Schlüssel (anon oder publishable key). Nicht den
  service_role-Key und nicht das Datenbank-Passwort. Wie das Projekt eingerichtet wird, steht in
  [supabase.md](supabase.md).
- **GitHub Pages:** Die Seite wird aus `main` veröffentlicht. Der Code kommt erst nach Freigabe dorthin.

## Lokal testen

Die Seite nutzt JavaScript-Module und muss deshalb über einen kleinen Webserver laufen, nicht als Datei:

```sh
python3 -m http.server 8000
```

Dann im Browser mehrere Tabs öffnen, jeder ist ein eigener Wichtel:

- `http://localhost:8000/?slot=1`
- `http://localhost:8000/?slot=2`
- …

Ohne `?slot=` gibt es einen Wichtel pro Browser, so wie später auf den Handys.
