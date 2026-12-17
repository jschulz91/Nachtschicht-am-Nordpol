// Rentierrennen: Alle laufen gleichzeitig auf derselben Strecke mit drei Spuren.
// Die Strecke kommt aus dem Startwert der Runde, also sieht jedes Handy dasselbe.
// Wischen wechselt die Spur, Hindernisse bremsen, Päckchen geben einen kurzen Schub.
// Gewertet wird nur die Zeit bis ins Ziel, bei mehreren Runden die Gesamtzeit.

import { mulberry32 } from '../rng.js';
import { aussehenAusStartwert, wichtelSvg, FARBEN, HAUT } from '../wichtel.js';
import { leinwandEinbauen } from './leinwand.js';
import { jetzt } from '../uhr.js';

const B = 360; // logische Breite
const H = 600; // logische Höhe

// Strecke und Tempo, gemessen in Spurbreiten
const ZIEL = 440;
const LIMIT_S = 60; // spätestens dann ist das Rennen vorbei
const TEMPO = 11;
const BESCHLEUNIGUNG = 6;
const BREMSEN = 5;
const SCHUB_TEMPO = TEMPO * 1.5;
const SCHUB_BESCHLEUNIGUNG = 14;
const SCHUB_S = 1.6;
const STOLPER_TEMPO = TEMPO * 0.15;
const STOLPERN_S = 0.5;
const SCHUTZ_S = 1.2; // so lange nach einem Sturz kein weiterer
const WECHSEL_S = 0.14; // Dauer eines Spurwechsels
const TREFFER_TIEFE = 0.55;
const TREFFER_HINDERNIS = 0.5;
const TREFFER_PAECKCHEN = 0.62;
const SCHRITT = 1 / 120;
// Alle rechnen den Stand der anderen selbst voraus. Ein Handy meldet sich nur, wenn es davon abweicht.
const ABWEICHUNG = 10; // ab so vielen Spurbreiten Unterschied
const MELDEN_FRUEHESTENS_S = 3; // höchstens so oft
const MELDEN_SPAETESTENS_S = 10; // auch ohne Abweichung, falls eine Meldung verloren ging
const VERSTUMMT_S = 15; // so lange ohne Meldung wird weitergerechnet
const TAKT_MS = 250; // so oft wird die Simulation auch ohne Bild nachgeholt

// Eine Zeit, die schlechter ist als jede mögliche. Daraus werden die Punkte für die Reihenfolge.
const MAX_WERT_S = LIMIT_S + ZIEL / TEMPO;

// Perspektive: Kamera schräg hinter dem Rentier
const HORIZONT = 212;
const D0 = 5;
const F = 525;
const KAM_H = 3.2;
const SICHT = 85;
const NAH = -1.1;
const RAND = 1.55;

const FELL = '#8A5E3B';
const FELL_DUNKEL = '#6E4A2E';
const GEWEIH = '#D9C4A0';
const WEISS = '#F4F1EA';
const NACHT = '#0E1729';
const GOLD = '#D6B25E';
const GOLD_HELL = '#E8CB82';
const WEINROT = '#A33A4A';

// 384 Zehntel → „38,4 s“, 768 Zehntel → „1:16,8“
export function zeitText(ms) {
  const zehntel = Math.round(ms / 100);
  const sek = Math.floor(zehntel / 10);
  const rest = zehntel % 10;
  if (sek < 60) return `${sek},${rest} s`;
  return `${Math.floor(sek / 60)}:${String(sek % 60).padStart(2, '0')},${rest}`;
}

function mischen(liste, rnd) {
  const a = [...liste];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Hindernisse und Päckchen. Nie alle drei Spuren zu, und zwischen zwei Reihen bleibt genug Platz,
// um auch zwei Spuren weit zu wechseln.
function erzeugeStrecke(startwert) {
  const rnd = mulberry32(startwert);
  const arten = ['schneemann', 'eis', 'tanne'];
  const objekte = [];
  let s = 24;
  let vorher = null;
  while (s < ZIEL - 14) {
    const anteil = s / ZIEL;
    const zwei = rnd() < 0.3 + 0.4 * anteil;
    const spuren = mischen([-1, 0, 1], rnd);
    const blockiert = spuren.slice(0, zwei ? 2 : 1);
    const frei = spuren.slice(zwei ? 2 : 1);
    if (vorher && vorher.frei.length === 1 && frei.length === 1 && Math.abs(vorher.frei[0] - frei[0]) === 2) {
      s = Math.max(s, vorher.s + 9.5);
    }
    for (const spur of blockiert) {
      objekte.push({ s, spur, art: arten[Math.floor(rnd() * arten.length)] });
    }
    const abstand = 10.5 + rnd() * 4.5 - 3.5 * anteil;
    const wurf = rnd();
    if (wurf < 0.18) {
      // riskant: kurz vor einem Hindernis in derselben Spur
      objekte.push({ s: s - 4.5, spur: blockiert[0], art: 'paeckchen' });
    } else if (wurf < 0.26) {
      // frei zwischen zwei Reihen
      objekte.push({ s: s + abstand / 2, spur: spuren[Math.floor(rnd() * 3)], art: 'paeckchen' });
    }
    vorher = { s, frei };
    s += abstand;
  }
  objekte.sort((a, b) => a.s - b.s);
  return objekte.map((o) => ({ ...o, weg: null, richtung: 1 }));
}

// Tannen und Laternen am Rand, nur zur Deko.
function erzeugeRand(startwert) {
  const rnd = mulberry32(startwert ^ 0x5bd1e995);
  const deko = [];
  for (let s = -4; s < ZIEL + SICHT; s += 2 + rnd() * 3) {
    const seite = rnd() < 0.5 ? -1 : 1;
    deko.push({ s, x: seite * (2.1 + rnd() * 1.8), groesse: 1.3 + rnd() * 1.1, art: 'baum' });
  }
  for (let s = 12; s < ZIEL + SICHT; s += 24) {
    deko.push({ s, x: -1.95, art: 'laterne' }, { s: s + 12, x: 1.95, art: 'laterne' });
  }
  return deko.sort((a, b) => a.s - b.s);
}

function erzeugeHimmel(startwert) {
  const rnd = mulberry32(startwert ^ 0x9e3779b9);
  return {
    sterne: Array.from({ length: 22 }, () => ({ x: rnd() * B, y: 96 + rnd() * 92, r: 0.6 + rnd() * 1, a: 0.2 + rnd() * 0.5 })),
    flocken: Array.from({ length: 36 }, () => ({ x: rnd(), y: rnd(), r: 0.8 + rnd() * 1.6, v: 0.6 + rnd() * 0.8 })),
  };
}

// --- Zeichnen ----------------------------------------------------------------------------------

function kreis(c, x, y, r) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

function ellipse(c, x, y, rx, ry) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function rundRechteck(c, x, y, b, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + b, y, x + b, y + h, r);
  c.arcTo(x + b, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + b, y, r);
  c.closePath();
  c.fill();
}

