// Wichtel-Generator: aus einem Startwert wird immer derselbe Wichtel.
// Bausteine und Farben wie im Entwurf (docs/konzept.md, Abschnitt Design).

import { mulberry32, waehle } from './rng.js';

export const FARBEN = {
  weinrot: '#A33A4A',
  tanne: '#3E7A5C',
  gold: '#D6B25E',
  elfenbein: '#EDE4D3',
  frost: '#6F8FBF',
};

export const HAUT = [
  ['#F3D5C0', '#E6A391'],
  ['#E2B08E', '#CC876D'],
  ['#BC7E5E', '#A0624A'],
  ['#7D5038', '#66402C'],
];

const BARTFARBEN = {
  schnee: '#F4F1EA',
  silber: '#B9BEC9',
  kupfer: '#C27445',
  kastanie: '#6A4330',
};

export const BAUSTEINE = {
  hat: ['spitz', 'geknickt', 'kurz'],
  tip: ['ohne', 'bommel', 'stern', 'glocke'],
  pattern: ['uni', 'band', 'punkte'],
  body: ['kegel', 'glocke', 'rund'],
  face: ['punkt', 'zwinkern', 'froh', 'brille'],
  beard: ['ohne', 'schnurr', 'kurz', 'lang'],
  extra: ['ohne', 'schal', 'stechpalme', 'ohren'],
};

const HUETE = {
  spitz: {
    d: 'M26 84 C26 68 46 38 60 6 C74 38 94 68 94 84 C80 78.5 40 78.5 26 84 Z',
    spitze: [60, 6],
    punkte: [[50, 62], [64, 48], [70, 67], [57, 31]],
  },
  geknickt: {
    d: 'M26 84 C27 62 42 36 62 26 C78 18 96 22 104 42 C95 35 84 35 77 42 C86 56 94 70 94 84 C80 78.5 40 78.5 26 84 Z',
    spitze: [104, 42],
    punkte: [[46, 62], [60, 46], [72, 66], [88, 31]],
  },
  kurz: {
    d: 'M26 84 C26 58 40 32 60 32 C80 32 94 58 94 84 C80 78.5 40 78.5 26 84 Z',
    spitze: [60, 32],
    punkte: [[45, 62], [60, 47], [75, 62], [60, 68]],
  },
};

const KOERPER = {
  kegel: 'M60 74 C66 74 102 126 102 134 C102 139 99 141 94 141 L26 141 C21 141 18 139 18 134 C18 126 54 74 60 74 Z',
  glocke: 'M60 76 C82 76 86 100 90 122 C92 132 100 134 100 141 L20 141 C20 134 28 132 30 122 C34 100 38 76 60 76 Z',
  rund: 'M60 76 C86 76 98 100 98 116 C98 133 82 141 60 141 C38 141 22 133 22 116 C22 100 34 76 60 76 Z',
};

const BAERTE = {
  ohne: '',
  schnurr: 'M60 99 C56 95.5 49 95.5 45 99.5 C43 101.5 40 101 39 99 C40 104 46 104.5 50 103 C54 102 57 101 60 101 C63 101 66 102 70 103 C74 104.5 80 104 81 99 C80 101 77 101.5 75 99.5 C71 95.5 64 95.5 60 99 Z',
  kurz: 'M42 94 C47 98.5 54 99.5 60 99.5 C66 99.5 73 98.5 78 94 C80 107 72 117 60 117 C48 117 40 107 42 94 Z',
  lang: 'M41 92 C46 97.5 54 98.5 60 98.5 C66 98.5 74 97.5 79 92 C84 110 74 132 60 139 C46 132 36 110 41 92 Z',
};

const AUGEN = {
  punkt: [true, true, ''],
  zwinkern: [true, false, 'M64.5 89.5 Q68 86 71.5 89.5'],
  froh: [false, false, 'M48.5 90 Q52 86.5 55.5 90 M64.5 90 Q68 86.5 71.5 90'],
  brille: [true, true, ''],
};

const SCHAL = 'M33 100 C46 106.5 74 106.5 87 100 C89.5 103.5 89.5 108 87 111 C74 116.5 46 116.5 33 111 C30.5 108 30.5 103.5 33 100 Z M71 112 L82 111 L84.5 131 C84.8 133 83.5 134.5 81.5 134.5 L75 134.5 C73 134.5 71.8 133.2 71.6 131.5 Z';
const OHREN = 'M45 85 C39 85 32 86 27 89 C32 95 39 97 46 96 Z M75 85 C81 85 88 86 93 89 C88 95 81 97 74 96 Z';
const BRILLE = 'M46.8 89 a5.2 5.2 0 1 0 10.4 0 a5.2 5.2 0 1 0 -10.4 0 M62.8 89 a5.2 5.2 0 1 0 10.4 0 a5.2 5.2 0 1 0 -10.4 0 M57.2 89 Q60 87 62.8 89';
const BLAETTER = 'M30 76 C33 70 40 68 45 71 C41 75 35 77 30 76 Z M45 71 C46 65 51 61 56 61 C55 66 50 70 45 71 Z';
const BAND = 'M28 77.5 C42 72 78 72 92 77.5';

function kreis(x, y, r) {
  return `M${x - r} ${y} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 `;
}

function stern(x, y, aussen, innen) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? aussen : innen;
    const w = -Math.PI / 2 + (i * Math.PI) / 5;
    d += `${i === 0 ? 'M' : 'L'}${(x + r * Math.cos(w)).toFixed(2)} ${(y + r * Math.sin(w)).toFixed(2)} `;
  }
  return d + 'Z';
}

function dunkler(hex, faktor) {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * faktor));
  return `rgb(${c.join(',')})`;
}

function maskiere(text) {
  return String(text).replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
}

