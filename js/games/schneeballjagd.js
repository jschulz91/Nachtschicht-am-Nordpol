// Grinch-Schneeballjagd: Grinche tauchen hinter Schneehügeln auf, man trifft sie per Tippen.
// Alle bekommen dieselbe Abfolge, weil sie aus dem Startwert der Runde erzeugt wird.

import { mulberry32 } from '../rng.js';

const B = 360; // logische Breite
const H = 600; // logische Höhe
const DAUER_S = 35;
const FLUGZEIT = 0.2;
const NACHLADEN = 0.15;
const AUF_AB = 0.18;

// Punkte (Vorschlag aus dem Konzept): Treffer 10 plus bis zu 5 fürs Tempo, goldener Grinch dreifach,
// Fehlwurf minus 2. Unter 0 geht es nicht.
const PUNKTE_TREFFER = 10;
const PUNKTE_TEMPO = 5;
const FAKTOR_GOLDEN = 3;
const PUNKTE_FEHLWURF = -2;

const REIHEN = [
  { boden: 300, massstab: 0.78, farbe: '#5D6F95' },
  { boden: 410, massstab: 0.92, farbe: '#9FAECA' },
  { boden: 530, massstab: 1.08, farbe: '#E3E8F0' },
];

function huegelY(reihe, x) {
  return REIHEN[reihe].boden - 14 + 9 * Math.sin(x / 47 + reihe * 2.1) + 6 * Math.sin(x / 21 + reihe * 0.7);
}

