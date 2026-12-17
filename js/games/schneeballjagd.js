// Grinch-Schneeballjagd: Grinche tauchen hinter Schneehügeln auf, man trifft sie per Tippen.
// Alle bekommen dieselbe Abfolge, weil sie aus dem Startwert der Runde erzeugt wird.

import { mulberry32 } from '../rng.js';
import { leinwandEinbauen } from './leinwand.js';
import { jetzt } from '../uhr.js';

const B = 360; // logische Breite
const H = 600; // logische Höhe
const DAUER_S = 35;
const FLUGZEIT = 0.2;
const NACHLADEN = 0.15;
const AUF_AB = 0.18;

// Punkte: Treffer 10 plus bis zu 5 fürs Tempo, goldener Grinch dreifach, Fehlwurf minus 2.
// Wer Weihnachtsmann oder Wichtel trifft, verliert 20 Punkte. Unter 0 geht es nicht.
const PUNKTE_TREFFER = 10;
const PUNKTE_TEMPO = 5;
const FAKTOR_GOLDEN = 3;
const PUNKTE_FEHLWURF = -2;
const PUNKTE_FREUND = -20;

// Kombo: Treffer in Folge. Ab dem 4. zählt jeder Treffer doppelt, ab dem 8. dreifach.
// Fehlwurf, Treffer auf einen Freund und ein Schneeball ins Gesicht beenden die Kombo.
const KOMBO_STUFEN = [8, 4];

// Werfer: ein Grinch mit Schneeball. Wer ihn nicht rechtzeitig trifft, wird eingeschneit.
const WURF_FLUG = 0.45; // so lange fliegt sein Schneeball auf den Bildschirm zu
const EINGEFROREN = 1.5; // so lange geht danach nichts

const ANTEIL_FREUND = 0.14;
const ANTEIL_WERFER = 0.13;
const MUETZEN = ['#A33A4A', '#3E7A5C', '#6F8FBF'];

const REIHEN = [
  { boden: 300, massstab: 0.78, farbe: '#5D6F95' },
  { boden: 410, massstab: 0.92, farbe: '#9FAECA' },
  { boden: 530, massstab: 1.08, farbe: '#E3E8F0' },
];

function huegelY(reihe, x) {
  return REIHEN[reihe].boden - 14 + 9 * Math.sin(x / 47 + reihe * 2.1) + 6 * Math.sin(x / 21 + reihe * 0.7);
}

// Erzeugt alle Figuren der Runde. Arten: grinch, werfer (Grinch mit Schneeball),
// weihnachtsmann und wichtel (beide nicht treffen).
function erzeugeFiguren(startwert) {
  const rnd = mulberry32(startwert);
  const liste = [];
  let t = 0.7;
  let letzterWerfer = -10;
  while (t < DAUER_S - 1.6) {
    const anteil = t / DAUER_S;
    let sichtbar = 2.5 - 1.1 * anteil + rnd() * 0.4;
    const reihe = Math.floor(rnd() * REIHEN.length);
    let x = 45 + rnd() * 270;
    for (let versuch = 0; versuch < 6; versuch++) {
      const stoert = liste.some((g) => g.reihe === reihe && g.t1 > t && Math.abs(g.x - x) < 70);
      if (!stoert) break;
      x = 45 + rnd() * 270;
    }
    const wurf = rnd();
    let art = 'grinch';
    if (wurf < ANTEIL_FREUND && t > 2) {
      art = rnd() < 0.5 ? 'weihnachtsmann' : 'wichtel';
      sichtbar += 0.3;
    } else if (wurf < ANTEIL_FREUND + ANTEIL_WERFER && t > 3 && t < DAUER_S - 4 && t - letzterWerfer > 3.5) {
      art = 'werfer';
      letzterWerfer = t;
    }
    const figur = { art, t0: t, t1: t + sichtbar, reihe, x, golden: false, getroffenBei: null };
    if (art === 'grinch') figur.golden = rnd() < 0.09;
    if (art === 'wichtel') figur.muetze = MUETZEN[Math.floor(rnd() * MUETZEN.length)];
    if (art === 'werfer') {
      figur.wurfBei = t + 1.7 - 0.4 * anteil; // dann ist der Ring leer
      figur.t1 = figur.wurfBei + FLUGZEIT + 0.5;
      figur.ziel = { x: 90 + rnd() * 180, y: 220 + rnd() * 160 };
      figur.flecken = Array.from({ length: 9 }, () => ({ w: rnd() * Math.PI * 2, d: 0.35 + rnd() * 0.75, r: 0.18 + rnd() * 0.22 }));
    }
    liste.push(figur);
    t += 0.45 + rnd() * (1.0 - 0.45 * anteil);
  }
  return liste;
}

