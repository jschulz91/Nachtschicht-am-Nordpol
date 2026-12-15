# Nachtschicht am Nordpol – Spielkonzept

> Stand: 15.12.2026, Ergebnis des Brainstormings.
> Ziel: spielbar zur Weihnachtsfeier am Freitag. Bauzeit: zwei Abende.

## Die Idee

Die Kollegen spielen auf ihren Handys als Wichtel drei kurze Weihnachts-Minispiele gegeneinander
und sammeln dabei Geschenke für die Rangliste. Einen Beamer gibt es nicht, also muss alles auf dem
Handy-Bildschirm funktionieren.

## Begriffe

| Begriff     | Bedeutung                                                                                      |
|-------------|------------------------------------------------------------------------------------------------|
| Wichtel     | Ein Spieler mit seiner Spielfigur                                                              |
| Spielleiter | Der Wichtel, der ein Spiel eröffnet                                                            |
| Geschenke   | Die Punkte                                                                                     |
| Runde       | Bei Zeichnen und Raten: jeder hat einmal gezeichnet. Bei den anderen Spielen: ein Durchgang    |
| Zug         | Nur bei Zeichnen und Raten: eine einzelne Zeichnung eines Wichtels                             |

## Rahmen: Anmeldung, Lobby, Rangliste

### Anmeldung und Wichtelfigur

Jeder meldet sich an und spielt mit einer eigenen Wichtelfigur (Details siehe offene Fragen).

### Lobby

1. Ein Wichtel eröffnet ein Spiel und ist damit der Spielleiter.
2. Der Spielleiter sieht laufend, welche Wichtel schon beigetreten sind.
3. Der Spielleiter legt die Anzahl der Runden fest: **1 bis 5**.
4. Der Spielleiter drückt auf **Start**. Auf allen Handys läuft ein **Countdown von 5 Sekunden**, dann geht es los.

### Rangliste

Zeigt, wie viele Geschenke jeder Wichtel gesammelt hat.

## Minispiel 1: Zeichnen und Raten

Ein gemeinsames Spiel: Einer malt, alle anderen raten.

**Ablauf eines Zugs**

1. Ein Wichtel ist Zeichner und bekommt einen Begriff, z. B. „Schneemann“.
2. Er hat **20 Sekunden** zum Malen.
3. Die anderen sehen das Bild live auf ihrem Handy entstehen.
4. Die Rater sehen **vier Antwortmöglichkeiten**: den richtigen Begriff und drei ähnliche
   (z. B. Schneemann, Rentier, Tannenbaum, Engel).
5. Jeder Rater hat **genau einen Tipp** pro Zug.
   - Richtig: Geschenke, und je schneller, desto mehr.
   - Falsch: für diesen Zug raus.
6. Der Zeichner bekommt Geschenke, je mehr Wichtel richtig raten. So lohnt es sich, gut zu malen.

**Eine Runde** ist vorbei, wenn jeder Wichtel einmal gezeichnet hat.

**Begriffe:** Wegen der 20 Sekunden nur Dinge, die sich schnell zeichnen lassen, z. B. Stern, Mütze,
Kerze, Schneemann, Tannenbaum.

## Minispiel 2: Grinch-Schneeballjagd

Eine Schießbude im Schnee, angelehnt an Moorhuhn: Grinche tauchen auf, und man trifft sie per
Tippen mit Schneebällen.

- Jeder spielt für sich auf seinem eigenen Handy.
- Alle bekommen **die gleiche Sequenz**, das macht es fair.
- Ein Durchgang dauert **30 bis 40 Sekunden**.
- Am Ende schickt jedes Handy sein Ergebnis an den Server, und **der Server berechnet die Wertung**
  (wer am meisten und am schnellsten getroffen hat).
- Während des Spiels muss nichts zwischen den Handys abgeglichen werden.

**Vorschläge, noch nicht entschieden**

- Geschenke für Treffer, Abzug für Fehlwürfe.
- Ab und zu ein goldener Grinch, der extra viele Geschenke bringt.

