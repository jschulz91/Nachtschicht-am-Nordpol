// Lokales Ersatz-Backend, bis Supabase da ist.
// Speichert alles im localStorage des Browsers und meldet Änderungen per BroadcastChannel an
// die anderen Tabs. So spielen mehrere Tabs auf einem Rechner gegeneinander.
//
// Jeder Datensatz liegt unter einem eigenen Schlüssel, so wie Zeilen in den späteren
// Supabase-Tabellen spieler, spiele, teilnahmen und ergebnisse. Dadurch überschreiben sich
// Tabs nicht gegenseitig, wenn sie gleichzeitig schreiben.

import { MAX_SPIELER } from '../regeln.js';
import { jetzt } from '../uhr.js';

const PRAEFIX = 'nan1:';
const aenderungen = new BroadcastChannel('nan-db');
const beobachter = new Set();

function melde() {
  for (const cb of beobachter) cb();
}
aenderungen.onmessage = melde;

function geaendert() {
  aenderungen.postMessage('geaendert');
  melde();
}

function schreibe(schluessel, wert) {
  localStorage.setItem(PRAEFIX + schluessel, JSON.stringify(wert));
}

function lies(schluessel) {
  try {
    return JSON.parse(localStorage.getItem(PRAEFIX + schluessel));
  } catch {
    return null;
  }
}

function alle(art) {
  const praefix = `${PRAEFIX}${art}:`;
  const liste = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(praefix)) continue;
    try { liste.push(JSON.parse(localStorage.getItem(k))); } catch { /* kaputten Eintrag überspringen */ }
  }
  return liste;
}

// Ein Spiel samt der Liste seiner Wichtel, der Spielleiter zuerst, dann nach Beitritt.
function mitSpielern(spiel, teilnahmen) {
  const ids = teilnahmen
    .filter((t) => t.spielId === spiel.id)
    .sort((a, b) => (a.spielerId === spiel.hostId ? -1 : b.spielerId === spiel.hostId ? 1 : a.am - b.am))
    .map((t) => t.spielerId);
  return { ...spiel, spieler: ids };
}

export const lokalesBackend = {
  // Nichts zu verbinden. Die Spieler-ID entsteht bei der Anmeldung im Browser.
  async start() {
    return null;
  },

  meineId() {
    return null;
  },

  async spielerSpeichern({ id, name, fakten, seed }) {
    schreibe(`spieler:${id}`, { id, name, fakten, seed });
    geaendert();
  },

  async alleSpieler() {
    return alle('spieler');
  },

  async spielEroeffnen({ hostId, minispiel, runden }) {
    const spiel = {
      id: crypto.randomUUID(),
      hostId,
      minispiel,
      runden,
      status: 'lobby',
      runde: 0,
      startwert: null,
      startAt: null,
      rundenendeAt: null,
      erstelltAm: jetzt(),
      beendetAm: null,
    };
    schreibe(`spiel:${spiel.id}`, spiel);
    schreibe(`teilnahme:${spiel.id}:${hostId}`, { spielId: spiel.id, spielerId: hostId, am: jetzt() });
    geaendert();
    return this.spiel(spiel.id);
  },

  async spielBeitreten(spielId, spielerId) {
    const spiel = await this.spiel(spielId);
    if (!spiel) throw new Error('Das Spiel gibt es nicht mehr.');
    if (spiel.spieler.includes(spielerId)) return spiel;
    if (spiel.status !== 'lobby') throw new Error('Das Spiel hat schon angefangen.');
    if (spiel.spieler.length >= MAX_SPIELER) throw new Error('Das Spiel ist voll.');
    schreibe(`teilnahme:${spielId}:${spielerId}`, { spielId, spielerId, am: jetzt() });
    geaendert();
    return this.spiel(spielId);
  },

  async spielVerlassen(spielId, spielerId) {
    const spiel = lies(`spiel:${spielId}`);
    if (!spiel) return;
    if (spiel.hostId === spielerId && spiel.status === 'lobby') {
      schreibe(`spiel:${spielId}`, { ...spiel, status: 'abgebrochen' });
    } else {
      localStorage.removeItem(`${PRAEFIX}teilnahme:${spielId}:${spielerId}`);
    }
    geaendert();
  },

  // Nur der Spielleiter ändert den Spielstand.
  async spielAendern(spielId, aenderung) {
    const spiel = lies(`spiel:${spielId}`);
    if (!spiel) throw new Error('Das Spiel gibt es nicht mehr.');
    schreibe(`spiel:${spielId}`, { ...spiel, ...aenderung });
    geaendert();
    return this.spiel(spielId);
  },

  async spiel(spielId) {
    const spiel = lies(`spiel:${spielId}`);
    return spiel ? mitSpielern(spiel, alle('teilnahme')) : null;
  },

  async alleSpiele() {
    const teilnahmen = alle('teilnahme');
    return alle('spiel').map((s) => mitSpielern(s, teilnahmen));
  },

  async ergebnisEintragen({ spielId, spielerId, runde, punkte, details }) {
    const schluessel = `ergebnis:${spielId}:${spielerId}:${runde}`;
    if (lies(schluessel)) return;
    schreibe(schluessel, { spielId, spielerId, runde, punkte, details, am: jetzt() });
    geaendert();
  },

  async ergebnisse(spielId) {
    const liste = alle('ergebnis');
    return spielId ? liste.filter((e) => e.spielId === spielId) : liste;
  },

  // Ruft cb bei jeder Änderung auf, egal in welchem Tab. Gibt eine Abmeldefunktion zurück.
  beobachten(cb) {
    beobachter.add(cb);
    return () => beobachter.delete(cb);
  },

  // Kanal für Live-Daten während eines Spiels (Zeichenstriche, Rennfortschritt).
  // Wird nicht gespeichert, so wie Supabase-Broadcast.
  liveKanal(spielId) {
    const kanal = new BroadcastChannel(`nan-live-${spielId}`);
    const empfaenger = new Set();
    kanal.onmessage = (e) => { for (const cb of empfaenger) cb(e.data); };
    return {
      senden(typ, daten) { kanal.postMessage({ typ, daten }); },
      empfangen(cb) { empfaenger.add(cb); return () => empfaenger.delete(cb); },
      schliessen() { empfaenger.clear(); kanal.close(); },
    };
  },
};
