// Zufall mit Startwert: gleicher Startwert, gleiche Folge, auf jedem Handy.

export function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function zufallsStartwert() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export function waehle(rnd, liste) {
  return liste[Math.floor(rnd() * liste.length)];
}
