// Supabase-Backend: dieselbe Schnittstelle wie lokal.js, aber über das Internet, damit die Handys
// miteinander spielen. Tabellen und Regeln stehen in supabase/schema.sql.
//
// - Jedes Handy meldet sich anonym an. Die Kennung der Anmeldung ist zugleich die Spieler-ID.
// - Änderungen an den Tabellen kommen per Realtime (Postgres Changes) an.
// - Live-Daten im Spiel (Rennfortschritt, Zeichenstriche) gehen per Broadcast, ohne Datenbank.
// - Falls Realtime hakt, wird zur Sicherheit regelmäßig neu geladen.

import { CONFIG } from '../config.js';
import { uhrStellen } from '../uhr.js';

const slot = new URLSearchParams(location.search).get('slot');
const SEITE = 1000; // so viele Zeilen liefert Supabase höchstens auf einmal
const TABELLEN = ['spieler', 'spiele', 'teilnahmen', 'ergebnisse'];
const NACHLADEN_VERBUNDEN_MS = 20000;
const NACHLADEN_GETRENNT_MS = 4000;

let client = null;
let meineId = null;
let realtimeVerbunden = false;
let zuletztGeladen = 0;
const beobachter = new Set();

// --- Hilfen -------------------------------------------------------------------------------------

function bibliothekLaden() {
  if (window.supabase) return Promise.resolve(window.supabase);
  return new Promise((fertig, fehlschlag) => {
    const skript = document.createElement('script');
    skript.src = new URL('../vendor/supabase.js', import.meta.url).href;
    skript.onload = () => fertig(window.supabase);
    skript.onerror = () => fehlschlag(new Error('Die Supabase-Bibliothek ließ sich nicht laden.'));
    document.head.append(skript);
  });
}

// Meldungen aus unseren Datenbank-Funktionen sind schon auf Deutsch, alles andere wird übersetzt.
function alsFehler(error) {
  let text = 'Keine Verbindung zum Nordpol. Bitte versuche es gleich noch einmal.';
  if (error && error.code === 'P0001' && error.message) text = error.message;
  else if (error && error.status === 429) text = 'Gerade melden sich sehr viele an. Bitte versuche es in einer Minute noch einmal.';
  else if (error && error.code === 'anonymous_provider_disabled') text = 'In Supabase ist die anonyme Anmeldung noch nicht eingeschaltet (siehe docs/supabase.md).';
  if (!(error && error.code === 'P0001')) console.error('Supabase:', error);
  const fehler = new Error(text);
  fehler.code = error && error.code;
  return fehler;
}

function istNetzfehler(error) {
  return !error.code || /fetch|network|timeout/i.test(error.message || '');
}

const warte = (ms) => new Promise((r) => setTimeout(r, ms));

// Schreibt mit ein paar Wiederholungen, falls das Netz kurz weg ist.
async function schreiben(anfrage) {
  let letzter = null;
  for (const pause of [0, 500, 1000, 2000, 4000]) {
    if (pause) await warte(pause);
    const { data, error } = await anfrage();
    if (!error) return data;
    letzter = error;
    if (!istNetzfehler(error)) break;
  }
  throw alsFehler(letzter);
}

// Holt alle Zeilen, auch wenn es mehr als eine Seite sind.
async function alleZeilen(abfrage) {
  const zeilen = [];
  for (let von = 0; ; von += SEITE) {
    const { data, error } = await abfrage().range(von, von + SEITE - 1);
    if (error) throw alsFehler(error);
    zeilen.push(...data);
    if (data.length < SEITE) return zeilen;
  }
}

const zahl = (x) => (x == null ? null : Number(x));

const spielerAus = (z) => ({ id: z.id, name: z.name, fakten: z.fakten || [], seed: Number(z.seed) });

// Der Spielleiter zuerst, dann nach Beitritt, wie im lokalen Backend.
function spielAus(z) {
  const teilnahmen = [...(z.teilnahmen || [])].sort((a, b) => {
    if (a.spieler_id === z.host_id) return -1;
    if (b.spieler_id === z.host_id) return 1;
    return a.am - b.am;
  });
  return {
    id: z.id,
    hostId: z.host_id,
    minispiel: z.minispiel,
    runden: z.runden,
    status: z.status,
    runde: z.runde,
    startwert: zahl(z.startwert),
    startAt: zahl(z.start_at),
    rundenendeAt: zahl(z.rundenende_at),
    erstelltAm: zahl(z.erstellt_am),
    beendetAm: zahl(z.beendet_am),
    spieler: teilnahmen.map((t) => t.spieler_id),
  };
}

const ergebnisAus = (z) => ({
  spielId: z.spiel_id,
  spielerId: z.spieler_id,
  runde: z.runde,
  punkte: z.punkte,
  details: z.details || {},
  am: zahl(z.am),
});

const SPALTEN_SPIEL = {
  status: 'status',
  runde: 'runde',
  startwert: 'startwert',
  startAt: 'start_at',
  rundenendeAt: 'rundenende_at',
  beendetAm: 'beendet_am',
};

// --- Uhr und Benachrichtigungen ------------------------------------------------------------------

// Stellt die gemeinsame Uhr nach der Serverzeit. Von drei Messungen zählt die schnellste.
async function uhrAbgleichen() {
  let beste = null;
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now();
    const { data, error } = await client.rpc('serverzeit');
    const t1 = Date.now();
    if (error || typeof data !== 'number') continue;
    if (!beste || t1 - t0 < beste.dauer) beste = { dauer: t1 - t0, versatz: data - (t0 + t1) / 2 };
  }
  if (beste) uhrStellen(Math.round(beste.versatz));
}

