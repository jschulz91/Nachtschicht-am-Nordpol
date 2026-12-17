// Supabase-Backend: dieselbe Schnittstelle wie lokal.js, aber über das Internet, damit die Handys
// miteinander spielen. Tabellen und Regeln stehen in supabase/schema.sql.
//
// - Jedes Handy meldet sich anonym an. Die Kennung der Anmeldung ist zugleich die Spieler-ID.
// - Änderungen am eigenen Spiel kommen per Realtime (Postgres Changes) an. Nur wer in einem Spiel
//   ist, hält eine Realtime-Verbindung. Alle anderen Bildschirme laden in festem Takt nach, damit
//   auch bei ein paar hundert Handys nicht jede Änderung an alle geht.
// - Live-Daten im Spiel (Rennfortschritt, Zeichenstriche) gehen per Broadcast, ohne Datenbank.
// - Falls Realtime hakt, wird zur Sicherheit regelmäßig neu geladen.

import { CONFIG } from '../config.js';
import { uhrStellen } from '../uhr.js';

const slot = new URLSearchParams(location.search).get('slot');
const SEITE = 1000; // so viele Zeilen liefert Supabase höchstens auf einmal
const TAKT_SPIEL_MS = 6000;
const TAKT_SPIEL_GETRENNT_MS = 3000;
const SPALTEN_SPIELER = 'id, name, fakten, seed';
const SPALTEN_TEILNAHME = 'spieler_id, am, verlassen_am, weg_seit';
const MIT_TEILNAHMEN = `teilnahmen(${SPALTEN_TEILNAHME}), ergebnisse(spieler_id, runde)`;
const LAUFEND = ['lobby', 'runde', 'rundenende'];

let client = null;
let meineId = null;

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
    gegangen: Object.fromEntries(teilnahmen.filter((t) => t.verlassen_am != null).map((t) => [t.spieler_id, zahl(t.verlassen_am)])),
    weg: Object.fromEntries(teilnahmen.filter((t) => t.weg_seit != null).map((t) => [t.spieler_id, zahl(t.weg_seit)])),
    // Wer in der laufenden Runde schon ein Ergebnis hat (siehe rausAb in regeln.js).
    fertig: (z.ergebnisse || []).filter((e) => e.runde === z.runde).map((e) => e.spieler_id),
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

