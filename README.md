# Nachtschicht am Nordpol

Ein Partyspiel für die Weihnachtsfeier: Alle spielen auf ihren Handys als Wichtel kurze
Weihnachts-Minispiele gegeneinander und sammeln Geschenke für die Rangliste.

- [Spielkonzept](docs/konzept.md)
- [Umsetzungsreihenfolge und Stand](docs/umsetzung.md)

## Lokal starten

Die Seite besteht aus einfachem HTML, CSS und JavaScript ohne Build-Schritt. Sie braucht nur
einen kleinen Webserver:

```sh
python3 -m http.server 8000
```

Dann `http://localhost:8000/?slot=1` und `http://localhost:8000/?slot=2` in zwei Tabs öffnen.
Jeder Tab ist ein eigener Wichtel. Bis Supabase angebunden ist, laufen die Daten über ein
lokales Ersatz-Backend im Browser.

## Aufbau

| Ordner / Datei        | Inhalt                                                        |
|-----------------------|---------------------------------------------------------------|
| `index.html`          | Seitengerüst                                                  |
| `css/style.css`       | Design: Nachtblau, Gold, Schrift Outfit                       |
| `js/app.js`           | Einstieg und Wechsel zwischen den Bildschirmen                |
| `js/screens/`         | Anmeldung, Start, Spiel eröffnen, Spielablauf, Rangliste, Statistik |
| `js/games/`           | Die Minispiele                                                |
| `js/backend/`         | Datenzugriff: heute lokal, später Supabase                    |
| `js/wichtel.js`       | Wichtel-Generator                                             |
| `js/wertung.js`       | Punkte, Platzierung, Geschenke, Rangliste, Statistik          |
| `js/config.js`        | Einstellungen, hier kommen später die Supabase-Daten hinein   |