## Minispiel 3: Rentierrennen

Alle Wichtel laufen gemeinsam in einem Rennen.

- Nach dem Countdown starten alle gleichzeitig.
- Das Rentier läuft von selbst auf einer Strecke mit **drei Spuren**.
- Es tauchen Hindernisse auf. Man wechselt die Spur durch **Wischen nach links oder rechts**.
- Es ist eine **feste Strecke bis zum Ziel**.
- **Gleiche Strecke für alle im selben Rennen, aber jedes Rennen ist anders:** Der Server würfelt
  pro Rennen einen Startwert aus, und daraus wird die Strecke erzeugt.

**Vorschläge, noch nicht entschieden**

- Unterwegs lassen sich Geschenke einsammeln.
- Wer ein Hindernis trifft, wird kurz ausgebremst.
- Oben zeigt eine Leiste, wo die anderen Rentiere gerade sind. Dafür schickt jedes Handy ein paar
  Mal pro Sekunde seinen Fortschritt an den Server.

## Reserve: Geschenketurm

Falls eines der drei Spiele nicht rechtzeitig fertig wird. Jeder spielt für sich, und alle bekommen die gleiche Sequenz.

1. Oben pendelt ein Paket hin und her, mit einem Tipp lässt man es fallen.
2. Was über den Rand ragt, wird abgeschnitten. Wer ungenau ist, bekommt also immer schmalere Pakete.
3. Mit jeder Etage pendelt es schneller.
4. Schluss ist, wenn ein Paket komplett danebenfällt oder nach 30 bis 40 Sekunden.
5. Die Turmhöhe zählt, und für perfekt gestapelte Pakete gibt es Bonusgeschenke.

## Verworfen

- **Schütteln** als Steuerung beim Rentierrennen. Ersetzt durch Wischen über drei Spuren.
- **Schneeballschlacht in Echtzeit** gegeneinander. Ersetzt durch die Grinch-Schneeballjagd.
- **Stille Post mit Bildern.** Es soll kein zweites Zeichenspiel geben.

## Technische Eckpunkte

- Der **Server** verwaltet Lobby, Startwerte, Wertung und Rangliste.
- **Gleiche Abläufe für alle** über einen Startwert vom Server: Schneeballjagd und Rentierrennen
  erzeugen ihren Ablauf daraus mit einem festen Zufallsgenerator, sodass jedes Handy dasselbe sieht.
- **Wie viel live übertragen werden muss**, unterscheidet sich je Spiel:

  | Spiel              | Was live übertragen wird                     |
  |--------------------|----------------------------------------------|
  | Zeichnen und Raten | Die Striche des Zeichners, an alle Rater     |
  | Rentierrennen      | Der Fortschritt, ein paar Mal pro Sekunde    |
  | Schneeballjagd     | Nichts, nur das Ergebnis am Ende             |

## Zeitplan

- **Abend 1, die Basis:** Anmeldung, Wichtelfigur, Lobby (Spielleiter, Rundenzahl, Countdown), Rangliste.
- **Abend 2, die Minispiele.** Vorschlag: nach Aufwand sortiert bauen, also zuerst die
  Schneeballjagd, dann das Rentierrennen, zuletzt Zeichnen und Raten.
  Drei Spiele an einem Abend sind knapp. Wenn eins hakt, springt der Geschenketurm ein.

## Offene Fragen

- Wie viele Wichtel dürfen höchstens in ein Spiel?
- Ab wie vielen Wichteln darf der Spielleiter starten?
- Wählt der Spielleiter in der Lobby eines der Minispiele aus, oder laufen alle drei nacheinander?
- Wie viele Geschenke gibt es genau wofür?
- Wie läuft die Anmeldung ab, und sucht man sich die Wichtelfigur selbst aus?
- Gilt die Rangliste pro Spiel oder über den ganzen Abend?
- Welche Technik? Eine Web-App im Browser hätte den Vorteil, dass niemand etwas installieren muss.