// Würfelt aus dem Startwert alle Bausteine. Regeln: Körper nie in der Mützenfarbe,
// Schal nie in der Körperfarbe.
export function aussehenAusStartwert(startwert) {
  const rnd = mulberry32(startwert);
  const farben = Object.keys(FARBEN);
  const aussehen = {};
  for (const [baustein, varianten] of Object.entries(BAUSTEINE)) {
    aussehen[baustein] = waehle(rnd, varianten);
  }
  aussehen.hatColor = waehle(rnd, farben);
  aussehen.bodyColor = waehle(rnd, farben.filter((f) => f !== aussehen.hatColor));
  aussehen.accColor = waehle(rnd, farben.filter((f) => f !== aussehen.bodyColor));
  aussehen.skin = Math.floor(rnd() * HAUT.length);
  aussehen.beardColor = waehle(rnd, Object.keys(BARTFARBEN));
  return aussehen;
}

function pfad(d, attribute) {
  return d ? `<path d="${d}" ${attribute}/>` : '';
}

// Gibt den Wichtel als SVG-Text zurück. Breite in Pixeln, Höhe ist 1,25 × Breite.
export function wichtelSvg(aussehen, { groesse = 120, titel = 'Wichtel' } = {}) {
  const a = aussehen;
  const hut = HUETE[a.hat] || HUETE.spitz;
  const koerperFarbe = FARBEN[a.bodyColor] || FARBEN.tanne;
  const detail = a.hatColor === 'gold' ? FARBEN.elfenbein : FARBEN.gold;
  const [haut, nase] = HAUT[a.skin] || HAUT[0];
  const [sx, sy] = hut.spitze;
  const augen = AUGEN[a.face] || AUGEN.punkt;

  let spitze = '';
  let spitzenFarbe = FARBEN.gold;
  if (a.tip === 'bommel') {
    spitze = kreis(sx, sy, 6.5);
    spitzenFarbe = a.hatColor === 'elfenbein' ? FARBEN.gold : '#F4F1EA';
  } else if (a.tip === 'stern') {
    spitze = stern(sx, sy, 8.5, 3.6);
  } else if (a.tip === 'glocke') {
    spitze = `M${sx - 5} ${sy + 10} C${sx - 5} ${sy + 3} ${sx - 3} ${sy} ${sx} ${sy} C${sx + 3} ${sy} ${sx + 5} ${sy + 3} ${sx + 5} ${sy + 10} L${sx + 6.5} ${sy + 11.5} L${sx - 6.5} ${sy + 11.5} Z ` + kreis(sx, sy + 13.2, 1.8);
  }

  const augenPunkte = (augen[0] ? kreis(52, 89, 2.3) : '') + (augen[1] ? kreis(68, 89, 2.3) : '');
  const punkteMuster = a.pattern === 'punkte' ? hut.punkte.map(([x, y]) => kreis(x, y, 2)).join('') : '';
  const beeren = a.extra === 'stechpalme' ? kreis(44, 73, 2.3) + kreis(47.5, 75.5, 2.3) + kreis(42, 76.5, 2.1) : '';
  const hoehe = Math.round(groesse * 1.25);

  return `<svg width="${groesse}" height="${hoehe}" viewBox="0 0 120 150" role="img" aria-label="${maskiere(titel)}" xmlns="http://www.w3.org/2000/svg">`
    + '<ellipse cx="60" cy="145.5" rx="34" ry="3" fill="#000" opacity="0.28"/>'
    + `<ellipse cx="47" cy="142" rx="8.5" ry="4.5" fill="${dunkler(koerperFarbe, 0.55)}"/>`
    + `<ellipse cx="73" cy="142" rx="8.5" ry="4.5" fill="${dunkler(koerperFarbe, 0.55)}"/>`
    + pfad(KOERPER[a.body] || KOERPER.kegel, `fill="${koerperFarbe}"`)
    + pfad(a.extra === 'ohren' ? OHREN : '', `fill="${haut}"`)
    + `<ellipse cx="60" cy="88" rx="17" ry="16" fill="${haut}"/>`
    + pfad(a.extra === 'schal' ? SCHAL : '', `fill="${FARBEN[a.accColor] || FARBEN.gold}"`)
    + pfad(kreis(47, 96, 3.2) + kreis(73, 96, 3.2), 'fill="#E07A7A" opacity="0.4"')
    + pfad(augenPunkte, 'fill="#1B1D26"')
    + pfad(augen[2], 'fill="none" stroke="#1B1D26" stroke-width="2" stroke-linecap="round"')
    + pfad(a.face === 'brille' ? BRILLE : '', `fill="none" stroke="${FARBEN.gold}" stroke-width="1.6"`)
    + pfad(a.beard === 'ohne' ? 'M56 102 Q60 105 64 102' : '', 'fill="none" stroke="#1B1D26" stroke-width="1.8" stroke-linecap="round"')
    + pfad(BAERTE[a.beard] || '', `fill="${BARTFARBEN[a.beardColor] || BARTFARBEN.schnee}"`)
    + `<ellipse cx="60" cy="96" rx="5.5" ry="4.5" fill="${nase}"/>`
    + pfad(hut.d, `fill="${FARBEN[a.hatColor] || FARBEN.weinrot}"`)
    + pfad(a.pattern === 'band' ? BAND : '', `fill="none" stroke="${detail}" stroke-width="2.2" stroke-linecap="round"`)
    + pfad(punkteMuster, `fill="${detail}"`)
    + pfad(a.extra === 'stechpalme' ? BLAETTER : '', 'fill="#5A9A72"')
    + pfad(beeren, 'fill="#C8475A"')
    + pfad(spitze, `fill="${spitzenFarbe}"`)
    + '</svg>';
}
