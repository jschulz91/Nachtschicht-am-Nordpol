// Glühweinstand: Drei Kessel sollen ihre Temperatur halten. Ein Tipp auf einen Kessel schaltet
// seine Heizung an oder aus. Jeder Kessel reagiert anders: Apfelpunsch flink, Glühwein gutmütig,
// Kakao träge und mit Verzögerung. Dazu kommen Ereignisse, für alle gleich aus dem Startwert.
// Gerechnet wird in festen Schritten, deshalb zählt dieselbe Bedienung auf jedem Handy gleich.

import { mulberry32 } from '../rng.js';
import { leinwandEinbauen } from './leinwand.js';
import { jetzt } from '../uhr.js';

const B = 360;
const H = 600;
const DAUER_S = 45; // steht auch in supabase/schema.sql
const SCHRITT = 1 / 60;
const UMGEBUNG = 20; // °C
const PANNE_S = 3;
const PUNKTE_PRO_S = 10; // je Kessel im grünen Bereich, alle drei gleichzeitig zählen doppelt

// heizen: °C pro Sekunde bei voller Heizung, verlust: Anteil der Differenz zur Umgebung pro Sekunde,
// traegheit: Sekunden, bis die Heizplatte warm ist, verzug: so spät kommt ein Schalten an.
export const KESSEL = [
  { id: 'punsch', name: 'Apfelpunsch', farbe: '#D99A3A', heizen: 9.6, verlust: 0.12, traegheit: 0.15, verzug: 0, start: 48, soll: [65, 75], panne: null },
  { id: 'gluehwein', name: 'Glühwein', farbe: '#8E2A3B', heizen: 4.25, verlust: 0.05, traegheit: 0.4, verzug: 0, start: 58, soll: [70, 78], panne: { ab: 85, text: 'Verdampft!' } },
  { id: 'kakao', name: 'Kakao', farbe: '#7A4E33', heizen: 4.2, verlust: 0.04, traegheit: 2.6, verzug: 1.5, start: 50, soll: [60, 70], panne: { ab: 80, text: 'Übergekocht!', abkuehlen: 8 } },
];

const EREIGNISSE = {
  ansturm: (k) => `Ansturm am ${KESSEL[k].name}! Kalter Nachschub.`,
  wind: () => 'Windböe! Die Budentür ist auf.',
  grinch: (k) => `Der Grinch dreht am ${KESSEL[k].name}!`,
  sicherung: (k) => `Sicherung am ${KESSEL[k].name} raus!`,
  kinder: () => 'Kinder kommen: Kakao nicht so heiß!',
};
const WIND_S = 5;
const ANSTURM_GRAD = 15;
const KINDER_GRAD = 10;
const VORWARNUNG_S = 1;

// Zwei bis vier verschiedene Ereignisse pro Runde, zu festen Zeiten mit etwas Streuung.
export function erzeugeEreignisse(startwert) {
  const rnd = mulberry32(startwert ^ 0x5eed);
  const mische = (liste) => {
    for (let i = liste.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [liste[i], liste[j]] = [liste[j], liste[i]];
    }
    return liste;
  };
  const arten = mische(Object.keys(EREIGNISSE));
  const anzahl = 2 + Math.floor(rnd() * 3);
  const plaetze = mische([9, 16, 23, 30, 37]).slice(0, anzahl).sort((a, b) => a - b);
  return plaetze.map((t, i) => ({ art: arten[i], t: t + (rnd() - 0.5) * 2, kessel: Math.floor(rnd() * KESSEL.length) }));
}