let meldeTimer = null;
function melde() {
  clearTimeout(meldeTimer);
  meldeTimer = setTimeout(() => {
    zuletztGeladen = Date.now();
    for (const cb of beobachter) cb();
  }, 120);
}

function aenderungenAbonnieren() {
  const kanal = client.channel('nan-db');
  for (const table of TABELLEN) {
    kanal.on('postgres_changes', { event: '*', schema: 'public', table }, melde);
  }
  kanal.subscribe((status) => {
    const vorher = realtimeVerbunden;
    realtimeVerbunden = status === 'SUBSCRIBED';
    // Nach einer Unterbrechung könnte etwas verpasst worden sein.
    if (realtimeVerbunden && !vorher) melde();
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('Realtime:', status);
  });

  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    const abstand = realtimeVerbunden ? NACHLADEN_VERBUNDEN_MS : NACHLADEN_GETRENNT_MS;
    if (Date.now() - zuletztGeladen >= abstand) melde();
  }, 1000);

  let verstecktSeit = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { verstecktSeit = Date.now(); return; }
    melde();
    if (verstecktSeit && Date.now() - verstecktSeit > 60000) uhrAbgleichen();
  });
}

// --- Die Schnittstelle --------------------------------------------------------------------------

export const supabaseBackend = {
  // Verbindet, meldet anonym an und stellt die Uhr. Gibt die eigene Spieler-ID zurück.
  async start() {
    const lib = await bibliothekLaden();
    client = lib.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {
      auth: {
        storageKey: `nan-auth${slot ? `-${slot}` : ''}`,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    const { data } = await client.auth.getSession();
    let session = data && data.session;
    if (!session) {
      const anmeldung = await client.auth.signInAnonymously();
      if (anmeldung.error) throw alsFehler(anmeldung.error);
      session = anmeldung.data.session;
    }
    meineId = session.user.id;
    await uhrAbgleichen();
    aenderungenAbonnieren();
    return meineId;
  },

  meineId() {
    return meineId;
  },

  async spielerSpeichern({ name, fakten, seed }) {
    await schreiben(() => client.from('spieler').upsert({ id: meineId, name, fakten, seed }));
  },

  async alleSpieler() {
    const zeilen = await alleZeilen(() => client.from('spieler').select('id, name, fakten, seed').order('id'));
    return zeilen.map(spielerAus);
  },

  async spielEroeffnen({ minispiel, runden }) {
    const neu = await schreiben(() => client.rpc('spiel_eroeffnen', { p_minispiel: minispiel, p_runden: runden }));
    return this.spiel(neu.id);
  },

  async spielBeitreten(spielId) {
    await schreiben(() => client.rpc('spiel_beitreten', { p_spiel: spielId }));
    return this.spiel(spielId);
  },

  async spielVerlassen(spielId) {
    await schreiben(() => client.rpc('spiel_verlassen', { p_spiel: spielId }));
  },

  // Nur der Spielleiter ändert den Spielstand, das prüft auch die Datenbank.
  async spielAendern(spielId, aenderung) {
    const zeile = {};
    for (const [feld, spalte] of Object.entries(SPALTEN_SPIEL)) {
      if (feld in aenderung) zeile[spalte] = aenderung[feld];
    }
    await schreiben(() => client.from('spiele').update(zeile).eq('id', spielId));
    return this.spiel(spielId);
  },

  async spiel(spielId) {
    const { data, error } = await client.from('spiele').select('*, teilnahmen(spieler_id, am)').eq('id', spielId).maybeSingle();
    if (error) throw alsFehler(error);
    return data ? spielAus(data) : null;
  },

  async alleSpiele() {
    const zeilen = await alleZeilen(() => client.from('spiele').select('*, teilnahmen(spieler_id, am)').order('erstellt_am').order('id'));
    return zeilen.map(spielAus);
  },

  // Doppelt eingetragen ist kein Fehler: Dann ist das Ergebnis schon da, etwa weil die Antwort
  // beim ersten Versuch unterwegs verloren ging.
  async ergebnisEintragen({ spielId, runde, punkte, details }) {
    try {
      await schreiben(() => client.from('ergebnisse').insert({ spiel_id: spielId, spieler_id: meineId, runde, punkte, details }));
    } catch (e) {
      if (e.code !== '23505') throw e;
    }
  },

  async ergebnisse(spielId) {
    const zeilen = await alleZeilen(() => {
      let abfrage = client.from('ergebnisse').select('*');
      if (spielId) abfrage = abfrage.eq('spiel_id', spielId);
      return abfrage.order('spiel_id').order('spieler_id').order('runde');
    });
    return zeilen.map(ergebnisAus);
  },

  // Ruft cb bei jeder Änderung auf. Gibt eine Abmeldefunktion zurück.
  beobachten(cb) {
    beobachter.add(cb);
    return () => beobachter.delete(cb);
  },

  // Kanal für Live-Daten während eines Spiels. Wird nicht gespeichert.
  liveKanal(spielId) {
    const kanal = client.channel(`nan-live-${spielId}`, { config: { broadcast: { self: false } } });
    const empfaenger = new Set();
    kanal.on('broadcast', { event: 'live' }, ({ payload }) => {
      for (const cb of empfaenger) cb(payload);
    });
    kanal.subscribe();
    return {
      senden(typ, daten) {
        kanal.send({ type: 'broadcast', event: 'live', payload: { typ, daten } }).catch(() => {});
      },
      empfangen(cb) {
        empfaenger.add(cb);
        return () => empfaenger.delete(cb);
      },
      schliessen() {
        empfaenger.clear();
        client.removeChannel(kanal);
      },
    };
  },
};
