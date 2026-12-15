// Gemeinsame Uhr für alle Handys: Date.now() plus der Abstand zur Serveruhr.
// So laufen Countdown und Rundenende überall gleich, auch wenn eine Handyuhr ein paar Sekunden
// falsch geht. Ohne Server (lokales Backend) ist der Abstand 0.

let versatz = 0;

export function jetzt() {
  return Date.now() + versatz;
}

export function uhrStellen(ms) {
  versatz = ms;
}