// Holt die Uhr nach, wenn das Handy länger geschlafen hat.
function uhrNachSchlafStellen() {
  let verstecktSeit = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { verstecktSeit = Date.now(); return; }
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
      // Nach dem Spiel bald trennen: Der Gratis-Tarif erlaubt 200 Verbindungen gleichzeitig.
      realtime: { disconnectOnEmptyChannelsAfterMs: 5000 },
      // Die Abmeldung beim Minimieren soll auch dann ankommen, wenn der Browser die Seite gleich
      // danach anhält. Dafür ist keepalive da.
      global: {
        fetch: (adresse, optionen = {}) => fetch(adresse,
          String(adresse).includes('/rpc/spiel_weg') ? { ...optionen, keepalive: true } : optionen),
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
    uhrNachSchlafStellen();
    return meineId;
  },

  meineId() {
    return meineId;
  },

  async spielerSpeichern({ name, fakten, seed }) {
    await schreiben(() => client.from('spieler').upsert({ id: meineId, name, fakten, seed }));
  },

  // Offene Lobbys ab einem Zeitpunkt und die eigenen laufenden Spiele, dazu die Spielleiter.
  async offeneSpiele(seit) {
    const mitLeiter = `*, ${MIT_TEILNAHMEN}, leiter:spieler!host_id(${SPALTEN_SPIELER})`;
    const [offen, meine] = await Promise.all([
      alleZeilen(() => client.from('spiele').select(mitLeiter).eq('status', 'lobby').gte('erstellt_am', Math.round(seit)).order('erstellt_am').order('id')),
      alleZeilen(() => client.from('teilnahmen').select(`spiele!inner(${mitLeiter})`).eq('spieler_id', meineId).in('spiele.status', LAUFEND).order('spiel_id')),
    ]);
    const nachId = new Map([...offen, ...meine.map((z) => z.spiele)].map((z) => [z.id, z]));
    const zeilen = [...nachId.values()];
    return {
      spiele: zeilen.map(spielAus),
      spieler: zeilen.filter((z) => z.leiter).map((z) => spielerAus(z.leiter)),
    };
  },

  // Alles zu einem Spiel in einer Anfrage.
  async spielStand(spielId) {
    const { data, error } = await client.from('spiele')
      .select(`*, teilnahmen(${SPALTEN_TEILNAHME}, spieler(${SPALTEN_SPIELER})), ergebnisse(*)`)
      .eq('id', spielId).maybeSingle();
    if (error) throw alsFehler(error);
    if (!data) return { spiel: null, spieler: [], ergebnisse: [] };
    return {
      spiel: spielAus(data),
      spieler: data.teilnahmen.map((t) => spielerAus(t.spieler)),
      ergebnisse: data.ergebnisse.map(ergebnisAus),
    };
  },

  // Die eigenen beendeten Spiele mit allen Ergebnissen, für die Statistik.
  async meineSpiele() {
    const zeilen = await alleZeilen(() => client.from('teilnahmen')
      .select(`spiele!inner(*, teilnahmen(${SPALTEN_TEILNAHME}), ergebnisse(*))`)
      .eq('spieler_id', meineId).eq('spiele.status', 'beendet').order('spiel_id'));
    return {
      spiele: zeilen.map((z) => spielAus(z.spiele)),
      ergebnisse: zeilen.flatMap((z) => z.spiele.ergebnisse.map(ergebnisAus)),
    };
  },

  // Die ersten 50 und man selbst, fertig sortiert.
  async rangliste() {
    const { data, error } = await client.rpc('rangliste');
    if (error) throw alsFehler(error);
    return data.map((z) => ({ spieler: spielerAus(z), geschenke: Number(z.geschenke), platz: Number(z.platz) }));
  },

  async spielEroeffnen({ minispiel, runden }) {
    const neu = await schreiben(() => client.rpc('spiel_eroeffnen', { p_minispiel: minispiel, p_runden: runden }));
    return this.spiel(neu.id);
  },

  async spielBeitreten(spielId) {
    await schreiben(() => client.rpc('spiel_beitreten', { p_spiel: spielId }));
    return this.spiel(spielId);
  },

  // In der Lobby austragen, im laufenden Spiel als gegangen markieren (siehe schema.sql).
  async spielVerlassen(spielId) {
    await schreiben(() => client.rpc('spiel_verlassen', { p_spiel: spielId }));
  },

  // Das Handy meldet, dass es minimiert wurde (weg = true) oder wieder da ist (false).
  // Antwort: 'weg', 'da' oder 'raus', wenn es während der Runde zu lange weg war (siehe schema.sql).
  // Die Abmeldung geht nur einmal raus: Ein minimiertes Handy kann nicht auf Wiederholungen warten.
  async spielWeg(spielId, weg) {
    const anfrage = () => client.rpc('spiel_weg', { p_spiel: spielId, p_weg: weg });
    if (!weg) return schreiben(anfrage);
    const { data, error } = await anfrage();
    if (error) throw alsFehler(error);
    return data;
  },

  // Nur der Spielleiter: beendet das Spiel für alle, es zählt dann nicht.
  async spielAbbrechen(spielId) {
    await schreiben(() => client.rpc('spiel_abbrechen', { p_spiel: spielId }));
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
    const { data, error } = await client.from('spiele').select(`*, ${MIT_TEILNAHMEN}`).eq('id', spielId).maybeSingle();
    if (error) throw alsFehler(error);
    return data ? spielAus(data) : null;
  },

  // Springt ein, wenn der Spielleiter ausfällt. Ob das Spiel hängt, prüft die Datenbank.
  async spielWeiterschalten(spielId) {
    const { data, error } = await client.rpc('spiel_weiterschalten', { p_spiel: spielId });
    if (error) throw alsFehler(error);
    return data;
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

  // Ruft cb in festem Takt auf, solange die Seite sichtbar ist. Mit spielId zusätzlich sofort,
  // wenn sich an diesem Spiel etwas ändert. Gibt eine Abmeldefunktion zurück.
  beobachten(cb, { takt = TAKT_SPIEL_MS, spielId = null } = {}) {
    let kanal = null;
    let verbunden = false;
    let zuletzt = Date.now();
    let meldeTimer = null;
    // Etwas Streuung, damit nicht alle Handys im selben Moment laden.
    const streuung = 0.85 + Math.random() * 0.3;

    function melde() {
      zuletzt = Date.now();
      cb();
    }
    // Fasst Änderungen zusammen, die kurz hintereinander kommen.
    function meldeGleich() {
      if (meldeTimer) return;
      meldeTimer = setTimeout(() => { meldeTimer = null; melde(); }, 120);
    }

    if (spielId) {
      kanal = client.channel(`nan-spiel-${spielId}`);
      for (const [table, spalte] of [['spiele', 'id'], ['teilnahmen', 'spiel_id'], ['ergebnisse', 'spiel_id']]) {
        kanal.on('postgres_changes', { event: '*', schema: 'public', table, filter: `${spalte}=eq.${spielId}` }, meldeGleich);
      }
      kanal.subscribe((status) => {
        const vorher = verbunden;
        verbunden = status === 'SUBSCRIBED';
        // Nach einer Unterbrechung könnte etwas verpasst worden sein.
        if (verbunden && !vorher) meldeGleich();
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('Realtime:', status);
      });
    }

    const uhr = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const abstand = spielId && !verbunden ? TAKT_SPIEL_GETRENNT_MS : takt;
      if (Date.now() - zuletzt >= abstand * streuung) melde();
    }, 500);
    const beiRueckkehr = () => { if (document.visibilityState === 'visible') melde(); };
    document.addEventListener('visibilitychange', beiRueckkehr);

    return () => {
      clearInterval(uhr);
      clearTimeout(meldeTimer);
      document.removeEventListener('visibilitychange', beiRueckkehr);
      if (kanal) client.removeChannel(kanal);
    };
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