function komboFaktor(kombo) {
  if (kombo >= KOMBO_STUFEN[0]) return 3;
  if (kombo >= KOMBO_STUFEN[1]) return 2;
  return 1;
}

function erzeugeSterne(startwert) {
  const rnd = mulberry32(startwert ^ 0x9e3779b9);
  return Array.from({ length: 26 }, () => ({ x: rnd() * B, y: 60 + rnd() * 210, r: 0.6 + rnd() * 1.1, a: 0.2 + rnd() * 0.5 }));
}

function sanft(x) {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
}

// Wie weit ein Grinch gerade aufgetaucht ist (0 bis 1).
function aufgetaucht(g, t) {
  if (t < g.t0) return 0;
  if (g.getroffenBei != null) {
    const ab = g.getroffenBei + 0.3;
    return t < ab ? 1 : 1 - sanft((t - ab) / AUF_AB);
  }
  if (t > g.t1) return 0;
  return Math.min(sanft((t - g.t0) / AUF_AB), sanft((g.t1 - t) / AUF_AB));
}

function grinchLage(g, t) {
  const r = 24 * REIHEN[g.reihe].massstab;
  const oben = huegelY(g.reihe, g.x);
  const versteckt = oben + r + 6;
  const sichtbar = oben - r * 0.75;
  const a = aufgetaucht(g, t);
  return { x: g.x, y: versteckt + (sichtbar - versteckt) * a, r, a };
}

