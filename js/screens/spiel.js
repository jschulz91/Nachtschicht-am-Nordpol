// Ablauf eines Spiels: Lobby, Countdown, Minispiel, Zwischenstand, Endstand.
// Der Spielleiter steuert die Übergänge, alle anderen folgen dem gespeicherten Spielstand.

import { h, wichtelBild, faktenChips, geschenkIcon, warten } from '../ui.js';
import { minispiel, rundenDauer } from '../games/index.js';
import { MAX_SPIELER, MIN_SPIELER, NACHFRIST_MS, ZWISCHENSTAND_MS, naechsteRunde, naechsterSchritt, ueberfaellig } from '../regeln.js';
import { jetzt as uhrJetzt } from '../uhr.js';
import { platzierung } from '../wertung.js';

const UEBERNAHME_PAUSE_MS = 3000; // Abstand zwischen zwei Versuchen, ein hängendes Spiel weiterzuschalten

export function anzeigen(wurzel, ctx, { id }) {
  const { backend, profil } = ctx;
  const live = backend.liveKanal(id);
  let spiel = null;
  let spielerNachId = new Map();
  let ergebnisse = [];
  let schluessel = null;
  let phase = null;
  let laedt = null;
  let geladen = false;
  let nochmal = false;
  let schreibt = false;
  let naechsteUebernahme = 0;
  let beendet = false; // Bildschirm verlassen

  const ich = () => profil.id;
  const istSpielleiter = () => spiel && spiel.hostId === ich();
  const m = () => minispiel(spiel.minispiel);
  const hatErgebnis = (spielerId, runde) => ergebnisse.some((e) => e.spielerId === spielerId && e.runde === runde);

  // Lädt den Stand neu. Läuft schon ein Ladevorgang, hängt sich der Aufruf mit einer weiteren
  // Runde daran, damit danach sicher der neueste Stand da ist.
  function lade() {
    nochmal = true;
    if (!laedt) laedt = ladeSchleife().finally(() => { laedt = null; });
    return laedt;
  }

  async function ladeSchleife() {
    try {
      while (nochmal && !beendet) {
        nochmal = false;
        const stand = await backend.spielStand(id);
        spiel = stand.spiel;
        spielerNachId = new Map(stand.spieler.map((x) => [x.id, x]));
        ergebnisse = stand.ergebnisse;
        geladen = true;
      }
    } catch (e) {
      // Netz kurz weg: Der letzte Stand bleibt stehen, der nächste Takt lädt neu.
      console.warn('Spielstand nicht geladen:', e.message);
    }
    if (geladen && !beendet) zeige();
  }

  function phasenSchluessel() {
    if (!spiel) return 'fehlt';
    if (spiel.status === 'abgebrochen') return 'abgebrochen';
    if (!spiel.spieler.includes(ich())) return 'draussen';
    if (spiel.status === 'lobby') return 'lobby';
    if (spiel.status === 'rundenende') return `rundenende:${spiel.runde}`;
    if (spiel.status === 'beendet') return 'beendet';
    const jetzt = uhrJetzt();
    if (jetzt < spiel.startAt) return `countdown:${spiel.runde}`;
    const vorbei = jetzt > spiel.startAt + rundenDauer(spiel) + 3000;
    if (vorbei) return `warten:${spiel.runde}`;
    // Beim Rennen bleibt man nach dem Ziel im Bild und sieht die anderen ankommen.
    const zuschauen = m().zuschauenBisRundenende && schluessel === `spielen:${spiel.runde}`;
    if (hatErgebnis(ich(), spiel.runde) && !zuschauen) return `warten:${spiel.runde}`;
    return `spielen:${spiel.runde}`;
  }

  function zeige() {
    const neu = phasenSchluessel();
    if (neu !== schluessel) {
      if (phase && phase.aufraeumen) phase.aufraeumen();
      wurzel.replaceChildren();
      schluessel = neu;
      const art = neu.split(':')[0];
      phase = PHASEN[art]();
    }
    if (phase && phase.aktualisiere) phase.aktualisiere();
  }

  // Den Ablauf schaltet der Spielleiter weiter. Reagiert sein Handy nicht mehr, springt ein
  // anderes ein und übernimmt die Rolle.
  async function ablaufSchritt() {
    if (schreibt || !spiel.spieler.includes(ich())) return;
    const jetzt = uhrJetzt();
    let schreiben = null;
    if (istSpielleiter()) {
      if (spielleiterIstDran(jetzt)) schreiben = () => backend.spielAendern(spiel.id, naechsterSchritt(spiel, jetzt));
    } else if (jetzt >= naechsteUebernahme && ueberfaellig(spiel, rundenDauer(spiel), ergebnisse, jetzt)) {
      naechsteUebernahme = jetzt + UEBERNAHME_PAUSE_MS;
      schreiben = () => backend.spielWeiterschalten(spiel.id);
    }
    if (!schreiben) return;
    schreibt = true;
    try {
      await schreiben();
      await lade();
    } catch (e) {
      console.warn('Spielstand nicht gespeichert, nächster Versuch gleich:', e.message);
    } finally {
      schreibt = false;
    }
  }

  function spielleiterIstDran(jetzt) {
    if (spiel.status === 'runde') {
      const alleFertig = spiel.spieler.every((sid) => hatErgebnis(sid, spiel.runde));
      return alleFertig || jetzt > spiel.startAt + rundenDauer(spiel) + NACHFRIST_MS;
    }
    return spiel.status === 'rundenende' && jetzt > spiel.rundenendeAt + ZWISCHENSTAND_MS;
  }

  function rundenText() {
    return `Runde ${spiel.runde} von ${spiel.runden}`;
  }

  const fehler = h('p', { class: 'fehler fehler-kompakt', role: 'alert' });

  async function starten() {
    fehler.textContent = '';
    try {
      await backend.spielAendern(spiel.id, naechsteRunde(spiel, uhrJetzt()));
      await lade();
    } catch (e) {
      fehler.textContent = e.message;
    }
  }

  async function verlassen() {
    fehler.textContent = '';
    try {
      await backend.spielVerlassen(spiel.id, ich());
      ctx.gehe('start');
    } catch (e) {
      fehler.textContent = e.message;
    }
  }

  const ergebnisseVon = (spielerId) => ergebnisse.filter((e) => e.spielerId === spielerId);

  function spielerZeile(sid, rechts, extraKlasse = '') {
    const s = spielerNachId.get(sid) || { id: sid, name: 'Unbekannt', fakten: [], seed: 1 };
    return h('li', { class: `zeile ${sid === ich() ? 'zeile-ich' : ''} ${extraKlasse}` },
      wichtelBild(s, 48),
      h('div', { class: 'zeile-text' },
        h('span', { class: 'zeile-name' }, s.name),
        faktenChips(s.fakten),
      ),
      rechts,
    );
  }

  const PHASEN = {
    fehlt() {
      wurzel.append(h('div', { class: 'stapel' },
        h('h1', {}, 'Spiel nicht gefunden'),
        h('button', { type: 'button', class: 'knopf knopf-gold', onclick: () => ctx.gehe('start') }, 'Zur Startseite'),
      ));
    },

    abgebrochen() {
      wurzel.append(h('div', { class: 'stapel' },
        h('h1', {}, 'Spiel abgebrochen'),
        h('p', { class: 'leise' }, 'Der Spielleiter hat das Spiel beendet, bevor es losging.'),
        h('button', { type: 'button', class: 'knopf knopf-gold', onclick: () => ctx.gehe('start') }, 'Zur Startseite'),
      ));
    },

    draussen() {
      wurzel.append(h('div', { class: 'stapel' },
        h('h1', {}, 'Du bist nicht in diesem Spiel'),
        h('button', { type: 'button', class: 'knopf knopf-gold', onclick: () => ctx.gehe('start') }, 'Zur Startseite'),
      ));
    },

    lobby() {
      const titel = h('h2', {});
      const liste = h('ul', { class: 'liste' });
      const aktion = h('div', { class: 'stapel' });
      wurzel.append(h('div', { class: 'stapel-gross' },
        h('div', { class: 'stapel' },
          h('p', { class: 'augenbraue' }, 'Lobby'),
          h('h1', {}, m().name),
          h('p', { class: 'leise' }, `${spiel.runden} ${spiel.runden === 1 ? 'Runde' : 'Runden'}. ${m().anleitung}`),
        ),
        h('section', { class: 'stapel' }, titel, liste),
        fehler,
        aktion,
      ));

      return {
        aktualisiere() {
          titel.textContent = `Wichtel ${spiel.spieler.length}/${MAX_SPIELER}`;
          liste.replaceChildren(...spiel.spieler.map((sid) => spielerZeile(sid, sid === spiel.hostId ? h('span', { class: 'abzeichen' }, 'Spielleiter') : null)));
          if (istSpielleiter()) {
            const genug = spiel.spieler.length >= MIN_SPIELER;
            aktion.replaceChildren(...[
              h('button', {
                type: 'button',
                class: 'knopf knopf-gold knopf-breit',
                disabled: !genug,
                onclick: starten,
              }, 'Start'),
              genug ? null : h('p', { class: 'leise klein', style: 'text-align:center' }, `Ab ${MIN_SPIELER} Wichteln kannst du starten.`),
              h('button', {
                type: 'button',
                class: 'knopf knopf-leise',
                onclick: verlassen,
              }, 'Spiel abbrechen'),
            ].filter(Boolean));
          } else if (!aktion.childElementCount) {
            const leiter = spielerNachId.get(spiel.hostId);
            aktion.append(
              warten(`Warte, bis ${leiter ? leiter.name : 'der Spielleiter'} startet`),
              h('button', {
                type: 'button',
                class: 'knopf knopf-leise',
                onclick: verlassen,
              }, 'Verlassen'),
            );
          }
        },
      };
    },

    countdown() {
      const zahl = h('div', { class: 'countdown-zahl', 'aria-live': 'polite' });
      wurzel.append(h('div', { class: 'countdown' },
        h('p', { class: 'augenbraue' }, rundenText()),
        h('h1', {}, m().name),
        zahl,
        h('p', { class: 'leise', style: 'max-width:340px' }, m().anleitung),
      ));
      return {
        aktualisiere() {
          zahl.textContent = String(Math.max(1, Math.ceil((spiel.startAt - uhrJetzt()) / 1000)));
        },
      };
    },

    spielen() {
      const flaeche = h('div', { class: 'spielflaeche' });
      wurzel.append(h('div', { class: 'stapel' },
        h('p', { class: 'augenbraue', style: 'text-align:center' }, rundenText()),
        flaeche,
      ));
      const runde = spiel.runde;
      const abbauen = m().einbauen(flaeche, {
        startwert: spiel.startwert,
        startAt: spiel.startAt,
        runde,
        spielId: spiel.id,
        live,
        ich: profil,
        spieler: spiel.spieler.map((sid) => spielerNachId.get(sid)).filter(Boolean),
        fertig: async ({ punkte, details }) => {
          await backend.ergebnisEintragen({ spielId: spiel.id, spielerId: ich(), runde, punkte, details });
          lade();
        },
      });
      return { aufraeumen: abbauen };
    },

    warten() {
      const punkte = h('p', { class: 'kachel-zahl', style: 'color:var(--gold)' });
      const status = h('div', {});
      wurzel.append(h('div', { class: 'countdown' },
        h('p', { class: 'augenbraue' }, rundenText()),
        h('h1', {}, 'Geschafft'),
        punkte,
        status,
      ));
      return {
        aktualisiere() {
          const meins = ergebnisse.find((e) => e.spielerId === ich() && e.runde === spiel.runde);
          punkte.textContent = meins ? m().ergebnisText(meins) : 'Zeit ist um';
          const fertig = spiel.spieler.filter((sid) => hatErgebnis(sid, spiel.runde)).length;
          status.replaceChildren(warten(`Warte auf die anderen: ${fertig} von ${spiel.spieler.length} fertig`));
        },
      };
    },

    rundenende() {
      const liste = h('ul', { class: 'liste' });
      wurzel.append(h('div', { class: 'stapel-gross' },
        h('div', { class: 'stapel' },
          h('p', { class: 'augenbraue' }, rundenText()),
          h('h1', {}, 'Zwischenstand'),
        ),
        liste,
        warten('Gleich geht es mit der nächsten Runde weiter'),
      ));
      return {
        aktualisiere() {
          const stand = platzierung(spiel, ergebnisse);
          liste.replaceChildren(...stand.map((z) => {
            const dieseRunde = ergebnisse.find((e) => e.spielerId === z.spielerId && e.runde === spiel.runde);
            return spielerZeile(z.spielerId, h('div', { style: 'display:flex;flex-direction:column;align-items:flex-end' },
              h('span', { class: 'zeile-wert' }, m().summeText(ergebnisseVon(z.spielerId))),
              h('span', { class: 'leise klein' }, dieseRunde ? m().rundeText(dieseRunde) : 'kein Ergebnis'),
            ));
          }));
        },
      };
    },

    beendet() {
      document.body.dataset.modus = '';
      const liste = h('ol', { class: 'liste', 'aria-label': 'Endstand' });
      wurzel.append(h('div', { class: 'stapel-gross' },
        h('div', { class: 'stapel' },
          h('p', { class: 'augenbraue' }, m().name),
          h('h1', {}, 'Endstand'),
        ),
        liste,
        h('div', { class: 'stapel' },
          h('button', { type: 'button', class: 'knopf knopf-gold knopf-breit', onclick: () => ctx.gehe('start') }, 'Zur Startseite'),
          h('button', { type: 'button', class: 'knopf knopf-rand knopf-breit', onclick: () => ctx.gehe('rangliste') }, 'Zur Rangliste'),
        ),
      ));
      return {
        aktualisiere() {
          const stand = platzierung(spiel, ergebnisse);
          liste.replaceChildren(...stand.map((z) => {
            const zeile = spielerZeile(z.spielerId, h('div', { style: 'display:flex;flex-direction:column;align-items:flex-end;gap:2px' },
              h('span', { class: 'zeile-wert' }, geschenkIcon(18), `+${z.geschenke}`),
              h('span', { class: 'leise klein' }, m().summeText(ergebnisseVon(z.spielerId))),
            ));
            zeile.prepend(h('span', { class: `platz ${z.platz === 1 ? 'platz-1' : ''}` }, `${z.platz}.`));
            return zeile;
          }));
        },
      };
    },
  };

  const abmelden = backend.beobachten(lade, { spielId: id });
  const takt = setInterval(() => {
    if (!spiel) return;
    zeige();
    ablaufSchritt();
  }, 200);
  lade();

  return () => {
    beendet = true;
    clearInterval(takt);
    abmelden();
    if (phase && phase.aufraeumen) phase.aufraeumen();
    live.schliessen();
    document.body.dataset.modus = '';
  };
}