function stern(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const w = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 === 0 ? r : r * 0.45;
    c.lineTo(x + k * Math.cos(w), y + k * Math.sin(w));
  }
  c.closePath();
  c.fill();
}

function schatten(c, rx) {
  c.fillStyle = 'rgba(14, 23, 41, 0.28)';
  ellipse(c, 0, 0, rx, rx * 0.2);
}

// Wie der Reiter aussieht: Farben und Mütze aus seinem Wichtel.
function reiterAus(spieler) {
  const a = aussehenAusStartwert(spieler.seed);
  return {
    hut: FARBEN[a.hatColor],
    koerper: FARBEN[a.bodyColor],
    akzent: FARBEN[a.accColor],
    haut: (HAUT[a.skin] || HAUT[0])[0],
    form: a.hat,
    spitze: a.tip,
    spitzenFarbe: a.tip === 'bommel' ? (a.hatColor === 'elfenbein' ? GOLD : WEISS) : GOLD,
    band: a.pattern === 'band' ? (a.hatColor === 'gold' ? FARBEN.elfenbein : GOLD) : null,
    ohren: a.extra === 'ohren',
    schal: a.extra === 'schal',
    besatz: a.accColor === 'gold' ? FARBEN.elfenbein : GOLD,
  };
}

// Rentier von hinten mit dem Wichtel als Reiter. Einheiten: Spurbreiten, Ursprung am Boden.
function zeichneRentier(c, r, phase, kipp) {
  const hub = Math.abs(Math.sin(phase)) * 0.05;
  schatten(c, 0.34);
  c.save();
  c.rotate(kipp);
  c.translate(0, -hub);

  for (const seite of [-1, 1]) {
    const heben = Math.max(0, Math.sin(phase + (seite > 0 ? 0 : Math.PI))) * 0.1;
    const unten = hub - heben;
    c.fillStyle = FELL_DUNKEL;
    rundRechteck(c, seite * 0.15 - 0.045, -0.46, 0.09, 0.46 + unten, 0.04);
    c.fillStyle = '#2B1F16';
    rundRechteck(c, seite * 0.15 - 0.05, unten - 0.06, 0.1, 0.06, 0.02);
  }

  c.strokeStyle = GEWEIH;
  c.lineWidth = 0.045;
  c.lineCap = 'round';
  for (const seite of [-1, 1]) {
    c.beginPath();
    c.moveTo(seite * 0.06, -1.05);
    c.quadraticCurveTo(seite * 0.12, -1.3, seite * 0.31, -1.42);
    c.moveTo(seite * 0.11, -1.21);
    c.lineTo(seite * 0.25, -1.23);
    c.moveTo(seite * 0.19, -1.34);
    c.lineTo(seite * 0.2, -1.47);
    c.stroke();
  }
  for (const seite of [-1, 1]) {
    c.save();
    c.translate(seite * 0.15, -1.01);
    c.rotate(seite * 0.45);
    c.fillStyle = FELL_DUNKEL;
    ellipse(c, 0, 0, 0.075, 0.034);
    c.restore();
  }
  c.fillStyle = FELL;
  ellipse(c, 0, -1.0, 0.11, 0.1);
  c.beginPath();
  c.moveTo(-0.1, -0.74);
  c.lineTo(-0.08, -0.98);
  c.lineTo(0.08, -0.98);
  c.lineTo(0.1, -0.74);
  c.closePath();
  c.fill();
  ellipse(c, 0, -0.58, 0.29, 0.25);
  c.fillStyle = '#E9DCC6';
  ellipse(c, 0, -0.49, 0.17, 0.14);
  c.fillStyle = WEISS;
  ellipse(c, 0, -0.61, 0.05, 0.06);

  // Satteldecke
  c.fillStyle = r.akzent;
  c.beginPath();
  c.moveTo(-0.27, -0.73);
  c.quadraticCurveTo(0, -0.9, 0.27, -0.73);
  c.lineTo(0.24, -0.63);
  c.quadraticCurveTo(0, -0.72, -0.24, -0.63);
  c.closePath();
  c.fill();
  c.strokeStyle = r.besatz;
  c.lineWidth = 0.022;
  c.beginPath();
  c.moveTo(0.24, -0.63);
  c.quadraticCurveTo(0, -0.72, -0.24, -0.63);
  c.stroke();

  // Reiter von hinten
  c.fillStyle = r.koerper;
  c.beginPath();
  c.moveTo(-0.15, -0.75);
  c.quadraticCurveTo(-0.13, -1.0, 0, -1.02);
  c.quadraticCurveTo(0.13, -1.0, 0.15, -0.75);
  c.quadraticCurveTo(0, -0.71, -0.15, -0.75);
  c.closePath();
  c.fill();
  c.fillStyle = r.haut;
  if (r.ohren) {
    for (const seite of [-1, 1]) {
      c.beginPath();
      c.moveTo(seite * 0.06, -1.1);
      c.lineTo(seite * 0.15, -1.15);
      c.lineTo(seite * 0.07, -1.05);
      c.closePath();
      c.fill();
    }
  }
  kreis(c, 0, -1.07, 0.085);
  if (r.schal) {
    c.fillStyle = r.akzent;
    rundRechteck(c, -0.1, -1.03, 0.2, 0.055, 0.025);
  }

  c.fillStyle = r.hut;
  c.beginPath();
  let tip;
  if (r.form === 'geknickt') {
    c.moveTo(-0.11, -1.1);
    c.quadraticCurveTo(-0.08, -1.3, 0.02, -1.35);
    c.quadraticCurveTo(0.12, -1.38, 0.18, -1.28);
    c.quadraticCurveTo(0.11, -1.3, 0.08, -1.25);
    c.quadraticCurveTo(0.1, -1.17, 0.11, -1.1);
    tip = [0.18, -1.28];
  } else if (r.form === 'kurz') {
    c.moveTo(-0.11, -1.1);
    c.quadraticCurveTo(-0.1, -1.29, 0, -1.3);
    c.quadraticCurveTo(0.1, -1.29, 0.11, -1.1);
    tip = [0, -1.3];
  } else {
    c.moveTo(-0.11, -1.1);
    c.quadraticCurveTo(-0.06, -1.28, 0, -1.45);
    c.quadraticCurveTo(0.06, -1.28, 0.11, -1.1);
    tip = [0, -1.45];
  }
  c.quadraticCurveTo(0, -1.07, -0.11, -1.1);
  c.closePath();
  c.fill();
  if (r.band) {
    c.strokeStyle = r.band;
    c.lineWidth = 0.03;
    c.beginPath();
    c.moveTo(-0.105, -1.12);
    c.quadraticCurveTo(0, -1.09, 0.105, -1.12);
    c.stroke();
  }
  c.fillStyle = r.spitzenFarbe;
  if (r.spitze === 'bommel') kreis(c, tip[0], tip[1], 0.036);
  else if (r.spitze === 'stern') stern(c, tip[0], tip[1], 0.05);
  else if (r.spitze === 'glocke') kreis(c, tip[0], tip[1] + 0.02, 0.028);

  c.restore();
}

