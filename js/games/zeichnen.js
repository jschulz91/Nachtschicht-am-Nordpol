// Zeichnen und Raten: Einer malt, alle anderen raten. In einer Runde malt jeder einmal.
//
// Der Ablauf ist fest getaktet und kommt aus dem Startwert, deshalb weiß jedes Handy ohne
// Absprache, wer wann was malt. Live gehen nur die Striche und die Tipps herum. Seine Punkte
// rechnet jedes Handy am Ende der Runde selbst aus.

import { leinwandEinbauen } from './leinwand.js';
import { h, wichtelBild } from '../ui.js';
import { GRUPPEN } from '../begriffe.js';
import { mulberry32 } from '../rng.js';
import { jetzt } from '../uhr.js';

const ANSAGE_MS = 4000;
const MALEN_MS = 20000;
const AUFLOESUNG_MS = 4000;
const ZUG_MS = ANSAGE_MS + MALEN_MS + AUFLOESUNG_MS; // steht auch in supabase/schema.sql

const PUNKTE_RICHTIG = 50; // für einen richtigen Tipp
const PUNKTE_TEMPO = 50; // dazu höchstens, wenn er sofort kommt
const PUNKTE_MALEN = 100; // für den Zeichner, wenn alle richtig raten, sonst anteilig

const SENDE_MS = 1000; // so oft gehen neue Striche heraus, gebündelt
const VERZUG_MS = 1300; // so viel später spielen die anderen sie ab, dafür flüssig
const BITTE_MS = 1000;

const SEITE = 360; // das Blatt ist quadratisch
const STRICH = 5;
const ABSTAND = 2.5; // Punkte, die näher beieinander liegen, fallen weg
const HOECHSTENS = 6000; // Punkte pro Bild
const FARBEN = [
  { name: 'Nachtblau', wert: '#0E1729' },
  { name: 'Weinrot', wert: '#A33A4A' },
  { name: 'Tannengrün', wert: '#3E7A5C' },
  { name: 'Gold', wert: '#C4922E' },
  { name: 'Frostblau', wert: '#5B8FC7' },
];

// Ein Bild ist eine Liste von Schritten [art, x, y, t]. Die Art 0 bis 4 beginnt einen Strich in
// dieser Farbe, LINIE zieht ihn weiter, LEEREN wischt das Blatt ab. t zählt ab Malbeginn in ms.
const LINIE = 10;
const LEEREN = 11;

const begrenze = (x, von, bis) => Math.max(von, Math.min(bis, Math.round(Number(x)) || 0));

function mische(rnd, liste) {
  const neu = [...liste];
  for (let i = neu.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [neu[i], neu[j]] = [neu[j], neu[i]];
  }
  return neu;
}

function zahlAus(text) {
  let n = 2166136261;
  for (const z of text) n = Math.imul(n ^ z.charCodeAt(0), 16777619);
  return n >>> 0;
}

// Gruppe und Lösung für jeden Zug eines Spiels, über alle Runden. Das hängt an der Spiel-ID, weil
// der Startwert in jeder Runde neu ist. Eine Gruppe kommt erst wieder, wenn alle dran waren, und nie
// zweimal direkt hintereinander. Kein Begriff ist zweimal die Lösung.
export function erzeugeAufgaben(spielId, anzahl) {
  const rnd = mulberry32(zahlAus(spielId));
  const loesungen = GRUPPEN.map((g) => mische(rnd, g.begriffe));
  const folge = [];
  while (folge.length < anzahl) {
    const durchgang = mische(rnd, GRUPPEN.map((_, i) => i));
    if (durchgang[0] === folge.at(-1)) durchgang.push(durchgang.shift());
    folge.push(...durchgang);
  }
  return folge.slice(0, anzahl).map((gruppe, i) => {
    const mal = Math.floor(i / GRUPPEN.length); // zum wievielten Mal die Gruppe dran ist
    return { begriffe: GRUPPEN[gruppe].begriffe, loesung: loesungen[gruppe][mal % loesungen[gruppe].length] };
  });
}

