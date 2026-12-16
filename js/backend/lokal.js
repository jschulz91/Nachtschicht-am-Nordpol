// Lokales Ersatz-Backend zum Testen ohne Internet (?backend=lokal).
// Speichert alles im localStorage des Browsers und meldet Änderungen per BroadcastChannel an
// die anderen Tabs. So spielen mehrere Tabs auf einem Rechner gegeneinander.
//
// Jeder Datensatz liegt unter einem eigenen Schlüssel, so wie Zeilen in den späteren
// Supabase-Tabellen spieler, spiele, teilnahmen und ergebnisse. Dadurch überschreiben sich
// Tabs nicht gegenseitig, wenn sie gleichzeitig schreiben.

import { MAX_SPIELER, naechsterSchritt, ueberfaellig } from '../regeln.js';
import { minispiel as minispielNach } from '../games/index.js';
import { rangliste, ranglistenAuszug } from '../wertung.js';
import { jetzt } from '../uhr.js';

const PRAEFIX = 'nan1:';
const aenderungen = new BroadcastChannel('nan-db');
const beobachter = new Set();
let meineId = null; // aus der Anmeldung, zählt nur für diesen Tab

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

function alleSpiele() {
  const teilnahmen = alle('teilnahme');
  return alle('spiel').map((s) => mitSpielern(s, teilnahmen));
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
    meineId = id;
    schreibe(`spieler:${id}`, { id, name, fakten, seed });
    geaendert();
  },

  async offeneSpiele(seit) {
    const spiele = alleSpiele().filter((s) => (s.status === 'lobby' && s.erstelltAm >= seit)
      || (s.spieler.includes(meineId) && ['lobby', 'runde', 'rundenende'].includes(s.status)));
    const leiter = new Set(spiele.map((s) => s.hostId));
    return { spiele, spieler: alle('spieler').filter((s) => leiter.has(s.id)) };
  },

  async spielStand(spielId) {
    const spiel = await this.spiel(spielId);
    if (!spiel) return { spiel: null, spieler: [], ergebnisse: [] };
    return {
      spiel,
      spieler: alle('spieler').filter((s) => spiel.spieler.includes(s.id)),
      ergebnisse: alle('ergebnis').filter((e) => e.spielId === spielId),
    };
  },

  async meineSpiele() {
    const spiele = alleSpiele().filter((s) => s.status === 'beendet' && s.spieler.includes(meineId));
    const ids = new Set(spiele.map((s) => s.id));
    return { spiele, ergebnisse: alle('ergebnis').filter((e) => ids.has(e.spielId)) };
  },

  async rangliste() {
    return ranglistenAuszug(rangliste(alle('spieler'), alleSpiele(), alle('ergebnis')), meineId);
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

  async spielWeiterschalten(spielId) {
    const { spiel, ergebnisse } = await this.spielStand(spielId);
    if (!spiel || !spiel.spieler.includes(meineId)) return false;
    if (!ueberfaellig(spiel, minispielNach(spiel.minispiel).dauer, ergebnisse, jetzt())) return false;
    await this.spielAendern(spielId, { ...naechsterSchritt(spiel, jetzt()), hostId: meineId });
    return true;
  },

  async ergebnisEintragen({ spielId, spielerId, runde, punkte, details }) {
    const schluessel = `ergebnis:${spielId}:${spielerId}:${runde}`;
    if (lies(schluessel)) return;
    schreibe(schluessel, { spielId, spielerId, runde, punkte, details, am: jetzt() });
    geaendert();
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
