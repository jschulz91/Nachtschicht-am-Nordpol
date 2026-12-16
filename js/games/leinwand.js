// Gemeinsame Spielfläche für die Canvas-Minispiele: feste logische Größe, die auf den Bildschirm
// skaliert wird und auf Handys scharf bleibt. Mit „darunter“ bleibt Platz für Knöpfe unter dem Feld.

export function leinwandEinbauen(el, { breite, hoehe, label, darunter = 0, mindestens = 320 }) {
  const leinwand = document.createElement('canvas');
  leinwand.setAttribute('aria-label', label);
  el.append(leinwand);
  const c = leinwand.getContext('2d');

  function anpassen() {
    const oben = el.getBoundingClientRect().top + window.scrollY;
    const verfuegbarH = Math.max(mindestens, window.innerHeight - Math.max(0, oben - window.scrollY) - 16 - darunter);
    const verfuegbarB = Math.min(el.clientWidth || breite, 480);
    const massstab = Math.min(verfuegbarB / breite, verfuegbarH / hoehe);
    const dpr = window.devicePixelRatio || 1;
    leinwand.style.width = `${Math.round(breite * massstab)}px`;
    leinwand.style.height = `${Math.round(hoehe * massstab)}px`;
    leinwand.width = Math.round(breite * massstab * dpr);
    leinwand.height = Math.round(hoehe * massstab * dpr);
    c.setTransform(massstab * dpr, 0, 0, massstab * dpr, 0, 0);
  }

  anpassen();
  window.addEventListener('resize', anpassen);

  return {
    leinwand,
    c,
    // Wandelt einen Zeiger in logische Koordinaten um.
    punkt(e) {
      const rect = leinwand.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * breite,
        y: ((e.clientY - rect.top) / rect.height) * hoehe,
      };
    },
    abbauen() {
      window.removeEventListener('resize', anpassen);
    },
  };
}
