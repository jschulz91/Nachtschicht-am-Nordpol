# Nachtschicht am Nordpol

Ein Partyspiel für die Weihnachtsfeier: Alle spielen auf ihren Handys als Wichtel kurze
Weihnachts-Minispiele gegeneinander und sammeln Geschenke für die Rangliste.

- [Spielkonzept](docs/konzept.md)
- [Umsetzungsreihenfolge und Stand](docs/umsetzung.md)
- [Supabase einrichten](docs/supabase.md)

## Lokal starten

Die Seite besteht aus einfachem HTML, CSS und JavaScript ohne Build-Schritt. Sie braucht nur
einen kleinen Webserver:

```sh
python3 -m http.server 8000
```

Dann `http://localhost:8000/?backend=lokal&slot=1` und `http://localhost:8000/?backend=lokal&slot=2` in zwei Tabs öffnen.
Jeder Tab ist ein eigener Wichtel. Mit `backend=lokal` bleiben die Daten im Browser, ohne den
Zusatz geht es an das echte Supabase-Projekt, siehe [Supabase einrichten](docs/supabase.md).

## Aufbau

| Ordner / Datei        | Inhalt                                                        |
|-----------------------|---------------------------------------------------------------|
| `index.html`          | Seitengerüst                                                  |
| `css/style.css`       | Design: Nachtblau, Gold, Schrift Outfit                       |
| `js/app.js`           | Einstieg und Wechsel zwischen den Bildschirmen                |
| `js/screens/`         | Anmeldung, Spiel eröffnen, Spielablauf und das Karussell mit Start, Rangliste, Statistik, Einladen |
| `js/games/`           | Die Minispiele                                                |
| `js/backend/`         | Datenzugriff: lokal im Browser oder über Supabase             |
| `js/vendor/`          | Supabase-Bibliothek, mitgeliefert statt von einem fremden Server |
| `supabase/schema.sql` | Tabellen, Zugriffsregeln und Funktionen für Supabase          |
| `js/wichtel.js`       | Wichtel-Generator                                             |
| `js/wertung.js`       | Punkte, Platzierung, Geschenke, Rangliste, Statistik          |
| `qr.svg`              | QR-Code zur Adresse des Spiels, für die Seite „Einladen“     |
| `js/config.js`        | Einstellungen: welches Backend, Supabase-URL und öffentlicher Schlüssel |