// Wer in dieser Runde wann malt, was und mit welchen Antworten.
export function erzeugePlan({ startwert, spielId, runde, spielerIds }) {
  const rnd = mulberry32(startwert);
  const ab = (runde - 1) * spielerIds.length;
  const aufgaben = erzeugeAufgaben(spielId, ab + spielerIds.length).slice(ab);
  // Sortiert, weil die Reihenfolge der Spieler wechselt, wenn der Spielleiter ausfällt.
  return mische(rnd, [...spielerIds].sort()).map((maler, i) => ({
    maler,
    begriff: aufgaben[i].loesung,
    antworten: mische(rnd, aufgaben[i].begriffe),
  }));
}

export const punkteFuerTipp = (t) => PUNKTE_RICHTIG + Math.round(PUNKTE_TEMPO * (1 - t / MALEN_MS));
export const punkteFuerBild = (richtige, ratende) => (ratende ? Math.round((PUNKTE_MALEN * richtige) / ratende) : 0);

function zeichneBild(c, schritte, bis) {
  c.fillStyle = '#F3EEE3';
  c.fillRect(0, 0, SEITE, SEITE);
  c.lineWidth = STRICH;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  let von = 0;
  for (let i = 0; i < bis; i++) if (schritte[i][0] === LEEREN) von = i + 1;
  let offen = false;
  let vorher = null;
  for (let i = von; i < bis; i++) {
    const [art, x, y] = schritte[i];
    if (art !== LINIE) {
      if (offen) c.stroke();
      c.strokeStyle = FARBEN[art].wert;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y); // ein Tipp ergibt einen Punkt
      offen = true;
    } else if (offen) {
      // Kurven durch die Mitten glätten die Linie.
      c.quadraticCurveTo(vorher[0], vorher[1], (vorher[0] + x) / 2, (vorher[1] + y) / 2);
      const naechster = schritte[i + 1];
      if (i + 1 >= bis || naechster[0] !== LINIE) c.lineTo(x, y);
    }
    vorher = [x, y];
  }
  if (offen) c.stroke();
}

