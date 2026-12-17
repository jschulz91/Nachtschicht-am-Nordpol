# Supabase einrichten

Damit die Handys miteinander spielen können, braucht das Spiel ein Supabase-Projekt. Das
Einrichten dauert etwa zehn Minuten, der kostenlose Tarif reicht.

Die Menünamen im Supabase-Dashboard ändern sich ab und zu. Wenn etwas nicht genau so heißt,
hilft meist die Suche oben im Dashboard.

## 1. Projekt anlegen

1. Auf [supabase.com](https://supabase.com) anmelden und **New project** wählen.
2. Name zum Beispiel `nachtschicht-am-nordpol`, Region **Central EU (Frankfurt)**.
3. Das Datenbank-Passwort erzeugen lassen und für dich aufbewahren. Das Spiel braucht es nicht.
4. Falls gefragt: **Data API** eingeschaltet lassen. Den Rest wie vorgeschlagen lassen.

## 2. Tabellen und Regeln anlegen

1. Links **SQL Editor** öffnen, **New query**.
2. Den kompletten Inhalt von [`supabase/schema.sql`](../supabase/schema.sql) einfügen und auf
   **Run** klicken.
3. Falls Supabase vor „destructive operations“ warnt: bestätigen. Das betrifft nur das
   Neuanlegen der Zugriffsregeln, es werden keine Daten gelöscht.

Das Skript lässt sich gefahrlos mehrmals ausführen, etwa nach einer Änderung. Ändert sich
`schema.sql`, das Skript **vor** dem Push auf `main` erneut ausführen: Die neue Seite braucht die
neuen Spalten und Funktionen, sonst findet sie keine Spiele mehr.

## 3. Anonyme Anmeldung einschalten

Jedes Handy meldet sich anonym an, ohne E-Mail oder Passwort.

**Authentication → Sign In / Providers →** „Allow anonymous sign-ins“ einschalten und speichern.

## 4. Anmelde-Limit anheben

Supabase erlaubt standardmäßig nur 30 anonyme Anmeldungen pro Stunde **pro IP-Adresse**. Im
Firmen-WLAN teilen sich oft alle Handys eine Adresse, dann wäre nach 30 Wichteln Schluss.

**Authentication → Rate Limits →** das Limit für anonyme Anmeldungen höher setzen als die Zahl der
Gäste, bei 400 Gästen zum Beispiel auf **1000**, und speichern.

## 5. Zugangsdaten schicken

Gebraucht werden genau zwei Dinge:

| Was                 | Wo                                                     | Sieht so aus                    |
|---------------------|--------------------------------------------------------|---------------------------------|
| Projekt-URL         | **Project Settings → Data API** oder oben **Connect**  | `https://abcdefgh.supabase.co`  |
| Öffentlicher Schlüssel | **Project Settings → API Keys**: der *Publishable key*, oder bei älteren Projekten der *anon public* Key | `sb_publishable_…` oder `eyJ…` |

Diese beiden stehen später im Browser und dürfen öffentlich sein. Die Regeln aus Schritt 2
sorgen dafür, dass trotzdem jeder nur sein eigenes Profil und seine eigenen Ergebnisse ändern
kann.

**Nicht schicken:** den *Secret key* (`sb_secret_…`), den *service_role* Key und das
Datenbank-Passwort. Damit ließen sich alle Regeln umgehen.

Die beiden Werte kommen in [`js/config.js`](../js/config.js), dazu `backend: 'supabase'`.

## Wie viele Handys gleichzeitig?

Der kostenlose Tarif erlaubt [200 Realtime-Verbindungen und 100 Live-Nachrichten pro
Sekunde](https://supabase.com/docs/guides/realtime/limits). Eine Verbindung hält nur, wer gerade in
einem Spiel ist. Startseite und Rangliste laden in festem Takt nach. Mit 8 Wichteln brauchen
Rentierrennen sowie Zeichnen und Raten jeweils etwa 8 bis 9 Nachrichten pro Sekunde, die
Schneeballjagd keine. Zusammen reicht das rechnerisch für gut zehn volle Spiele gleichzeitig. Wird es
mehr, hakt die Live-Anzeige der anderen, die Ergebnisse werden trotzdem gespeichert.

## Vor der Feier: Testdaten löschen

Nach dem Ausprobieren die Rangliste leeren, im **SQL Editor**:

```sql
truncate public.ergebnisse, public.teilnahmen, public.spiele, public.spieler;
```

Die Wichtel auf den Handys bleiben erhalten und tragen sich beim nächsten Öffnen wieder ein.

## Wenn etwas hakt

| Meldung oder Verhalten | Ursache und Abhilfe |
|---|---|
| „In Supabase ist die anonyme Anmeldung noch nicht eingeschaltet“ | Schritt 3 |
| „Gerade melden sich sehr viele an“ | Limit aus Schritt 4 zu niedrig |
| „Keine Verbindung zum Nordpol“ | URL oder Schlüssel in `js/config.js` prüfen. Kostenlose Projekte werden nach einer Woche ohne Nutzung pausiert: im Dashboard **Restore project** wählen. Am besten am Tag der Feier einmal das Spiel öffnen. |
| Rangliste bleibt leer, Konsole meldet `rangliste` nicht gefunden | `schema.sql` ist veraltet: Schritt 2 wiederholen |
| Keine Spiele mehr, Konsole meldet `verlassen_am`, `weg_seit`, `spiel_abbrechen` oder `spiel_weg` nicht gefunden | ebenso: Schritt 2 wiederholen. Hilft das nicht sofort, im SQL Editor `notify pgrst, 'reload schema';` ausführen. |
| Lobby und Spielstand aktualisieren sich nur alle paar Sekunden | Realtime kommt nicht an. Das Spiel funktioniert trotzdem, es lädt zur Sicherheit regelmäßig nach. Prüfen: **Database → Publications →** `supabase_realtime` enthält die vier Tabellen. Unter **Realtime → Settings** darf „nur private Kanäle“ nicht eingeschaltet sein. |
