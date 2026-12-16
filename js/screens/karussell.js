// Karussell der Hauptseiten: Start, Rangliste, Statistik und Einladen liegen nebeneinander. Man
// wischt zwischen ihnen oder tippt oben auf den Namen, der goldene Strich wandert mit.
// Jede Seite gibt eine Funktion zum Auffrischen zurück. Im Takt lädt nur die sichtbare Seite.

import { h } from '../ui.js';
import * as start from './start.js';
import * as rangliste from './rangliste.js';
import * as statistik from './statistik.js';
import * as einladen from './einladen.js';

const MODULE = { start, rangliste, statistik, einladen };
export const SEITEN = Object.keys(MODULE);

export function anzeigen(wurzel, ctx, { seite, navi }) {
  const links = SEITEN.map((name) => navi.querySelector(`[data-ziel="${name}"]`));
  const strich = navi.querySelector('.navi-strich');
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)');

  const seiten = SEITEN.map((name, i) => {
    const inhalt = h('div', { class: 'seite-inhalt' });
    const el = h('section', { class: 'seite', 'aria-label': links[i].textContent }, inhalt);
    return { el, inhalt, auffrischen: MODULE[name].anzeigen(inhalt, ctx), takt: MODULE[name].TAKT_MS };
  });
  const band = h('div', { class: 'karussell' }, seiten.map((s) => s.el));
  wurzel.append(band);

  let aktiv = -1;
  let abmelden = null;
  let bild = 0;

  async function frischeAuf(i) {
    if (!seiten[i].auffrischen) return;
    try {
      await seiten[i].auffrischen();
    } catch (e) {
      console.warn('Seite nicht aufgefrischt, nächster Versuch im Takt:', e.message);
    }
  }

  function aktiviere(i) {
    if (i === aktiv) return;
    aktiv = i;
    if (abmelden) { abmelden(); abmelden = null; }
    links.forEach((link, n) => {
      if (n === i) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    seiten.forEach((s, n) => { s.el.inert = n !== i; });
    if (seiten[i].auffrischen) abmelden = ctx.backend.beobachten(() => frischeAuf(i), { takt: seiten[i].takt });
  }

  // Setzt den Strich passend zur Wischposition zwischen zwei Reitern und blendet die Seiten sanft.
  function zeichne() {
    bild = 0;
    if (!band.clientWidth) return;
    const position = Math.min(SEITEN.length - 1, Math.max(0, band.scrollLeft / band.clientWidth));
    const vorne = links[Math.floor(position)];
    const hinten = links[Math.ceil(position)];
    const anteil = position % 1;
    const x = vorne.offsetLeft + (hinten.offsetLeft - vorne.offsetLeft) * anteil;
    const breite = vorne.offsetWidth + (hinten.offsetWidth - vorne.offsetWidth) * anteil;
    strich.style.transform = `translateX(${x}px) scaleX(${breite / 100})`;
    seiten.forEach((s, n) => {
      s.inhalt.style.opacity = ruhig.matches ? '' : String(1 - 0.6 * Math.min(1, Math.abs(position - n)));
    });
    aktiviere(Math.round(position));
  }
  const planeBild = () => { if (!bild) bild = requestAnimationFrame(zeichne); };

  // Frischt eine Seite auf, sobald sie ins Bild kommt, nicht erst wenn sie einrastet.
  const sichtbar = new IntersectionObserver((eintraege) => {
    for (const e of eintraege) {
      if (e.isIntersecting) frischeAuf(seiten.findIndex((s) => s.el === e.target));
    }
  }, { root: band, threshold: 0.01 });

  function springe(name, sanft) {
    const i = SEITEN.indexOf(name);
    band.scrollTo({ left: i * band.clientWidth, behavior: sanft && !ruhig.matches ? 'smooth' : 'instant' });
  }

  // Beim Drehen des Handys bleibt dieselbe Seite stehen.
  const groesse = new ResizeObserver(() => {
    if (aktiv >= 0) springe(SEITEN[aktiv], false);
    planeBild();
  });

  springe(seite, false);
  zeichne();
  band.addEventListener('scroll', planeBild, { passive: true });
  seiten.forEach((s) => sichtbar.observe(s.el));
  groesse.observe(band);
  // Mit der nachgeladenen Schrift ändern sich die Breiten der Reiter.
  if (document.fonts) document.fonts.ready.then(planeBild);

  function aufraeumen() {
    cancelAnimationFrame(bild);
    bild = -1; // danach nichts mehr zeichnen
    if (abmelden) abmelden();
    sichtbar.disconnect();
    groesse.disconnect();
    links.forEach((link) => link.removeAttribute('aria-current'));
  }
  aufraeumen.zeigeSeite = (name) => springe(name, true);
  return aufraeumen;
}