// Der ganze Stand einer Runde. bis(t) rechnet bis zur Spielzeit t, schalte(i) bedient Kessel i.
export function neuerStand(startwert) {
  const ereignisse = erzeugeEreignisse(startwert);
  const s = {
    t: 0,
    ereignisse,
    kessel: KESSEL.map((k) => ({
      ...k,
      soll: [...k.soll],
      temp: k.start,
      platte: 0, // wie warm die Heizplatte ist, 0 bis 1
      an: false,
      verlauf: [], // Schaltzeiten für den Verzug: [t, an]
      panneBis: -1,
      panneText: '',
      sicherung: false, // true: Heizung fällt aus, bis jemand tippt
      grinchBei: -10,
      imSoll: false,
    })),
    windBis: -1,
    punkte: 0,
    lotSeit: null,
    imLot: 0, // Sekunden insgesamt alles im Lot
    laengstesLot: 0,
    pannen: 0,
    naechstes: 0,
  };

  function schalteAn(k, an) {
    if (k.an === an) return;
    k.an = an;
    k.verlauf.push([s.t, an]);
  }

  function ereignis(e) {
    const k = s.kessel[e.kessel];
    if (e.art === 'ansturm') k.temp -= e.kessel === 2 ? ANSTURM_GRAD * 0.8 : ANSTURM_GRAD;
    if (e.art === 'wind') s.windBis = s.t + WIND_S;
    if (e.art === 'grinch') { k.grinchBei = s.t; if (s.t >= k.panneBis && !k.sicherung) schalteAn(k, true); }
    if (e.art === 'sicherung') { k.sicherung = true; schalteAn(k, false); }
    if (e.art === 'kinder') s.kessel[2].soll = s.kessel[2].soll.map((g) => g - KINDER_GRAD);
  }

  function schritt() {
    s.t += SCHRITT;
    while (s.naechstes < ereignisse.length && ereignisse[s.naechstes].t <= s.t) ereignis(ereignisse[s.naechstes++]);
    const wind = s.t < s.windBis ? 2.2 : 1;
    let imSoll = 0;
    for (const k of s.kessel) {
      // Was gerade an der Platte ankommt: der Schaltzustand von vor `verzug` Sekunden.
      let wirkt = false;
      for (const [zeit, an] of k.verlauf) if (zeit <= s.t - k.verzug) wirkt = an;
      if (k.verlauf.length > 50) k.verlauf.splice(0, k.verlauf.length - 50);
      const ziel = wirkt && s.t >= k.panneBis && !k.sicherung ? 1 : 0;
      k.platte += (ziel - k.platte) * Math.min(1, SCHRITT / k.traegheit);
      k.temp += (k.heizen * k.platte - k.verlust * wind * (k.temp - UMGEBUNG)) * SCHRITT;
      if (k.panne && k.temp >= k.panne.ab && s.t >= k.panneBis) {
        k.panneBis = s.t + PANNE_S;
        k.panneText = k.panne.text;
        k.temp -= k.panne.abkuehlen || 0;
        k.platte = 0;
        k.verlauf.length = 0;
        schalteAn(k, false);
        s.pannen++;
      }
      k.imSoll = s.t >= k.panneBis && k.temp >= k.soll[0] && k.temp <= k.soll[1];
      if (k.imSoll) imSoll++;
    }
    const lot = imSoll === s.kessel.length;
    s.punkte += imSoll * (lot ? 2 : 1) * PUNKTE_PRO_S * SCHRITT;
    if (lot) {
      if (s.lotSeit == null) s.lotSeit = s.t;
      s.imLot += SCHRITT;
      s.laengstesLot = Math.max(s.laengstesLot, s.t - s.lotSeit);
    } else {
      s.lotSeit = null;
    }
  }

  s.bis = (ende) => {
    const grenze = Math.min(ende, DAUER_S);
    while (s.t + SCHRITT <= grenze) schritt();
  };

  // Ein Tipp: setzt eine rausgeflogene Sicherung zurück, sonst Heizung an oder aus.
  s.schalte = (i) => {
    const k = s.kessel[i];
    if (s.t >= DAUER_S || s.t < k.panneBis) return;
    if (k.sicherung) { k.sicherung = false; return; }
    schalteAn(k, !k.an);
  };

  s.ergebnis = () => ({
    punkte: Math.round(s.punkte),
    details: {
      imLot: Math.round(s.imLot * 1000),
      laengstesLot: Math.round(s.laengstesLot * 1000),
      pannen: s.pannen,
    },
  });

  return s;
}

// --- Bild -----------------------------------------------------------------------------------------

const NACHT = '#0E1729';
const FLAECHE = '#15213A';
const TEXT = '#F3EEE3';
const LEISE = '#A9B3C6';
const GOLD = '#D6B25E';
const GRUEN = '#3E7A5C';
const ZU_HEISS = '#E0808E';
const ZU_KALT = '#8FB3E0';
const SPALTE = B / 3;
const SKALA = [30, 95];
const ROHR = { oben: 138, unten: 324 };