function zeichneSchneemann(c) {
  schatten(c, 0.28);
  c.lineWidth = 0.02;
  c.strokeStyle = '#8D9AB3';
  for (const [y, r] of [[-0.24, 0.25], [-0.62, 0.19], [-0.92, 0.14]]) {
    c.fillStyle = WEISS;
    c.beginPath();
    c.arc(0, y, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.fillStyle = WEINROT;
  rundRechteck(c, -0.15, -0.81, 0.3, 0.06, 0.03);
  rundRechteck(c, 0.04, -0.8, 0.06, 0.15, 0.03);
  c.fillStyle = '#1B1D26';
  kreis(c, -0.05, -0.95, 0.018);
  kreis(c, 0.05, -0.95, 0.018);
  kreis(c, 0, -0.66, 0.02);
  kreis(c, 0, -0.56, 0.02);
  rundRechteck(c, -0.1, -1.21, 0.2, 0.17, 0.02);
  rundRechteck(c, -0.15, -1.07, 0.3, 0.035, 0.015);
  c.fillStyle = WEINROT;
  c.fillRect(-0.1, -1.1, 0.2, 0.03);
  c.fillStyle = '#E58A3A';
  c.beginPath();
  c.moveTo(-0.02, -0.91);
  c.lineTo(0.02, -0.91);
  c.lineTo(0, -0.85);
  c.closePath();
  c.fill();
}

function zeichneEis(c) {
  schatten(c, 0.36);
  c.fillStyle = '#9EC0E3';
  rundRechteck(c, -0.32, -0.56, 0.64, 0.56, 0.06);
  c.fillStyle = '#CFE3F5';
  rundRechteck(c, -0.32, -0.62, 0.64, 0.14, 0.05);
  c.strokeStyle = '#5F7FAF';
  c.lineWidth = 0.022;
  c.beginPath();
  c.moveTo(-0.3, -0.49);
  c.lineTo(0.3, -0.49);
  c.stroke();
  c.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  c.lineWidth = 0.03;
  c.beginPath();
  c.moveTo(-0.22, -0.12);
  c.lineTo(-0.1, -0.38);
  c.moveTo(-0.12, -0.1);
  c.lineTo(-0.04, -0.26);
  c.stroke();
  c.fillStyle = WEISS;
  ellipse(c, -0.05, -0.62, 0.24, 0.05);
}

function zeichneTanne(c, groesse = 1, mitStern = true) {
  schatten(c, 0.32 * groesse);
  c.save();
  c.scale(groesse, groesse);
  c.fillStyle = '#5A3E28';
  c.fillRect(-0.05, -0.14, 0.1, 0.14);
  const stufen = [[-0.1, 0.34, -0.62], [-0.45, 0.27, -0.92], [-0.75, 0.19, -1.2]];
  for (const [unten, breite, oben] of stufen) {
    c.fillStyle = '#2F6249';
    c.beginPath();
    c.moveTo(-breite, unten);
    c.lineTo(0, oben);
    c.lineTo(breite, unten);
    c.closePath();
    c.fill();
    c.fillStyle = '#3E7A5C';
    c.beginPath();
    c.moveTo(0, oben);
    c.lineTo(breite, unten);
    c.lineTo(breite * 0.15, unten);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(244, 241, 234, 0.85)';
    c.beginPath();
    c.moveTo(-breite, unten);
    c.quadraticCurveTo(0, unten - 0.07, breite, unten);
    c.quadraticCurveTo(0, unten + 0.03, -breite, unten);
    c.fill();
  }
  if (mitStern) {
    c.fillStyle = GOLD;
    stern(c, 0, -1.22, 0.07);
  }
  c.restore();
}

function zeichnePaeckchen(c, t, s) {
  const schweben = 0.14 + Math.sin(t * 5 + s) * 0.04;
  schatten(c, 0.22);
  c.save();
  c.translate(0, -schweben);
  c.fillStyle = '#B8954A';
  c.fillRect(0, -0.34, 0.2, 0.34);
  c.fillStyle = GOLD;
  c.fillRect(-0.2, -0.34, 0.2, 0.34);
  c.fillStyle = GOLD_HELL;
  c.fillRect(-0.22, -0.42, 0.44, 0.09);
  c.fillStyle = WEINROT;
  c.fillRect(-0.035, -0.42, 0.07, 0.42);
  c.fillRect(-0.22, -0.39, 0.44, 0.035);
  ellipse(c, -0.07, -0.47, 0.07, 0.045);
  ellipse(c, 0.07, -0.47, 0.07, 0.045);
  c.globalAlpha *= 0.5 + 0.5 * Math.sin(t * 6 + s);
  c.fillStyle = '#FFF6DD';
  stern(c, 0.2, -0.5, 0.06);
  c.restore();
}

function zeichneLaterne(c) {
  const glanz = c.createRadialGradient(0, -1.5, 0, 0, -1.5, 0.55);
  glanz.addColorStop(0, 'rgba(232, 203, 130, 0.5)');
  glanz.addColorStop(1, 'rgba(232, 203, 130, 0)');
  c.fillStyle = glanz;
  kreis(c, 0, -1.5, 0.55);
  c.fillStyle = '#2A3550';
  c.fillRect(-0.025, -1.45, 0.05, 1.45);
  rundRechteck(c, -0.09, -1.66, 0.18, 0.05, 0.02);
  c.fillStyle = GOLD_HELL;
  rundRechteck(c, -0.065, -1.61, 0.13, 0.16, 0.03);
}

function zeichneZielbanner(c) {
  c.fillStyle = '#EDE4D3';
  c.fillRect(-1.73, -1.75, 0.06, 1.75);
  c.fillRect(1.67, -1.75, 0.06, 1.75);
  c.fillStyle = WEINROT;
  rundRechteck(c, -1.75, -1.82, 3.5, 0.36, 0.05);
  c.strokeStyle = GOLD;
  c.lineWidth = 0.025;
  c.strokeRect(-1.68, -1.76, 3.36, 0.24);
}

// --- Die Simulation ------------------------------------------------------------------------------

// Ein Rennen ohne Bild. Es läuft in festen Schritten, damit das Ergebnis nicht von der Bildrate
// abhängt. beiEreignis bekommt { art: 'paeckchen' | 'sturz' | 'ziel', t }.
export function neuesRennen(startwert, beiEreignis = () => {}) {
  const r = {
    objekte: erzeugeStrecke(startwert),
    simT: 0,
    s: 0,
    v: 0,
    x: 0,
    spur: 0,
    stolpernBis: -1,
    schutzBis: -1,
    schubBis: -1,
    zielZeit: null,
    paeckchen: 0,
    stuerze: 0,
  };
  let naechstes = 0;

  function schritt(t) {
    const dt = SCHRITT;
    if (r.zielZeit == null) {
      let soll = TEMPO;
      if (t < r.stolpernBis) soll = STOLPER_TEMPO;
      else if (t < r.schubBis) soll = SCHUB_TEMPO;
      if (r.v < soll) r.v = Math.min(soll, r.v + (t < r.schubBis ? SCHUB_BESCHLEUNIGUNG : BESCHLEUNIGUNG) * dt);
      else r.v = Math.max(soll, r.v - BREMSEN * dt);
    } else {
      r.v = Math.max(0, r.v - 4 * dt); // nach dem Ziel austrudeln
    }
    const maxDx = dt / WECHSEL_S;
    r.x += Math.max(-maxDx, Math.min(maxDx, r.spur - r.x));
    r.s += r.v * dt;
    if (r.zielZeit != null) return;

    for (let i = naechstes; i < r.objekte.length; i++) {
      const o = r.objekte[i];
      if (o.s > r.s + TREFFER_TIEFE) break;
      if (o.s < r.s - TREFFER_TIEFE) {
        if (i === naechstes) naechstes++;
        continue;
      }
      if (o.weg != null) continue;
      if (o.art === 'paeckchen') {
        if (Math.abs(o.spur - r.x) >= TREFFER_PAECKCHEN) continue;
        o.weg = t;
        r.paeckchen++;
        r.schubBis = t + SCHUB_S;
        beiEreignis({ art: 'paeckchen', t });
      } else if (Math.abs(o.spur - r.x) < TREFFER_HINDERNIS && t >= r.schutzBis) {
        o.weg = t;
        o.richtung = o.spur === 0 ? (r.x <= 0 ? 1 : -1) : o.spur;
        r.stuerze++;
        r.v = Math.min(r.v, STOLPER_TEMPO);
        r.stolpernBis = t + STOLPERN_S;
        r.schutzBis = t + SCHUTZ_S;
        r.schubBis = -1;
        beiEreignis({ art: 'sturz', t });
      }
    }
    if (r.s >= ZIEL) {
      r.zielZeit = t - (r.s - ZIEL) / Math.max(r.v, 0.001);
      beiEreignis({ art: 'ziel', t });
    }
  }

  // Rechnet bis `ende` (Sekunden seit dem Start), höchstens bis zum Zeitlimit.
  r.bis = (ende) => {
    const grenze = Math.min(ende, LIMIT_S);
    while (r.simT + SCHRITT <= grenze) {
      r.simT += SCHRITT;
      schritt(r.simT);
    }
  };

  r.wechsle = (richtung) => {
    if (r.zielZeit != null || r.simT >= LIMIT_S) return;
    r.spur = Math.max(-1, Math.min(1, r.spur + richtung));
  };

  // Punkte nur für die Reihenfolge: je schneller, desto mehr. Wer nicht ins Ziel kommt, bekommt
  // eine hochgerechnete Zeit und landet damit hinter allen, die es geschafft haben.
  r.ergebnis = () => {
    const imZiel = r.zielZeit != null;
    const wertungS = imZiel ? r.zielZeit : LIMIT_S + Math.max(0, ZIEL - r.s) / TEMPO;
    return {
      punkte: Math.max(0, Math.round((MAX_WERT_S - wertungS) * 10)),
      details: {
        imZiel,
        zeit: imZiel ? Math.round(r.zielZeit * 1000) : null,
        wertung: Math.round(wertungS * 1000),
        paeckchen: r.paeckchen,
        stuerze: r.stuerze,
      },
    };
  };

  return r;
}

// --- Stand der anderen -------------------------------------------------------------------------

// Wo ein Rentier zur Rennzeit t vermutlich ist: ab der letzten Meldung { s, t } mit normalem Tempo,
// ohne Meldung ab dem Start samt Anlaufen. Ins Ziel kommt es erst mit seiner eigenen Meldung.
export function geschaetzteStrecke(meldung, t) {
  const seit = Math.max(0, Math.min(VERSTUMMT_S, t - (meldung ? meldung.t : 0)));
  const anlauf = TEMPO / BESCHLEUNIGUNG;
  let s = TEMPO * seit;
  if (!meldung) s = seit < anlauf ? (BESCHLEUNIGUNG * seit * seit) / 2 : s - (TEMPO * anlauf) / 2;
  return Math.min(ZIEL - 0.5, (meldung ? meldung.s : 0) + s);
}

// Muss ein Handy seinen Stand s jetzt melden?
export function mussMelden(meldung, s, t) {
  const seit = t - (meldung ? meldung.t : 0);
  if (seit >= MELDEN_SPAETESTENS_S) return true;
  return s < ZIEL && seit >= MELDEN_FRUEHESTENS_S && Math.abs(geschaetzteStrecke(meldung, t) - s) > ABWEICHUNG;
}

// --- Das Spiel ---------------------------------------------------------------------------------

export default {
  id: 'rentierrennen',
  name: 'Rentierrennen',
  kurz: 'Auf drei Spuren ins Ziel, Hindernissen ausweichen.',
  anleitung: 'Wische nach links oder rechts, um die Spur zu wechseln. Hindernisse bremsen dich, Päckchen geben einen kurzen Schub. Wer zuerst im Ziel ist, gewinnt. Bei mehreren Runden zählt die Gesamtzeit.',
  verfuegbar: true,
  dauer: LIMIT_S * 1000,
  // Nach dem Zieleinlauf bleibt das Rennen sichtbar, bis alle durch sind.
  zuschauenBisRundenende: true,

  ergebnisText: (e) => (e.details && e.details.imZiel ? zeitText(e.details.zeit) : 'Nicht im Ziel'),
  rundeText: (e) => (e.details && e.details.imZiel ? `+${zeitText(e.details.zeit)}` : 'nicht im Ziel'),
  summeText: (liste) => (liste.length
    ? zeitText(liste.reduce((n, e) => n + ((e.details && e.details.wertung) || MAX_WERT_S * 1000), 0))
    : '–'),

  einbauen(el, { startwert, startAt, runde, live, ich, spieler, gegangen = () => null, fertig }) {
    const flaeche = leinwandEinbauen(el, { breite: B, hoehe: H, label: 'Spielfeld des Rentierrennens' });
    const { leinwand, c } = flaeche;

    const rand = erzeugeRand(startwert);
    const himmel = erzeugeHimmel(startwert);

    // Alle Mitspieler mit Reiter und kleinem Wichtel-Bild für die Fortschrittsleiste.
    const alle = new Map();
    for (const sp of spieler.length ? spieler : [ich]) {
      const bild = new Image();
      bild.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wichtelSvg(aussehenAusStartwert(sp.seed), { groesse: 48, titel: sp.name }))}`;
      alle.set(sp.id, { profil: sp, reiter: reiterAus(sp), bild, meldung: null, anzeige: 0, imZiel: false, zeit: null });
    }
    if (!alle.has(ich.id)) alle.set(ich.id, { profil: ich, reiter: reiterAus(ich), bild: null, meldung: null, anzeige: 0, imZiel: false, zeit: null });
    const meinReiter = alle.get(ich.id).reiter;

    // Was gerade gezeichnet wird: eine Kopie des Simulationsstands, einmal pro Bild aktualisiert.
    let { simT, s, x, spur, stolpernBis, schutzBis, schubBis, zielZeit } = { simT: 0, s: 0, x: 0, spur: 0, stolpernBis: -1, schutzBis: -1, schubBis: -1, zielZeit: null };
    let abgegeben = false;
    let rahmen = 0;
    const effekte = [];

    const rennen = neuesRennen(startwert, (e) => {
      if (e.art === 'paeckchen') effekte.push({ t: e.t, text: 'Schub!', farbe: GOLD_HELL });
      if (e.art === 'sturz') effekte.push({ t: e.t, text: 'Autsch!', farbe: '#E0808E' });
      if (e.art === 'ziel') { senden(); abschliessen(); }
    });
    const objekte = rennen.objekte;

    const zeit = () => (jetzt() - startAt) / 1000;

    // Holt die Simulation bis jetzt auf. Läuft auch, wenn der Bildschirm eine Weile nicht
    // gezeichnet wurde: Das Rentier ist dann ohne Steuerung weitergelaufen.
    function bisJetzt() {
      rennen.bis(zeit());
      if (zeit() >= LIMIT_S) abschliessen();
    }

    function wechsle(richtung) {
      bisJetzt();
      const t = zeit();
      if (t < 0 || t >= LIMIT_S) return;
      rennen.wechsle(richtung);
    }

    // Steuerung: Wischen nach links oder rechts, Tippen auf eine Seite oder Pfeiltasten.
    let zeiger = null;
    function runter(e) {
      e.preventDefault();
      zeiger = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), erledigt: false };
    }
    function bewegen(e) {
      if (!zeiger || zeiger.id !== e.pointerId || zeiger.erledigt) return;
      const dx = e.clientX - zeiger.x;
      const dy = e.clientY - zeiger.y;
      if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) {
        zeiger.erledigt = true;
        wechsle(dx > 0 ? 1 : -1);
      }
    }
    function hoch(e) {
      if (!zeiger || zeiger.id !== e.pointerId) return;
      const z = zeiger;
      zeiger = null;
      if (z.erledigt) return;
      const dx = e.clientX - z.x;
      if (Math.abs(dx) > 24) { wechsle(dx > 0 ? 1 : -1); return; }
      if (Math.abs(dx) < 12 && performance.now() - z.t < 350) {
        const rect = leinwand.getBoundingClientRect();
        wechsle(e.clientX < rect.left + rect.width / 2 ? -1 : 1);
      }
    }
    function taste(e) {
      if (e.key === 'ArrowLeft' || e.key === 'a') { e.preventDefault(); wechsle(-1); }
      if (e.key === 'ArrowRight' || e.key === 'd') { e.preventDefault(); wechsle(1); }
    }

    // Fortschritt an die anderen schicken und ihren empfangen: wenn er von der Vorausrechnung
    // abweicht und sofort im Ziel.
    let gemeldet = null; // was die anderen zuletzt von hier wissen
    function senden() {
      gemeldet = { s: rennen.s, t: rennen.simT };
      live.senden('rennen', {
        spielerId: ich.id,
        runde,
        s: rennen.s,
        t: rennen.simT,
        imZiel: rennen.zielZeit != null,
        zeit: rennen.zielZeit == null ? null : Math.round(rennen.zielZeit * 1000),
      });
    }
    const abhoeren = live.empfangen((nachricht) => {
      if (!nachricht || nachricht.typ !== 'rennen') return;
      const d = nachricht.daten;
      if (!d || d.runde !== runde || d.spielerId === ich.id) return;
      const a = alle.get(d.spielerId);
      if (!a) return;
      a.meldung = { s: Number(d.s) || 0, t: Number(d.t) || 0 };
      a.imZiel = d.imZiel;
      a.zeit = d.zeit;
    });
    const takt = setInterval(() => {
      bisJetzt();
      const t = zeit();
      if (t < 0 || t > LIMIT_S + 1) return;
      if (mussMelden(gemeldet, rennen.s, rennen.simT)) senden();
    }, TAKT_MS);
    // Nach einem Neuladen mitten im Rennen kennen die anderen noch den alten Stand.
    if (zeit() > 1) { bisJetzt(); if (!gemeldet) senden(); }

    // Gibt das Ergebnis genau einmal ab: im Ziel oder wenn die Zeit um ist.
    function abschliessen() {
      if (abgegeben) return;
      abgegeben = true;
      fertig(rennen.ergebnis());
    }
    const endeTimer = setTimeout(bisJetzt, Math.max(0, startAt + LIMIT_S * 1000 - jetzt()) + 150);

    // Wo die anderen gerade sind. Die Anzeige gleitet dorthin, damit nichts springt. Einmal pro Bild.
    function lageVon(a) {
      if (a.profil.id === ich.id) return { s, imZiel: zielZeit != null, zeit: zielZeit == null ? null : zielZeit * 1000 };
      const geschaetzt = a.imZiel ? ZIEL : geschaetzteStrecke(a.meldung, zeit());
      a.anzeige += (geschaetzt - a.anzeige) * 0.15;
      return { s: a.anzeige, imZiel: a.imZiel, zeit: a.zeit };
    }

    // Alle mit ihrer Lage, die Besten zuerst: erst wer im Ziel ist, nach Zeit, dann nach Strecke.
    function reihenfolge() {
      const liste = [...alle.values()]
        .filter((a) => a.profil.id === ich.id || gegangen(a.profil.id) == null)
        .map((a) => ({ a, ...lageVon(a) }));
      liste.sort((p, q) => {
        if (p.imZiel && q.imZiel) return p.zeit - q.zeit;
        if (p.imZiel) return -1;
        if (q.imZiel) return 1;
        return q.s - p.s;
      });
      return liste;
    }

    // --- Bild -----------------------------------------------------------------------------------

    function projiziere(xWelt, d, camX) {
      const k = F / (d + D0);
      return { x: B / 2 + (xWelt - camX) * k, y: HORIZONT + KAM_H * k, k };
    }

    function viereck(x1, x2, d1, d2, camX) {
      const a = projiziere(x1, d1, camX);
      const b = projiziere(x2, d1, camX);
      const e = projiziere(x2, d2, camX);
      const f = projiziere(x1, d2, camX);
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(e.x, e.y);
      c.lineTo(f.x, f.y);
      c.closePath();
      c.fill();
    }

    function nebel(d) {
      return Math.max(0, Math.min(1, (SICHT - d) / 18));
    }

    function zeichneHintergrund(t, camX) {
      const himmelVerlauf = c.createLinearGradient(0, 0, 0, HORIZONT);
      himmelVerlauf.addColorStop(0, NACHT);
      himmelVerlauf.addColorStop(1, '#22335A');
      c.fillStyle = himmelVerlauf;
      c.fillRect(0, 0, B, HORIZONT);
      for (const st of himmel.sterne) {
        c.globalAlpha = st.a;
        c.fillStyle = WEISS;
        kreis(c, st.x, st.y, st.r);
      }
      c.globalAlpha = 1;
      c.fillStyle = GOLD;
      kreis(c, 292, 128, 15);
      c.fillStyle = '#16223D';
      kreis(c, 301, 123, 13.5);

      for (const [farbe, hoehe, wellen, versatz] of [['#1A2745', 26, 0.021, 0.2], ['#22314F', 16, 0.034, 0.5]]) {
        c.fillStyle = farbe;
        c.beginPath();
        c.moveTo(0, HORIZONT + 1);
        for (let px = 0; px <= B; px += 6) {
          const w = px + camX * 30 * versatz;
          c.lineTo(px, HORIZONT - hoehe * (0.55 + 0.45 * Math.sin(w * wellen + versatz * 7)) - 4 * Math.sin(w * wellen * 3.1));
        }
        c.lineTo(B, HORIZONT + 1);
        c.closePath();
        c.fill();
      }

      const boden = c.createLinearGradient(0, HORIZONT, 0, H);
      boden.addColorStop(0, '#3B4A6A');
      boden.addColorStop(1, '#9AA8C2');
      c.fillStyle = boden;
      c.fillRect(0, HORIZONT, B, H - HORIZONT);

      const bahn = c.createLinearGradient(0, HORIZONT, 0, H);
      bahn.addColorStop(0, '#46577B');
      bahn.addColorStop(1, '#B7C3D8');
      c.fillStyle = bahn;
      viereck(-RAND, RAND, SICHT, NAH, camX);

      c.fillStyle = 'rgba(233, 238, 246, 0.75)';
      viereck(-RAND - 0.05, -RAND + 0.03, SICHT, NAH, camX);
      viereck(RAND - 0.03, RAND + 0.05, SICHT, NAH, camX);

      const erster = Math.floor((s + NAH) / 3) * 3;
      for (let w = erster; w < s + SICHT; w += 3) {
        const d1 = Math.max(NAH, w - s);
        const d2 = w + 1.4 - s;
        if (d2 <= NAH) continue;
        c.fillStyle = `rgba(244, 247, 251, ${0.55 * nebel(d1)})`;
        viereck(-0.53, -0.47, Math.min(SICHT, d2), d1, camX);
        viereck(0.47, 0.53, Math.min(SICHT, d2), d1, camX);
      }

      const dZiel = ZIEL - s;
      if (dZiel > NAH && dZiel < SICHT) {
        const felder = 12;
        const breite = (2 * RAND) / felder;
        for (let reihe = 0; reihe < 2; reihe++) {
          for (let i = 0; i < felder; i++) {
            c.fillStyle = (i + reihe) % 2 === 0 ? GOLD : NACHT;
            c.globalAlpha = nebel(dZiel);
            viereck(-RAND + i * breite, -RAND + (i + 1) * breite, Math.max(NAH, dZiel + 0.3 * reihe), Math.max(NAH, dZiel + 0.3 * (reihe + 1)), camX);
          }
        }
        c.globalAlpha = 1;
      }

      const dunst = c.createLinearGradient(0, HORIZONT - 6, 0, HORIZONT + 34);
      dunst.addColorStop(0, 'rgba(34, 51, 90, 0.9)');
      dunst.addColorStop(1, 'rgba(34, 51, 90, 0)');
      c.fillStyle = dunst;
      c.fillRect(0, HORIZONT - 6, B, 40);
    }

    function zeichneWelt(t, camX) {
      const posten = [];
      const bis = s + SICHT;
      for (const o of objekte) {
        if (o.s < s - 2) continue;
        if (o.s > bis) break;
        posten.push({ d: o.s - s, x: o.spur, o });
      }
      for (const deko of rand) {
        if (deko.s < s - 2) continue;
        if (deko.s > bis) break;
        posten.push({ d: deko.s - s, x: deko.x, deko });
      }
      const dZiel = ZIEL - s;
      if (dZiel > NAH && dZiel < SICHT) posten.push({ d: dZiel, x: 0, ziel: true });
      posten.push({ d: 0, x, ich: true });
      posten.sort((p, q) => q.d - p.d);

      for (const p of posten) {
        const pr = projiziere(p.x, p.d, camX);
        if (pr.x < -pr.k * 2 || pr.x > B + pr.k * 2) continue;
        c.save();
        c.translate(pr.x, pr.y);
        c.scale(pr.k, pr.k);
        c.globalAlpha = nebel(p.d);
        if (p.o) {
          const o = p.o;
          if (o.weg != null) {
            const alter = t - o.weg;
            const dauer = o.art === 'paeckchen' ? 0.35 : 0.6;
            if (alter < dauer) {
              const anteil = alter / dauer;
              c.globalAlpha *= 1 - anteil;
              if (o.art === 'paeckchen') {
                c.translate(0, -0.6 * anteil);
                c.scale(1 + anteil, 1 + anteil);
                zeichnePaeckchen(c, t, o.s);
              } else {
                c.translate(o.richtung * alter * 3, -(alter * 2.6 - alter * alter * 3));
                c.rotate(o.richtung * alter * 4);
                if (o.art === 'schneemann') zeichneSchneemann(c);
                else if (o.art === 'eis') zeichneEis(c);
                else zeichneTanne(c);
              }
            }
          } else if (o.art === 'paeckchen') zeichnePaeckchen(c, t, o.s);
          else if (o.art === 'schneemann') zeichneSchneemann(c);
          else if (o.art === 'eis') zeichneEis(c);
          else zeichneTanne(c);
        } else if (p.deko) {
          if (p.deko.art === 'baum') zeichneTanne(c, p.deko.groesse, false);
          else zeichneLaterne(c);
        } else if (p.ziel) {
          zeichneZielbanner(c);
          c.restore();
          c.save();
          c.globalAlpha = nebel(p.d);
          c.fillStyle = GOLD_HELL;
          c.font = `600 ${Math.max(6, pr.k * 0.2)}px Outfit, system-ui, sans-serif`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('ZIEL', pr.x, pr.y - pr.k * 1.64);
        } else if (p.ich) {
          if (t < schubBis) {
            const glanz = c.createRadialGradient(0, -0.6, 0, 0, -0.6, 0.85);
            glanz.addColorStop(0, 'rgba(232, 203, 130, 0.55)');
            glanz.addColorStop(1, 'rgba(232, 203, 130, 0)');
            c.fillStyle = glanz;
            kreis(c, 0, -0.6, 0.85);
          }
          const kipp = t < stolpernBis ? Math.sin(t * 38) * 0.14 : (x - spur) * -0.25;
          if (t < schutzBis && t >= stolpernBis && Math.floor(t * 10) % 2 === 0) c.globalAlpha = 0.45;
          zeichneRentier(c, meinReiter, s * 2.2, kipp);
        }
        c.restore();
      }
    }

    function zeichneSchneefall(t) {
      c.fillStyle = 'rgba(244, 241, 234, 0.7)';
      for (const f of himmel.flocken) {
        const y = ((f.y * H + t * 26 * f.v + s * 5 * f.v) % (H - 90)) + 90;
        const px = (f.x * B + Math.sin(t * 0.8 + f.x * 20) * 8 + B) % B;
        kreis(c, px, y, f.r);
      }
    }

    function zeichneSchubLinien(t) {
      if (t >= schubBis || zielZeit != null) return;
      c.strokeStyle = 'rgba(244, 241, 234, 0.35)';
      c.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const seite = i % 2 === 0 ? -1 : 1;
        const p = ((t * 3 + i * 0.37) % 1);
        const px = B / 2 + seite * (120 + (i % 4) * 14);
        const y = 260 + p * 340;
        c.beginPath();
        c.moveTo(px, y);
        c.lineTo(px + seite * 6, y + 40);
        c.stroke();
      }
    }

    function zeichneAnzeige(t, liste) {
      c.fillStyle = 'rgba(14, 23, 41, 0.72)';
      c.fillRect(0, 0, B, 92);
      const platz = liste.findIndex((p) => p.a.profil.id === ich.id) + 1;
      c.fillStyle = '#F3EEE3';
      c.font = '500 18px Outfit, system-ui, sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.fillText(`Platz ${platz}/${liste.length}`, 16, 32);
      c.textAlign = 'right';
      const laufzeit = zielZeit != null ? zielZeit : Math.max(0, Math.min(t, LIMIT_S));
      c.fillText(zeitText(laufzeit * 1000), B - 16, 32);

      const links = 26;
      const rechts = 318;
      const y = 70;
      c.fillStyle = 'rgba(243, 238, 227, 0.16)';
      rundRechteck(c, links, y - 2, rechts - links, 4, 2);
      c.fillStyle = GOLD;
      rundRechteck(c, links, y - 2, (rechts - links) * Math.min(1, s / ZIEL), 4, 2);
      c.fillStyle = '#EDE4D3';
      c.fillRect(rechts + 12, y - 15, 2, 22);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          c.fillStyle = (i + j) % 2 === 0 ? GOLD : NACHT;
          c.fillRect(rechts + 14 + i * 5, y - 15 + j * 5, 5, 5);
        }
      }
      const reihe = [...liste].sort((p, q) => (p.a.profil.id === ich.id) - (q.a.profil.id === ich.id));
      for (const p of reihe) {
        const px = links + (rechts - links) * Math.min(1, Math.max(0, p.s / ZIEL));
        const meins = p.a.profil.id === ich.id;
        if (meins) {
          c.fillStyle = 'rgba(214, 178, 94, 0.35)';
          kreis(c, px, y - 4, 17);
        }
        if (p.a.bild && p.a.bild.complete && p.a.bild.naturalWidth) {
          c.drawImage(p.a.bild, px - 12, y - 19, 24, 30);
        } else {
          c.fillStyle = p.a.reiter.hut;
          kreis(c, px, y - 4, 7);
        }
      }
    }

    function zeichneHinweise(t, liste) {
      for (let i = effekte.length - 1; i >= 0; i--) {
        const e = effekte[i];
        const alter = t - e.t;
        if (alter > 0.9) { effekte.splice(i, 1); continue; }
        c.globalAlpha = 1 - alter / 0.9;
        c.fillStyle = e.farbe;
        c.font = '600 22px Outfit, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(e.text, B / 2, 370 - alter * 40);
      }
      c.globalAlpha = 1;

      if (t < 1.5) {
        c.globalAlpha = Math.min(1, Math.max(0, (1.5 - t) / 0.6));
        c.fillStyle = GOLD;
        c.font = `600 ${Math.round(46 + t * 10)}px Outfit, system-ui, sans-serif`;
        c.textAlign = 'center';
        c.fillText('Los!', B / 2, 300);
        c.globalAlpha = 1;
      }
      if (t < 4 && zielZeit == null) {
        c.globalAlpha = Math.min(1, Math.max(0, (4 - t) / 1));
        c.fillStyle = 'rgba(14, 23, 41, 0.55)';
        rundRechteck(c, B / 2 - 92, H - 44, 184, 30, 15);
        c.fillStyle = '#F3EEE3';
        c.font = '500 14px Outfit, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText('←  Wischen zum Ausweichen  →', B / 2, H - 24);
        c.globalAlpha = 1;
      }

      if (zielZeit != null || t >= LIMIT_S) {
        const imZiel = zielZeit != null;
        const platz = liste.findIndex((p) => p.a.profil.id === ich.id) + 1;
        const offen = liste.filter((p) => !p.imZiel).length;
        c.fillStyle = 'rgba(14, 23, 41, 0.8)';
        rundRechteck(c, 40, 196, B - 80, 150, 18);
        c.textAlign = 'center';
        c.fillStyle = GOLD;
        c.font = '600 32px Outfit, system-ui, sans-serif';
        c.fillText(imZiel ? 'Im Ziel!' : 'Zeit um!', B / 2, 242);
        c.fillStyle = '#F3EEE3';
        c.font = '500 20px Outfit, system-ui, sans-serif';
        c.fillText(imZiel ? `${zeitText(zielZeit * 1000)} · Platz ${platz}` : 'Nicht ins Ziel geschafft', B / 2, 278);
        c.fillStyle = '#A9B3C6';
        c.font = '400 15px Outfit, system-ui, sans-serif';
        c.fillText(offen > 0 && t < LIMIT_S ? `Noch ${offen} unterwegs` : 'Gleich gibt es den Stand', B / 2, 316);
      }
    }

    function zeichne() {
      bisJetzt();
      ({ simT, s, x, spur, stolpernBis, schutzBis, schubBis, zielZeit } = rennen);
      const t = Math.max(0, simT);
      const camX = x * 0.35;
      const liste = reihenfolge();
      zeichneHintergrund(t, camX);
      zeichneWelt(t, camX);
      zeichneSchneefall(Math.max(0, zeit()));
      zeichneSchubLinien(t);
      zeichneAnzeige(Math.max(0, zeit()), liste);
      zeichneHinweise(Math.max(0, zeit()), liste);
      rahmen = requestAnimationFrame(zeichne);
    }

    leinwand.addEventListener('pointerdown', runter);
    leinwand.addEventListener('pointermove', bewegen);
    leinwand.addEventListener('pointerup', hoch);
    leinwand.addEventListener('pointercancel', hoch);
    window.addEventListener('keydown', taste);
    rahmen = requestAnimationFrame(zeichne);

    return () => {
      cancelAnimationFrame(rahmen);
      clearTimeout(endeTimer);
      clearInterval(takt);
      abhoeren();
      flaeche.abbauen();
      leinwand.removeEventListener('pointerdown', runter);
      leinwand.removeEventListener('pointermove', bewegen);
      leinwand.removeEventListener('pointerup', hoch);
      leinwand.removeEventListener('pointercancel', hoch);
      window.removeEventListener('keydown', taste);
    };
  },
};