export default {
  id: 'zeichnen',
  name: 'Zeichnen und Raten',
  kurz: 'Einer malt, alle anderen raten.',
  anleitung: 'Reihum malt jeder 20 Sekunden lang einen Begriff. Die anderen tippen auf eine von sechs Antworten und haben nur einen Versuch. Je schneller, desto mehr Punkte. Wer malt, bekommt Punkte, wenn die anderen richtig raten.',
  verfuegbar: true,
  dauer: (anzahlWichtel) => anzahlWichtel * ZUG_MS,

  ergebnisText: (e) => `${e.punkte} Punkte`,
  rundeText: (e) => `+${e.punkte}`,
  summeText: (liste) => `${liste.reduce((n, e) => n + e.punkte, 0)} Punkte`,

  einbauen(el, { startwert, startAt, runde, spielId, live, ich, spieler, gegangen = () => null, fertig }) {
    const plan = erzeugePlan({ startwert, spielId, runde, spielerIds: spieler.map((s) => s.id) });
    const profil = new Map(spieler.map((s) => [s.id, s]));
    const gesamt = plan.length * ZUG_MS;

    // Wer das Spiel verlässt, bleibt im Plan, damit alle Handys dieselbe Reihenfolge haben.
    // Ist der Zeichner vor dem Malen gegangen, fällt sein Zug aus. Wer vor dem Malen gegangen ist,
    // zählt beim Raten nicht mehr mit, so bekommt der Zeichner trotzdem seine vollen Punkte.
    const malBeginn = (zug) => startAt + zug * ZUG_MS + ANSAGE_MS;
    const vorherWeg = (id, zug) => { const g = gegangen(id); return g != null && g < malBeginn(zug); };
    const faelltAus = (zug) => vorherWeg(plan[zug].maler, zug);
    const ratendeZu = (zug) => spieler.filter((s) => s.id !== plan[zug].maler && !vorherWeg(s.id, zug)).length;

    // --- Stand ----------------------------------------------------------------------------------

    const bilder = plan.map(() => []); // die Schritte je Zug
    const tipps = new Map(spieler.map((s) => [s.id, new Map()])); // je Wichtel: Zug -> { a, t }
    const merkschluessel = `nan-zeichnen-${spielId}-${runde}-${ich.id}`;
    let farbe = 0;
    let gesendet = 0;
    let letztesSenden = 0;
    let letzteBitte = 0;
    let letzteAntwort = 0;
    let abgegeben = false;
    let stand = null; // { zug, phase } wie gerade angezeigt
    let gezeichnet = ''; // was auf dem Blatt ist, spart unnötiges Neuzeichnen
    let rahmen = 0;
    let wiederholung = 0;
    let strich = null; // { id, x, y } des Fingers, der gerade malt

    function lageJetzt() {
      const t = jetzt() - startAt;
      const zug = begrenze(Math.floor(t / ZUG_MS), 0, plan.length - 1);
      const imZug = t - zug * ZUG_MS;
      const phase = imZug < ANSAGE_MS ? 'ansage' : imZug < ANSAGE_MS + MALEN_MS ? 'malen' : 'aufloesung';
      return { zug, phase, t: imZug - ANSAGE_MS };
    }
    const maleIch = (zug) => plan[zug].maler === ich.id;
    const istRichtig = (zug, tipp) => plan[zug].antworten[tipp.a] === plan[zug].begriff;
    const tippVon = (id, zug) => tipps.get(id).get(zug);

    function tippsZu(zug) {
      return spieler.filter((s) => s.id !== plan[zug].maler).map((s) => tippVon(s.id, zug)).filter(Boolean);
    }
    const richtigeZu = (zug) => tippsZu(zug).filter((tipp) => istRichtig(zug, tipp)).length;

    function punkteIn(zug) {
      if (faelltAus(zug)) return 0;
      if (maleIch(zug)) return punkteFuerBild(richtigeZu(zug), ratendeZu(zug));
      const tipp = tippVon(ich.id, zug);
      return tipp && istRichtig(zug, tipp) ? punkteFuerTipp(tipp.t) : 0;
    }

    // Tipps überstehen ein Neuladen der Seite, sonst wären Punkte weg und ein zweiter Tipp möglich.
    function merke() {
      try {
        sessionStorage.setItem(merkschluessel, JSON.stringify([...tipps].map(([id, m]) => [id, tippListe(m)])));
      } catch { /* dann eben ohne */ }
    }
    const tippListe = (m) => [...m].map(([zug, { a, t }]) => [zug, a, t]);
    function tippsAufnehmen(id, liste) {
      const m = tipps.get(id);
      if (!m || !Array.isArray(liste)) return;
      for (const eintrag of liste) {
        if (!Array.isArray(eintrag)) continue;
        const [zug, a, t] = eintrag;
        if (!plan[zug] || plan[zug].maler === id || !plan[zug].antworten[a] || m.has(zug)) continue;
        m.set(zug, { a, t: begrenze(t, 0, MALEN_MS) });
      }
    }
    try {
      for (const [id, liste] of JSON.parse(sessionStorage.getItem(merkschluessel)) || []) tippsAufnehmen(id, liste);
    } catch { /* nichts gemerkt */ }

    // --- Oberfläche -----------------------------------------------------------------------------

    const titel = h('h2', { class: 'malen-titel' });
    const neben = h('p', { class: 'leise klein' });
    const sekunden = h('span', { class: 'malen-zeit' });
    const balken = h('div', { class: 'malen-balken' }, h('span'));
    const ansage = h('div', { class: 'malen-ansage' });
    const blatt = h('div', { class: 'malen-blatt' });
    const unten = h('div', { class: 'malen-unten' });
    const aussen = h('div', { class: 'malen' },
      h('div', { class: 'malen-kopf', 'aria-live': 'polite' }, h('div', { class: 'malen-text' }, titel, neben), sekunden),
      balken, blatt, unten);
    el.append(aussen);
    const flaeche = leinwandEinbauen(blatt, { breite: SEITE, hoehe: SEITE, label: 'Zeichenblatt', darunter: 160, mindestens: 180 });
    const { leinwand, c } = flaeche;
    blatt.append(ansage);

    function antwortKnoepfe(zug, phase) {
      const meiner = tippVon(ich.id, zug);
      const offen = phase === 'malen' && !meiner;
      unten.replaceChildren(h('div', { class: 'antworten' }, plan[zug].antworten.map((text, a) => {
        const richtig = text === plan[zug].begriff;
        const gewaehlt = meiner && meiner.a === a;
        // Den richtigen Begriff verrät erst die Auflösung, den eigenen Treffer sieht man sofort.
        const gruen = richtig && (gewaehlt || phase === 'aufloesung');
        return h('button', {
          type: 'button',
          class: `antwort ${gruen ? 'antwort-richtig' : gewaehlt ? 'antwort-falsch' : ''}`,
          disabled: !offen,
          onclick: () => tippe(zug, a),
        }, text);
      })));
    }

    // Wer malt, sieht alle sechs Antworten und seinen Begriff markiert. So kann er gezielt malen, was
    // den Unterschied macht.
    function auswahl(zug) {
      return h('ul', { class: 'auswahl', 'aria-label': 'Antworten der anderen' }, plan[zug].antworten.map((text) => h('li', {
        class: text === plan[zug].begriff ? 'auswahl-meiner' : '',
        'aria-current': text === plan[zug].begriff ? 'true' : null,
      }, text)));
    }

    function werkzeuge(zug) {
      const knoepfe = FARBEN.map((f, i) => h('button', {
        type: 'button',
        class: 'farbe',
        style: `--farbe:${f.wert}`,
        'aria-label': f.name,
        'aria-pressed': String(i === farbe),
        onclick: () => {
          farbe = i;
          knoepfe.forEach((k, n) => k.setAttribute('aria-pressed', String(n === i)));
        },
      }));
      unten.replaceChildren(h('div', { class: 'werkzeuge' },
        h('div', { class: 'farben', role: 'group', 'aria-label': 'Farbe' }, knoepfe),
        h('button', { type: 'button', class: 'knopf knopf-rand knopf-klein', onclick: leeren }, 'Leeren'),
      ), auswahl(zug));
    }

    function nebentext({ zug, phase }) {
      const dran = maleIch(zug);
      if (faelltAus(zug)) return `${profil.get(plan[zug].maler).name} hat das Spiel verlassen.`;
      if (phase === 'ansage') return `Bild ${zug + 1} von ${plan.length}`;
      if (phase === 'malen') {
        if (dran) return `${tippsZu(zug).length} von ${ratendeZu(zug)} haben getippt`;
        const meiner = tippVon(ich.id, zug);
        if (!meiner) return 'Du hast einen Versuch.';
        return istRichtig(zug, meiner) ? `Richtig! +${punkteIn(zug)} Punkte` : 'Leider falsch.';
      }
      if (dran) return `${richtigeZu(zug)} von ${ratendeZu(zug)} richtig, +${punkteIn(zug)} Punkte für dich`;
      const meiner = tippVon(ich.id, zug);
      if (!meiner) return 'Kein Tipp, keine Punkte.';
      return istRichtig(zug, meiner) ? `Richtig! +${punkteIn(zug)} Punkte` : 'Leider falsch.';
    }

    // Baut um, wenn ein neuer Zug oder Abschnitt beginnt.
    function umbauen({ zug, phase }) {
      const { maler, begriff } = plan[zug];
      const name = profil.get(maler).name;
      const dran = maleIch(zug);
      strich = null;
      blatt.classList.toggle('malen-aktiv', dran && phase === 'malen');

      if (faelltAus(zug)) {
        titel.textContent = 'Dieser Zug fällt aus';
        ansage.hidden = false;
        ansage.replaceChildren(wichtelBild(profil.get(maler), 120), h('p', { class: 'leise' }, `${name} hat das Spiel verlassen.`));
        unten.replaceChildren();
        return;
      }

      if (phase === 'ansage') titel.textContent = dran ? 'Gleich malst du' : `Gleich malt ${name}`;
      else if (phase === 'malen') titel.textContent = dran ? `Male: ${begriff}` : `Was malt ${name}?`;
      else titel.textContent = `Es war: ${begriff}`;

      ansage.hidden = phase !== 'ansage';
      if (phase === 'ansage') {
        ansage.replaceChildren(...(dran
          ? [h('p', { class: 'leise' }, 'Dein Begriff'), h('p', { class: 'malen-begriff' }, begriff), h('p', { class: 'leise klein' }, 'Nicht verraten!')]
          : [wichtelBild(profil.get(maler), 120), h('p', { class: 'leise' }, 'Halte dich bereit zum Raten.')]));
        unten.replaceChildren(...(dran ? [auswahl(zug)] : []));
        gesendet = 0;
      } else if (dran) {
        if (phase === 'malen') werkzeuge(zug);
        else unten.replaceChildren(auswahl(zug));
      } else {
        antwortKnoepfe(zug, phase);
      }

      // Nach dem Neuladen mitten im Zug fehlt das bisher Gemalte.
      if (phase !== 'ansage' && !dran && !bilder[zug].length) bitte(zug);
      if (phase === 'aufloesung') {
        // Das ganze Bild noch einmal, falls unterwegs etwas verloren ging.
        if (dran && bilder[zug].length) sendeStriche(zug, 0);
        // Ebenso die Tipps vor der Abrechnung, etwas gestreut.
        if (zug === plan.length - 1 && tipps.get(ich.id).size) wiederholung = setTimeout(sendeTipps, Math.random() * 1500);
      }
    }

    // --- Malen ----------------------------------------------------------------------------------

    function schritt(art, x, y) {
      const { zug, phase, t } = lageJetzt();
      if (phase !== 'malen' || !maleIch(zug) || bilder[zug].length >= HOECHSTENS) return false;
      bilder[zug].push([art, begrenze(x, 0, SEITE), begrenze(y, 0, SEITE), Math.round(t)]);
      return true;
    }
    function runter(e) {
      e.preventDefault();
      if (strich) return;
      const { x, y } = flaeche.punkt(e);
      if (!schritt(farbe, x, y)) return;
      strich = { id: e.pointerId, x, y };
      try { leinwand.setPointerCapture(e.pointerId); } catch { /* Zeiger schon wieder weg */ }
    }
    function bewegen(e) {
      if (!strich || strich.id !== e.pointerId) return;
      const { x, y } = flaeche.punkt(e);
      if (Math.hypot(x - strich.x, y - strich.y) < ABSTAND) return;
      if (schritt(LINIE, x, y)) { strich.x = x; strich.y = y; }
    }
    function hoch(e) {
      if (strich && strich.id === e.pointerId) strich = null;
    }
    function leeren() {
      strich = null;
      schritt(LEEREN, 0, 0);
    }

    function sendeStriche(zug, ab) {
      letztesSenden = Date.now();
      gesendet = bilder[zug].length;
      live.senden('striche', { spielerId: ich.id, runde, zug, ab, schritte: bilder[zug].slice(ab).flat() });
    }

    // --- Raten ----------------------------------------------------------------------------------

    function tippe(zug, a) {
      const lage = lageJetzt();
      if (lage.zug !== zug || lage.phase !== 'malen' || tippVon(ich.id, zug)) return;
      tippsAufnehmen(ich.id, [[zug, a, lage.t]]);
      merke();
      sendeTipps();
      antwortKnoepfe(zug, 'malen');
      neben.textContent = nebentext(lage);
    }

    // Schickt immer alle eigenen Tipps der Runde. Geht eine Nachricht verloren, holt die nächste es nach.
    function sendeTipps() {
      live.senden('tipps', { spielerId: ich.id, runde, tipps: tippListe(tipps.get(ich.id)) });
    }

    function bitte(zug) {
      if (Date.now() - letzteBitte < BITTE_MS) return;
      letzteBitte = Date.now();
      live.senden('bitte', { spielerId: ich.id, runde, zug });
    }

    const abhoeren = live.empfangen((nachricht) => {
      const d = nachricht && nachricht.daten;
      if (!d || d.runde !== runde || d.spielerId === ich.id) return;
      if (nachricht.typ === 'tipps') {
        tippsAufnehmen(d.spielerId, d.tipps);
        merke();
      } else if (nachricht.typ === 'bitte') {
        if (!plan[d.zug] || !maleIch(d.zug) || !bilder[d.zug].length || Date.now() - letzteAntwort < BITTE_MS) return;
        letzteAntwort = Date.now();
        sendeStriche(d.zug, 0);
      } else if (nachricht.typ === 'striche') {
        if (!plan[d.zug] || plan[d.zug].maler !== d.spielerId || !Array.isArray(d.schritte)) return;
        const bild = bilder[d.zug];
        const ab = Number(d.ab) || 0;
        if (ab > bild.length) { bitte(d.zug); return; } // dazwischen fehlt etwas
        bild.length = Math.max(0, ab);
        for (let i = 0; i + 3 < d.schritte.length && bild.length < HOECHSTENS; i += 4) {
          const [art, x, y, t] = d.schritte.slice(i, i + 4);
          if (art !== LINIE && art !== LEEREN && !FARBEN[art]) continue;
          bild.push([art, begrenze(x, 0, SEITE), begrenze(y, 0, SEITE), begrenze(t, 0, MALEN_MS)]);
        }
        gezeichnet = '';
      }
    });

    // --- Takt -----------------------------------------------------------------------------------

    function takt() {
      const lage = lageJetzt();
      const aus = faelltAus(lage.zug);
      if (!stand || stand.zug !== lage.zug || stand.phase !== lage.phase || stand.aus !== aus) {
        stand = { ...lage, aus };
        umbauen(lage);
      }
      const rest = lage.phase === 'malen' ? MALEN_MS - lage.t : 0;
      sekunden.textContent = lage.phase === 'malen' ? String(Math.ceil(rest / 1000)) : '';
      balken.firstChild.style.transform = `scaleX(${rest / MALEN_MS})`;
      const text = nebentext(lage);
      if (neben.textContent !== text) neben.textContent = text;
      if (lage.phase === 'malen' && maleIch(lage.zug) && !aus && bilder[lage.zug].length > gesendet && Date.now() - letztesSenden >= SENDE_MS) {
        sendeStriche(lage.zug, gesendet);
      }
    }

    function zeichne() {
      rahmen = requestAnimationFrame(zeichne);
      const { zug, phase, t } = lageJetzt();
      const bild = bilder[zug];
      let bis = bild.length;
      if (!maleIch(zug) && phase !== 'aufloesung') while (bis > 0 && bild[bis - 1][3] > t - VERZUG_MS) bis--;
      const neu = `${zug}:${bis}`;
      if (neu === gezeichnet) return;
      gezeichnet = neu;
      zeichneBild(c, bild, bis);
    }
    const neuZeichnen = () => { gezeichnet = ''; };

    // Rechnet die Runde ab und gibt das Ergebnis genau einmal ab.
    function abschliessen() {
      if (abgegeben) return;
      abgegeben = true;
      const zuege = plan.map((_, zug) => zug);
      const geraten = zuege.filter((zug) => { const tipp = tippVon(ich.id, zug); return punkteIn(zug) > 0 && tipp && istRichtig(zug, tipp); }).length;
      const meinZug = zuege.find(maleIch) ?? 0;
      fertig({
        punkte: zuege.reduce((n, zug) => n + punkteIn(zug), 0),
        details: { geraten, erkannt: richtigeZu(meinZug), ratende: ratendeZu(meinZug) },
      });
    }
    const endeTimer = setTimeout(abschliessen, Math.max(0, startAt + gesamt - jetzt()) + 100);

    leinwand.addEventListener('pointerdown', runter);
    leinwand.addEventListener('pointermove', bewegen);
    leinwand.addEventListener('pointerup', hoch);
    leinwand.addEventListener('pointercancel', hoch);
    window.addEventListener('resize', neuZeichnen);
    takt();
    const uhr = setInterval(takt, 100);
    rahmen = requestAnimationFrame(zeichne);

    return () => {
      // War das Handy am Ende gesperrt, zählen die Tipps trotzdem noch.
      if (jetzt() >= startAt + gesamt) abschliessen();
      cancelAnimationFrame(rahmen);
      clearInterval(uhr);
      clearTimeout(endeTimer);
      clearTimeout(wiederholung);
      abhoeren();
      window.removeEventListener('resize', neuZeichnen);
      flaeche.abbauen();
    };
  },
};