function zeichneGrinch(c, x, y, r, golden, getroffen) {
  const fell = golden ? '#D6B25E' : '#7FB04E';
  const dunkel = golden ? '#A8873A' : '#4E7A2E';
  const linie = golden ? '#5C4716' : '#26401A';

  c.fillStyle = dunkel;
  c.beginPath();
  c.moveTo(x - r * 0.4, y - r * 0.75);
  c.quadraticCurveTo(x - r * 0.2, y - r * 1.45, x + r * 0.1, y - r * 0.85);
  c.quadraticCurveTo(x + r * 0.35, y - r * 1.35, x + r * 0.5, y - r * 0.68);
  c.closePath();
  c.fill();

  c.fillStyle = fell;
  c.beginPath();
  c.ellipse(x, y, r, r * 0.95, 0, 0, Math.PI * 2);
  c.fill();

  c.lineCap = 'round';
  if (getroffen) {
    c.strokeStyle = linie;
    c.lineWidth = r * 0.09;
    for (const s of [-1, 1]) {
      const ax = x + s * r * 0.36;
      const ay = y - r * 0.12;
      const d = r * 0.13;
      c.beginPath();
      c.moveTo(ax - d, ay - d); c.lineTo(ax + d, ay + d);
      c.moveTo(ax + d, ay - d); c.lineTo(ax - d, ay + d);
      c.stroke();
    }
  } else {
    for (const s of [-1, 1]) {
      c.fillStyle = '#F4F1EA';
      c.beginPath();
      c.ellipse(x + s * r * 0.36, y - r * 0.1, r * 0.24, r * 0.2, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#1B1D26';
      c.beginPath();
      c.arc(x + s * r * 0.3, y - r * 0.08, r * 0.1, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = linie;
      c.lineWidth = r * 0.12;
      c.beginPath();
      c.moveTo(x + s * r * 0.64, y - r * 0.44);
      c.lineTo(x + s * r * 0.14, y - r * 0.26);
      c.stroke();
    }
  }

  c.strokeStyle = linie;
  c.lineWidth = r * 0.09;
  c.beginPath();
  c.moveTo(x - r * 0.42, y + r * 0.32);
  c.quadraticCurveTo(x + r * 0.02, y + r * 0.62, x + r * 0.5, y + r * 0.2);
  c.stroke();

  if (getroffen) {
    c.fillStyle = '#F4F1EA';
    for (const [dx, dy, rr] of [[0, -0.05, 0.42], [-0.32, 0.12, 0.2], [0.3, -0.25, 0.18], [0.12, 0.28, 0.16]]) {
      c.beginPath();
      c.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
      c.fill();
    }
  }
}

function zeichneSchneeAufGesicht(c, x, y, r) {
  c.fillStyle = '#F4F1EA';
  for (const [dx, dy, rr] of [[0, -0.05, 0.42], [-0.32, 0.12, 0.2], [0.3, -0.25, 0.18], [0.12, 0.28, 0.16]]) {
    c.beginPath();
    c.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
    c.fill();
  }
}

function zeichneZugekniffen(c, x, y, r, farbe) {
  c.strokeStyle = farbe;
  c.lineWidth = r * 0.09;
  c.lineCap = 'round';
  for (const s of [-1, 1]) {
    const ax = x + s * r * 0.34;
    const ay = y - r * 0.1;
    c.beginPath();
    c.moveTo(ax - s * r * 0.12, ay - r * 0.1);
    c.lineTo(ax + s * r * 0.08, ay);
    c.lineTo(ax - s * r * 0.12, ay + r * 0.1);
    c.stroke();
  }
}

function zeichneWeihnachtsmann(c, x, y, r, getroffen) {
  // Mütze, nach rechts umgeknickt, mit Bommel
  c.fillStyle = '#B83A46';
  c.beginPath();
  c.moveTo(x - r * 0.82, y - r * 0.5);
  c.quadraticCurveTo(x - r * 0.2, y - r * 1.75, x + r * 0.75, y - r * 1.25);
  c.quadraticCurveTo(x + r * 0.5, y - r * 0.95, x + r * 0.82, y - r * 0.5);
  c.closePath();
  c.fill();
  c.fillStyle = '#F4F1EA';
  c.beginPath();
  c.arc(x + r * 0.82, y - r * 1.2, r * 0.2, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = '#F3D5C0';
  c.beginPath();
  c.ellipse(x, y, r * 0.86, r * 0.9, 0, 0, Math.PI * 2);
  c.fill();

  // Bart und Schnurrbart
  c.fillStyle = '#F4F1EA';
  c.beginPath();
  c.moveTo(x - r * 0.86, y);
  c.quadraticCurveTo(x - r * 0.9, y + r * 1.1, x, y + r * 1.25);
  c.quadraticCurveTo(x + r * 0.9, y + r * 1.1, x + r * 0.86, y);
  c.quadraticCurveTo(x, y + r * 0.35, x - r * 0.86, y);
  c.fill();
  c.beginPath();
  c.ellipse(x - r * 0.2, y + r * 0.22, r * 0.24, r * 0.12, -0.2, 0, Math.PI * 2);
  c.ellipse(x + r * 0.2, y + r * 0.22, r * 0.24, r * 0.12, 0.2, 0, Math.PI * 2);
  c.fill();

  // Krempe
  c.beginPath();
  c.ellipse(x, y - r * 0.55, r * 0.95, r * 0.2, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = '#E6A391';
  c.beginPath();
  c.arc(x, y + r * 0.08, r * 0.13, 0, Math.PI * 2);
  c.fill();

  if (getroffen) {
    zeichneZugekniffen(c, x, y, r, '#1B1D26');
    zeichneSchneeAufGesicht(c, x, y - r * 0.05, r * 0.8);
  } else {
    c.fillStyle = '#1B1D26';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(x + s * r * 0.32, y - r * 0.15, r * 0.09, 0, Math.PI * 2);
      c.fill();
    }
  }
}

function zeichneWichtelFigur(c, x, y, r, muetze, getroffen) {
  // spitze Ohren
  c.fillStyle = '#E2B08E';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(x + s * r * 0.7, y - r * 0.15);
    c.lineTo(x + s * r * 1.15, y - r * 0.4);
    c.lineTo(x + s * r * 0.75, y + r * 0.2);
    c.closePath();
    c.fill();
  }
  c.beginPath();
  c.ellipse(x, y, r * 0.8, r * 0.85, 0, 0, Math.PI * 2);
  c.fill();

  // spitze Mütze mit goldenem Bommel
  c.fillStyle = muetze;
  c.beginPath();
  c.moveTo(x - r * 0.85, y - r * 0.35);
  c.quadraticCurveTo(x - r * 0.3, y - r * 1.2, x + r * 0.1, y - r * 1.9);
  c.quadraticCurveTo(x + r * 0.45, y - r * 1.0, x + r * 0.85, y - r * 0.35);
  c.closePath();
  c.fill();
  c.fillStyle = '#D6B25E';
  c.beginPath();
  c.arc(x + r * 0.1, y - r * 1.9, r * 0.17, 0, Math.PI * 2);
  c.fill();
  c.fillRect(x - r * 0.88, y - r * 0.48, r * 1.76, r * 0.2);

  c.fillStyle = 'rgba(204, 135, 109, 0.55)';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(x + s * r * 0.45, y + r * 0.22, r * 0.14, 0, Math.PI * 2);
    c.fill();
  }

  if (getroffen) {
    zeichneZugekniffen(c, x, y, r, '#1B1D26');
    zeichneSchneeAufGesicht(c, x, y, r * 0.75);
    return;
  }
  c.fillStyle = '#1B1D26';
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(x + s * r * 0.28, y - r * 0.05, r * 0.09, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = '#7A4A36';
  c.lineWidth = r * 0.08;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(x, y + r * 0.18, r * 0.25, 0.2, Math.PI - 0.2);
  c.stroke();
}

// Der Schneeball über dem Kopf des Werfers, mit Ring, der die verbleibende Zeit zeigt.
function zeichneWurfball(c, x, y, r, rest, gesamt) {
  const wackeln = rest < 0.5 ? Math.sin(rest * 60) * r * 0.08 : 0;
  const bx = x + r * 1.0 + wackeln;
  const by = y - r * 1.15;
  c.strokeStyle = '#4E7A2E';
  c.lineWidth = r * 0.22;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x + r * 0.7, y + r * 0.1);
  c.quadraticCurveTo(x + r * 1.15, y - r * 0.3, bx, by + r * 0.2);
  c.stroke();
  c.fillStyle = '#F4F1EA';
  c.beginPath();
  c.arc(bx, by, r * 0.46, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = r * 0.16;
  c.strokeStyle = 'rgba(14, 23, 41, 0.45)';
  c.beginPath();
  c.arc(bx, by, r * 0.74, 0, Math.PI * 2);
  c.stroke();
  if (rest > 0) {
    c.strokeStyle = '#F06A7E';
    c.beginPath();
    c.arc(bx, by, r * 0.74, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, rest / gesamt));
    c.stroke();
  }
}

function zeichneHuegel(c, reihe) {
  c.fillStyle = REIHEN[reihe].farbe;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= B; x += 6) c.lineTo(x, huegelY(reihe, x));
  c.lineTo(B, H);
  c.closePath();
  c.fill();
}