const yFuer = (temp) => ROHR.unten - ((Math.max(SKALA[0], Math.min(SKALA[1], temp)) - SKALA[0]) / (SKALA[1] - SKALA[0])) * (ROHR.unten - ROHR.oben);

function rundRechteck(c, x, y, b, h, r) {
  c.beginPath();
  c.roundRect(x, y, b, h, r);
}

function zeichneThermometer(c, x, k) {
  const [lo, hi] = k.soll;
  c.fillStyle = FLAECHE;
  rundRechteck(c, x - 7, ROHR.oben - 6, 14, ROHR.unten - ROHR.oben + 12, 7);
  c.fill();
  c.strokeStyle = 'rgba(243, 238, 227, 0.25)';
  c.lineWidth = 1;
  c.stroke();
  // Der grüne Sollbereich als Klammer um das Rohr
  c.fillStyle = 'rgba(62, 122, 92, 0.55)';
  rundRechteck(c, x - 16, yFuer(hi), 32, yFuer(lo) - yFuer(hi), 5);
  c.fill();
  c.strokeStyle = '#7FC39C';
  c.lineWidth = 1.5;
  c.stroke();
  const farbe = k.temp > hi ? ZU_HEISS : k.temp < lo ? ZU_KALT : '#7FC39C';
  c.fillStyle = farbe;
  rundRechteck(c, x - 4, yFuer(k.temp), 8, ROHR.unten + 3 - yFuer(k.temp), 4);
  c.fill();
  c.font = '600 22px Outfit, system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(`${Math.round(k.temp)}°`, x, 358);
}