function erzeugeGrinche(startwert) {
  const rnd = mulberry32(startwert);
  const liste = [];
  let t = 0.7;
  while (t < DAUER_S - 1.6) {
    const anteil = t / DAUER_S;
    const sichtbar = 2.5 - 1.1 * anteil + rnd() * 0.4;
    const reihe = Math.floor(rnd() * REIHEN.length);
    let x = 45 + rnd() * 270;
    for (let versuch = 0; versuch < 6; versuch++) {
      const stoert = liste.some((g) => g.reihe === reihe && g.t1 > t && Math.abs(g.x - x) < 70);
      if (!stoert) break;
      x = 45 + rnd() * 270;
    }
    liste.push({ t0: t, t1: t + sichtbar, reihe, x, golden: rnd() < 0.09, getroffenBei: null });
    t += 0.5 + rnd() * (1.05 - 0.45 * anteil);
  }
  return liste;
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
  anleitung: 'Tippe auf die Grinche, bevor sie abtauchen. Je schneller, desto mehr Punkte. Goldene zählen dreifach, Fehlwürfe kosten 2 Punkte.',
  verfuegbar: true,
  dauer: DAUER_S * 1000,

  einbauen(el, { startwert, startAt, fertig }) {
    const leinwand = document.createElement('canvas');
    leinwand.setAttribute('aria-label', 'Spielfeld der Schneeballjagd');
    el.append(leinwand);
    const c = leinwand.getContext('2d');

    const grinche = erzeugeGrinche(startwert);
    const sterne = erzeugeSterne(startwert);
    const baelle = [];
    const texte = [];
    let punkte = 0;
    let treffer = 0;
    let fehlwuerfe = 0;
    let goldene = 0;
    let letzterWurf = -1;
    let abgegeben = false;
    let massstab = 1;
    let rahmen = 0;

    const zeit = () => (Date.now() - startAt) / 1000;

    function groesseAnpassen() {
      const oben = el.getBoundingClientRect().top + window.scrollY;
      const verfuegbarH = Math.max(320, window.innerHeight - Math.max(0, oben - window.scrollY) - 16);
      const verfuegbarB = Math.min(el.clientWidth || B, 480);
      massstab = Math.min(verfuegbarB / B, verfuegbarH / H);
      const dpr = window.devicePixelRatio || 1;
      leinwand.style.width = `${Math.round(B * massstab)}px`;
      leinwand.style.height = `${Math.round(H * massstab)}px`;
      leinwand.width = Math.round(B * massstab * dpr);
      leinwand.height = Math.round(H * massstab * dpr);
      c.setTransform(massstab * dpr, 0, 0, massstab * dpr, 0, 0);
    }

    function werfen(e) {
      e.preventDefault();
      const t = zeit();
      if (t < 0 || t >= DAUER_S || t - letzterWurf < NACHLADEN) return;
      letzterWurf = t;
      const rect = leinwand.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * B;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      baelle.push({ x, y, t });
    }

    function landen(ball) {
      if (abgegeben) return;
      const t = ball.t + FLUGZEIT;
      for (let reihe = REIHEN.length - 1; reihe >= 0; reihe--) {
        for (const g of grinche) {
          if (g.reihe !== reihe || g.getroffenBei != null) continue;
          const lage = grinchLage(g, t);
          if (lage.a < 0.5) continue;
          if (Math.hypot(ball.x - lage.x, ball.y - lage.y) > lage.r * 1.25) continue;
          g.getroffenBei = t;
          const tempo = Math.max(0, Math.min(1, 1 - (t - g.t0) / (g.t1 - g.t0)));
          const faktor = g.golden ? FAKTOR_GOLDEN : 1;
          const plus = (PUNKTE_TREFFER + Math.round(PUNKTE_TEMPO * tempo)) * faktor;
          punkte += plus;
          treffer++;
          if (g.golden) goldene++;
          texte.push({ x: lage.x, y: lage.y - lage.r, t, text: `+${plus}`, farbe: g.golden ? '#E8CB82' : '#F3EEE3' });
          return;
        }
        if (ball.y > huegelY(reihe, ball.x)) break; // vom Hügel davor verdeckt
      }
      fehlwuerfe++;
      punkte = Math.max(0, punkte + PUNKTE_FEHLWURF);
      texte.push({ x: ball.x, y: ball.y, t, text: `${PUNKTE_FEHLWURF}`, farbe: '#E0808E', patsch: true });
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
        for (const g of grinche) {
          if (g.reihe !== reihe) continue;
          const lage = grinchLage(g, t);
          if (lage.a <= 0) continue;
          zeichneGrinch(c, lage.x, lage.y, lage.r, g.golden, g.getroffenBei != null && t >= g.getroffenBei);
          if (g.golden && g.getroffenBei == null) {
            c.fillStyle = '#F4E3B5';
            zeichneStern(c, lage.x + lage.r * 0.95, lage.y - lage.r * 0.9, lage.r * 0.32);
          }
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
        c.fillStyle = tx.farbe;
        c.font = '600 20px Outfit, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(tx.text, tx.x, tx.y - alter * 40);
      }
      c.globalAlpha = 1;

      const rest = Math.max(0, DAUER_S - Math.max(0, t));
      c.fillStyle = 'rgba(14, 23, 41, 0.7)';
      c.fillRect(0, 0, B, 52);
      c.fillStyle = '#F3EEE3';
      c.font = '500 18px Outfit, system-ui, sans-serif';
      c.textAlign = 'left';
      c.fillText(`${punkte} Punkte`, 16, 32);
      c.textAlign = 'right';
      c.fillText(`0:${String(Math.ceil(rest)).padStart(2, '0')}`, B - 16, 32);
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
        abschliessen();
      }

      rahmen = requestAnimationFrame(zeichne);
    }

    // Gibt das Ergebnis genau einmal ab. Der Timer greift auch, wenn der Bildschirm nicht
    // gezeichnet wird, etwa weil das Handy kurz gesperrt war.
    function abschliessen() {
      if (abgegeben) return;
      abgegeben = true;
      fertig({ punkte, details: { treffer, fehlwuerfe, goldene } });
    }
    const endeTimer = setTimeout(abschliessen, Math.max(0, startAt + DAUER_S * 1000 - Date.now()) + 150);

    groesseAnpassen();
    window.addEventListener('resize', groesseAnpassen);
    leinwand.addEventListener('pointerdown', werfen);
    rahmen = requestAnimationFrame(zeichne);

    return () => {
      cancelAnimationFrame(rahmen);
      clearTimeout(endeTimer);
      window.removeEventListener('resize', groesseAnpassen);
      leinwand.removeEventListener('pointerdown', werfen);
    };
  },
};