function zeichneStern(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const w = (i * Math.PI) / 4;
    const k = i % 2 === 0 ? r : r * 0.35;
    c.lineTo(x + k * Math.cos(w), y + k * Math.sin(w));
  }
  c.closePath();
  c.fill();
}

export default {
  id: 'schneeballjagd',
  name: 'Grinch-Schneeballjagd',
  kurz: 'Wirf die Grinche mit Schneebällen ab.',
  anleitung: 'Tippe die Grinche ab, bevor sie abtauchen. Treffer in Folge geben eine Kombo. '
    + 'Hat ein Grinch einen Schneeball, triff ihn schnell, sonst wirst du eingeschneit. '
    + 'Weihnachtsmann und Wichtel nicht treffen!',
  verfuegbar: true,
  dauer: DAUER_S * 1000,

  ergebnisText: (e) => `${e.punkte} Punkte`,
  rundeText: (e) => `+${e.punkte}`,
  summeText: (liste) => `${liste.reduce((n, e) => n + e.punkte, 0)} Punkte`,

  einbauen(el, { startwert, startAt, fertig }) {
    const flaeche = leinwandEinbauen(el, { breite: B, hoehe: H, label: 'Spielfeld der Schneeballjagd' });
    const { leinwand, c } = flaeche;

    const figuren = erzeugeFiguren(startwert);
    const sterne = erzeugeSterne(startwert);
    const baelle = [];
    const texte = [];
    const wuerfe = []; // Schneebälle der Werfer, die auf den Bildschirm zufliegen
    let punkte = 0;
    let treffer = 0;
    let fehlwuerfe = 0;
    let goldene = 0;
    let kombo = 0;
    let besteKombo = 0;
    let eingeschneit = 0;
    let freunde = 0;
    let letzterWurf = -1;
    let abgegeben = false;
    let rahmen = 0;

    const zeit = () => (jetzt() - startAt) / 1000;
    const eingefroren = (t) => wuerfe.some((w) => t >= w.aufprall && t < w.aufprall + EINGEFROREN);

    function werfen(e) {
      e.preventDefault();
      const t = zeit();
      if (t < 0 || t >= DAUER_S || t - letzterWurf < NACHLADEN || eingefroren(t)) return;
      letzterWurf = t;
      const { x, y } = flaeche.punkt(e);
      baelle.push({ x, y, t });
    }

    function komboVerlieren(t) {
      if (kombo >= KOMBO_STUFEN[1]) texte.push({ x: B / 2, y: 130, t, text: 'Kombo weg', farbe: '#E0808E', gross: true });
      kombo = 0;
    }

    function landen(ball) {
      if (abgegeben) return;
      const t = ball.t + FLUGZEIT;
      for (let reihe = REIHEN.length - 1; reihe >= 0; reihe--) {
        for (const g of figuren) {
          if (g.reihe !== reihe || g.getroffenBei != null) continue;
          const lage = grinchLage(g, t);
          if (lage.a < 0.5) continue;
          if (Math.hypot(ball.x - lage.x, ball.y - lage.y) > lage.r * 1.25) continue;
          g.getroffenBei = t;
          if (g.art === 'weihnachtsmann' || g.art === 'wichtel') {
            freunde++;
            komboVerlieren(t);
            punkte = Math.max(0, punkte + PUNKTE_FREUND);
            texte.push({ x: lage.x, y: lage.y - lage.r * 1.2, t, text: `Autsch! ${PUNKTE_FREUND}`, farbe: '#E0808E' });
            return;
          }
          kombo++;
          besteKombo = Math.max(besteKombo, kombo);
          const ende = g.art === 'werfer' ? g.wurfBei : g.t1;
          const tempo = Math.max(0, Math.min(1, 1 - (t - g.t0) / (ende - g.t0)));
          const faktor = (g.golden ? FAKTOR_GOLDEN : 1) * komboFaktor(kombo);
          const plus = (PUNKTE_TREFFER + Math.round(PUNKTE_TEMPO * tempo)) * faktor;
          punkte += plus;
          treffer++;
          if (g.golden) goldene++;
          texte.push({ x: lage.x, y: lage.y - lage.r, t, text: `+${plus}`, farbe: g.golden ? '#E8CB82' : '#F3EEE3' });
          if (komboFaktor(kombo) > komboFaktor(kombo - 1)) {
            texte.push({ x: B / 2, y: 130, t, text: `Kombo ×${komboFaktor(kombo)}!`, farbe: '#D6B25E', gross: true });
          }
          return;
        }
        if (ball.y > huegelY(reihe, ball.x)) break; // vom Hügel davor verdeckt
      }
      fehlwuerfe++;
      komboVerlieren(t);
      punkte = Math.max(0, punkte + PUNKTE_FEHLWURF);
      texte.push({ x: ball.x, y: ball.y, t, text: `${PUNKTE_FEHLWURF}`, farbe: '#E0808E', patsch: true });
    }

    // Ein Werfer, der bis zum Ende seines Rings nicht getroffen wurde, wirft.
    function werferPruefen(t) {
      for (const g of figuren) {
        if (g.art !== 'werfer' || g.entschieden) continue;
        const abwurf = g.wurfBei + FLUGZEIT;
        if (t < abwurf) continue;
        g.entschieden = true;
        if (g.getroffenBei != null && g.getroffenBei <= abwurf) continue;
        wuerfe.push({ g, start: abwurf, aufprall: abwurf + WURF_FLUG, angekommen: false });
      }
      for (const w of wuerfe) {
        if (w.angekommen || t < w.aufprall || abgegeben) continue;
        w.angekommen = true;
        eingeschneit++;
        komboVerlieren(w.aufprall);
      }
    }

    function zeichneFigur(g, t) {
      const lage = grinchLage(g, t);
      if (lage.a <= 0) return;
      const getroffen = g.getroffenBei != null && t >= g.getroffenBei;
      if (g.art === 'weihnachtsmann') {
        zeichneWeihnachtsmann(c, lage.x, lage.y, lage.r, getroffen);
        return;
      }
      if (g.art === 'wichtel') {
        zeichneWichtelFigur(c, lage.x, lage.y, lage.r, g.muetze, getroffen);
        return;
      }
      zeichneGrinch(c, lage.x, lage.y, lage.r, g.golden, getroffen);
      if (g.golden && !getroffen) {
        c.fillStyle = '#F4E3B5';
        zeichneStern(c, lage.x + lage.r * 0.95, lage.y - lage.r * 0.9, lage.r * 0.32);
      }
      if (g.art === 'werfer' && !getroffen && t < g.wurfBei + FLUGZEIT) {
        zeichneWurfball(c, lage.x, lage.y, lage.r, g.wurfBei - t, g.wurfBei - g.t0);
      }
    }

    function zeichneWuerfe(t) {
      for (const w of wuerfe) {
        if (t < w.start || t >= w.aufprall) continue;
        const p = (t - w.start) / WURF_FLUG;
        const von = grinchLage(w.g, w.start);
        const k = p * p;
        const x = von.x + von.r + (w.g.ziel.x - von.x - von.r) * k;
        const y = von.y - von.r * 1.15 + (w.g.ziel.y - von.y + von.r * 1.15) * k - Math.sin(p * Math.PI) * 50;
        c.fillStyle = '#F4F1EA';
        c.strokeStyle = 'rgba(14, 23, 41, 0.3)';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, von.r * 0.46 + 80 * k, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    }

    function zeichneSchnee(t) {
      for (const w of wuerfe) {
        const alter = t - w.aufprall;
        if (alter < 0 || alter >= EINGEFROREN) continue;
        const deckung = alter > EINGEFROREN - 0.35 ? (EINGEFROREN - alter) / 0.35 : 1;
        const { x, y } = w.g.ziel;
        c.globalAlpha = 0.3 * deckung;
        c.fillStyle = '#C9DBF2';
        c.fillRect(0, 0, B, H);
        c.globalAlpha = 0.96 * deckung;
        c.fillStyle = '#F4F1EA';
        c.beginPath();
        c.arc(x, y, 92, 0, Math.PI * 2);
        c.fill();
        for (const f of w.g.flecken) {
          c.beginPath();
          c.arc(x + Math.cos(f.w) * 130 * f.d, y + Math.sin(f.w) * 120 * f.d, 130 * f.r, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#0E1729';
        c.textAlign = 'center';
        c.font = '600 26px Outfit, system-ui, sans-serif';
        c.fillText('Eingeschneit!', x, y + 4);
        c.font = '400 15px Outfit, system-ui, sans-serif';
        c.fillText('Kurz warten …', x, y + 28);
        c.globalAlpha = 1;
      }
    }

    function zeichne() {
      const t = zeit();

      c.fillStyle = '#0E1729';
      c.fillRect(0, 0, B, H);
      for (const s of sterne) {
        c.globalAlpha = s.a;
        c.fillStyle = '#F3EEE3';
        c.beginPath();
        c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
      c.fillStyle = '#D6B25E';
      c.beginPath();
      c.arc(300, 110, 20, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#0E1729';
      c.beginPath();
      c.arc(310, 104, 18, 0, Math.PI * 2);
      c.fill();

      for (let reihe = 0; reihe < REIHEN.length; reihe++) {
        for (const g of figuren) {
          if (g.reihe === reihe) zeichneFigur(g, t);
        }
        zeichneHuegel(c, reihe);
      }

      for (let i = baelle.length - 1; i >= 0; i--) {
        const ball = baelle[i];
        const p = (t - ball.t) / FLUGZEIT;
        if (p >= 1) {
          landen(ball);
          baelle.splice(i, 1);
          continue;
        }
        const bx = B / 2 + (ball.x - B / 2) * p;
        const by = H - 10 + (ball.y - (H - 10)) * p - Math.sin(p * Math.PI) * 60;
        c.fillStyle = '#F4F1EA';
        c.strokeStyle = 'rgba(14, 23, 41, 0.25)';
        c.lineWidth = 1;
        c.beginPath();
        c.arc(bx, by, 11 - 5 * p, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }

      werferPruefen(t);
      zeichneWuerfe(t);

      for (let i = texte.length - 1; i >= 0; i--) {
        const tx = texte[i];
        const alter = t - tx.t;
        if (alter > 0.9) { texte.splice(i, 1); continue; }
        if (tx.patsch && alter < 0.3) {
          c.globalAlpha = 1 - alter / 0.3;
          c.fillStyle = '#F4F1EA';
          for (let k = 0; k < 6; k++) {
            const w = (k * Math.PI) / 3;
            c.beginPath();
            c.arc(tx.x + Math.cos(w) * 10 * (0.5 + alter * 3), tx.y + Math.sin(w) * 10 * (0.5 + alter * 3), 3, 0, Math.PI * 2);
            c.fill();
          }
        }
        c.globalAlpha = 1 - alter / 0.9;
        c.font = tx.gross ? '600 26px Outfit, system-ui, sans-serif' : '600 20px Outfit, system-ui, sans-serif';
        c.textAlign = 'center';
        const textX = Math.min(B - 50, Math.max(50, tx.x));
        c.shadowColor = 'rgba(14, 23, 41, 0.9)';
        c.shadowBlur = 6;
        c.fillStyle = tx.farbe;
        c.fillText(tx.text, textX, tx.y - alter * 40);
        c.shadowBlur = 0;
      }
      c.globalAlpha = 1;

      zeichneSchnee(t);

      const rest = Math.max(0, DAUER_S - Math.max(0, t));
      c.fillStyle = 'rgba(14, 23, 41, 0.7)';
      c.fillRect(0, 0, B, 52);
      c.fillStyle = '#F3EEE3';
      c.font = '500 18px Outfit, system-ui, sans-serif';
      c.textAlign = 'left';
      c.fillText(`${punkte} Punkte`, 16, 32);
      c.textAlign = 'right';
      c.fillText(`0:${String(Math.ceil(rest)).padStart(2, '0')}`, B - 16, 32);
      if (kombo >= 2) {
        const f = komboFaktor(kombo);
        c.textAlign = 'center';
        c.fillStyle = f > 1 ? '#D6B25E' : 'rgba(243, 238, 227, 0.7)';
        c.font = f > 1 ? '600 17px Outfit, system-ui, sans-serif' : '500 15px Outfit, system-ui, sans-serif';
        c.fillText(f > 1 ? `Kombo ${kombo} · ×${f}` : `Kombo ${kombo}`, B / 2, 78);
      }
      c.fillStyle = 'rgba(243, 238, 227, 0.12)';
      c.fillRect(0, 50, B, 2);
      c.fillStyle = '#D6B25E';
      c.fillRect(0, 50, B * (rest / DAUER_S), 2);

      if (t >= DAUER_S) {
        c.fillStyle = 'rgba(14, 23, 41, 0.78)';
        c.fillRect(0, 0, B, H);
        c.textAlign = 'center';
        c.fillStyle = '#D6B25E';
        c.font = '600 34px Outfit, system-ui, sans-serif';
        c.fillText('Zeit um!', B / 2, H / 2 - 20);
        c.fillStyle = '#F3EEE3';
        c.font = '400 20px Outfit, system-ui, sans-serif';
        c.fillText(`${punkte} Punkte · ${treffer} Treffer`, B / 2, H / 2 + 18);
        c.font = '400 16px Outfit, system-ui, sans-serif';
        c.fillStyle = 'rgba(243, 238, 227, 0.75)';
        c.fillText(`Beste Kombo ${besteKombo}`, B / 2, H / 2 + 46);
        abschliessen();
      }

      rahmen = requestAnimationFrame(zeichne);
    }

    // Gibt das Ergebnis genau einmal ab. Der Timer greift auch, wenn der Bildschirm nicht
    // gezeichnet wird, etwa weil das Handy kurz gesperrt war.
    function abschliessen() {
      if (abgegeben) return;
      abgegeben = true;
      fertig({ punkte, details: { treffer, fehlwuerfe, goldene, besteKombo, eingeschneit, freunde } });
    }
    const endeTimer = setTimeout(abschliessen, Math.max(0, startAt + DAUER_S * 1000 - jetzt()) + 150);

    leinwand.addEventListener('pointerdown', werfen);
    rahmen = requestAnimationFrame(zeichne);

    return () => {
      cancelAnimationFrame(rahmen);
      clearTimeout(endeTimer);
      flaeche.abbauen();
      leinwand.removeEventListener('pointerdown', werfen);
    };
  },
};