function zeichneKessel(c, x, k, t, i) {
  const y = 392;
  // Dampf: gemütlich im grünen Bereich, kräftig wenn zu heiß
  const dampf = k.temp > k.soll[1] ? 4 : k.imSoll ? 2 : 0;
  c.strokeStyle = 'rgba(243, 238, 227, 0.35)';
  c.lineWidth = 2;
  for (let d = 0; d < dampf; d++) {
    const phase = (t * 0.8 + d / dampf + i * 0.3) % 1;
    const dx = x - 18 + (d % 4) * 12;
    c.globalAlpha = 1 - phase;
    c.beginPath();
    for (let s = 0; s <= 10; s++) {
      const yy = y - 4 - s * 1.5 - phase * 8;
      const xx = dx + Math.sin(s * 0.7 + t * 3 + d) * 3;
      if (s === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
  // Topf
  const grad = c.createLinearGradient(x - 46, 0, x + 46, 0);
  grad.addColorStop(0, '#8C5A2E');
  grad.addColorStop(0.45, '#C98A4B');
  grad.addColorStop(1, '#7A4C26');
  c.fillStyle = grad;
  c.beginPath();
  c.moveTo(x - 46, y + 6);
  c.lineTo(x + 46, y + 6);
  c.quadraticCurveTo(x + 44, y + 88, x, y + 92);
  c.quadraticCurveTo(x - 44, y + 88, x - 46, y + 6);
  c.fill();
  // Inhalt und Rand
  c.fillStyle = k.farbe;
  c.beginPath();
  c.ellipse(x, y + 6, 44, 9, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = GOLD;
  c.lineWidth = 3;
  c.stroke();
  // Blasen, wenn es zu heiß wird
  if (k.temp > k.soll[1] + 2) {
    c.fillStyle = 'rgba(243, 238, 227, 0.5)';
    for (let b = 0; b < 4; b++) {
      const p = (t * 2.5 + b * 0.27 + i) % 1;
      c.beginPath();
      c.arc(x - 24 + b * 16, y + 6 - p * 4, 2 + p * 2, 0, Math.PI * 2);
      c.fill();
    }
  }
}

function zeichneFlamme(c, x, k, t) {
  const y = 506;
  c.fillStyle = '#2A3755';
  rundRechteck(c, x - 34, y + 8, 68, 6, 3);
  c.fill();
  if (k.sicherung) {
    c.fillStyle = Math.floor(t * 4) % 2 ? ZU_HEISS : GOLD;
    c.beginPath();
    c.moveTo(x + 4, y - 22);
    c.lineTo(x - 10, y);
    c.lineTo(x, y);
    c.lineTo(x - 4, y + 18);
    c.lineTo(x + 10, y - 4);
    c.lineTo(x, y - 4);
    c.closePath();
    c.fill();
    return;
  }
  if (!k.an) return;
  for (let f = 0; f < 5; f++) {
    const fx = x - 24 + f * 12;
    const hoehe = 12 + 5 * Math.sin(t * 17 + f * 1.9);
    c.fillStyle = f % 2 ? '#E8CB82' : '#E39A3B';
    c.beginPath();
    c.moveTo(fx - 5, y + 8);
    c.quadraticCurveTo(fx - 4, y + 2 - hoehe * 0.4, fx, y + 6 - hoehe);
    c.quadraticCurveTo(fx + 4, y + 2 - hoehe * 0.4, fx + 5, y + 8);
    c.fill();
  }
}

function zeichneGrinch(c, x, y, a) {
  c.globalAlpha = a;
  c.fillStyle = '#6FA04B';
  c.beginPath();
  c.arc(x, y, 15, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#E8CB82';
  c.beginPath();
  c.arc(x - 5, y - 3, 3.5, 0, Math.PI * 2);
  c.arc(x + 5, y - 3, 3.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = NACHT;
  c.beginPath();
  c.arc(x - 5, y - 3, 1.5, 0, Math.PI * 2);
  c.arc(x + 5, y - 3, 1.5, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = NACHT;
  c.lineWidth = 2;
  c.beginPath();
  c.arc(x, y + 2, 7, 0.2, Math.PI - 0.2);
  c.stroke();
  c.globalAlpha = 1;
}

// --- Das Spiel ----------------------------------------------------------------------------------

export default {
  id: 'gluehwein',
  name: 'Glühweinstand',
  kurz: 'Drei Kessel, eine Heizung je Kessel. Halte alle im grünen Bereich.',
  anleitung: 'Tippe auf einen Kessel, um seine Heizung an- oder auszuschalten. Punsch reagiert flink, Glühwein gutmütig, Kakao spät. Sind alle drei im grünen Bereich, zählt es doppelt.',
  verfuegbar: true,
  dauer: DAUER_S * 1000,

  ergebnisText: (e) => `${e.punkte} Punkte`,
  rundeText: (e) => `+${e.punkte}`,
  summeText: (liste) => `${liste.reduce((n, e) => n + e.punkte, 0)} Punkte`,

  einbauen(el, { startwert, startAt, fertig }) {
    const flaeche = leinwandEinbauen(el, { breite: B, hoehe: H, label: 'Glühweinstand mit drei Kesseln' });
    const { leinwand, c } = flaeche;
    const stand = neuerStand(startwert);
    let abgegeben = false;
    let rahmen = 0;

    const zeit = () => (jetzt() - startAt) / 1000;
    function bisJetzt() {
      stand.bis(zeit());
      if (zeit() >= DAUER_S) abschliessen();
    }

    function tippen(e) {
      e.preventDefault();
      bisJetzt();
      if (zeit() < 0) return;
      const { x, y } = flaeche.punkt(e);
      if (y < 100) return;
      stand.schalte(Math.max(0, Math.min(2, Math.floor(x / SPALTE))));
    }

    function zeichne() {
      rahmen = requestAnimationFrame(zeichne);
      bisJetzt();
      const t = Math.max(0, zeit());
      c.fillStyle = NACHT;
      c.fillRect(0, 0, B, H);

      // Wind: waagrechte Schneestriche
      if (stand.t < stand.windBis) {
        c.strokeStyle = 'rgba(243, 238, 227, 0.25)';
        c.lineWidth = 1.5;
        for (let w = 0; w < 14; w++) {
          const wy = 110 + ((w * 97) % 460);
          const wx = ((t * 420 + w * 131) % (B + 120)) - 60;
          c.beginPath();
          c.moveTo(wx, wy);
          c.lineTo(wx + 34, wy + 4);
          c.stroke();
        }
      }

      stand.kessel.forEach((k, i) => {
        const x = SPALTE * i + SPALTE / 2;
        c.fillStyle = LEISE;
        c.font = '500 14px Outfit, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(k.name, x, 124);
        zeichneThermometer(c, x, k);
        zeichneKessel(c, x, k, t, i);
        zeichneFlamme(c, x, k, t);
        const seitGrinch = stand.t - k.grinchBei;
        if (seitGrinch >= 0 && seitGrinch < 1.6) zeichneGrinch(c, x + 40, 414, Math.min(1, (1.6 - seitGrinch) * 2));
        // Unten: was mit dem Kessel los ist
        let text = k.an ? 'Heizt' : 'Aus';
        let farbe = k.an ? GOLD : LEISE;
        if (k.sicherung) { text = 'Tippen!'; farbe = ZU_HEISS; }
        if (stand.t < k.panneBis) { text = k.panneText; farbe = ZU_HEISS; }
        c.fillStyle = farbe;
        c.font = '500 14px Outfit, system-ui, sans-serif';
        c.fillText(text, x, 552);
        if (i) {
          c.fillStyle = 'rgba(243, 238, 227, 0.06)';
          c.fillRect(SPALTE * i, 110, 1, 450);
        }
      });

      // Kopf: Punkte, Restzeit, alles im Lot
      const rest = Math.max(0, DAUER_S - t);
      c.fillStyle = 'rgba(14, 23, 41, 0.85)';
      c.fillRect(0, 0, B, 52);
      c.fillStyle = TEXT;
      c.font = '500 18px Outfit, system-ui, sans-serif';
      c.textAlign = 'left';
      c.fillText(`${Math.round(stand.punkte)} Punkte`, 16, 32);
      c.textAlign = 'right';
      c.fillText(`0:${String(Math.ceil(rest)).padStart(2, '0')}`, B - 16, 32);
      c.fillStyle = 'rgba(243, 238, 227, 0.12)';
      c.fillRect(0, 50, B, 2);
      c.fillStyle = GOLD;
      c.fillRect(0, 50, B * (rest / DAUER_S), 2);

      // Meldung: Ereignis mit Vorwarnung, sonst „Alles im Lot“
      const e = stand.ereignisse.find((x) => t >= x.t - VORWARNUNG_S && t < x.t + 2);
      c.textAlign = 'center';
      if (e) {
        c.fillStyle = GOLD;
        c.font = '600 16px Outfit, system-ui, sans-serif';
        c.fillText(EREIGNISSE[e.art](e.kessel), B / 2, 84);
      } else if (stand.lotSeit != null) {
        c.fillStyle = '#7FC39C';
        c.font = '600 16px Outfit, system-ui, sans-serif';
        c.fillText('Alles im Lot: doppelte Punkte', B / 2, 84);
      } else if (t < 6) {
        c.fillStyle = LEISE;
        c.font = '400 15px Outfit, system-ui, sans-serif';
        c.fillText('Tippe auf einen Kessel: Heizung an oder aus', B / 2, 84);
      }

      if (t >= DAUER_S) {
        c.fillStyle = 'rgba(14, 23, 41, 0.82)';
        c.fillRect(0, 0, B, H);
        c.fillStyle = GOLD;
        c.font = '600 34px Outfit, system-ui, sans-serif';
        c.fillText('Feierabend!', B / 2, H / 2 - 20);
        c.fillStyle = TEXT;
        c.font = '400 20px Outfit, system-ui, sans-serif';
        c.fillText(`${Math.round(stand.punkte)} Punkte`, B / 2, H / 2 + 18);
      }
    }

    // Gibt das Ergebnis genau einmal ab, auch wenn der Bildschirm nicht gezeichnet wurde.
    function abschliessen() {
      if (abgegeben) return;
      abgegeben = true;
      fertig(stand.ergebnis());
    }
    const endeTimer = setTimeout(bisJetzt, Math.max(0, startAt + DAUER_S * 1000 - jetzt()) + 150);

    leinwand.addEventListener('pointerdown', tippen);
    rahmen = requestAnimationFrame(zeichne);

    return () => {
      cancelAnimationFrame(rahmen);
      clearTimeout(endeTimer);
      flaeche.abbauen();
      leinwand.removeEventListener('pointerdown', tippen);
    };
  },
};
