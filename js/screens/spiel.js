// Ablauf eines Spiels: Lobby, Countdown, Minispiel, Zwischenstand, Endstand.
// Der Spielleiter steuert die Übergänge, alle anderen folgen dem gespeicherten Spielstand.

import { h, wichtelBild, faktenChips, geschenkIcon, warten } from '../ui.js';
import { minispiel, rundenDauer } from '../games/index.js';
import { MAX_SPIELER, MIN_SPIELER, NACHFRIST_MS, ZWISCHENSTAND_MS, aktive, imSpiel, istGegangen, naechsteRunde, naechsterSchritt, rundenSpieler, ueberfaellig } from '../regeln.js';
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
  let raus = false; // selbst gegangen oder abgebrochen: kein Ergebnis mehr abgeben
  let leiste = null; // Kopfzeile im laufenden Spiel mit dem Knopf zum Verlassen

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
    if (!imSpiel(spiel, ich())) return 'draussen';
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
      leiste = null;
      // Ist das Spiel vorbei, erübrigt sich die Rückfrage.
      if (!['countdown', 'spielen', 'warten', 'rundenende'].includes(art)) rueckfrage.schliessen();
      phase = PHASEN[art]();
    }
    if (leiste) leiste.aktualisiere();
    if (phase && phase.aktualisiere) phase.aktualisiere();
  }

  // Den Ablauf schaltet der Spielleiter weiter. Reagiert sein Handy nicht mehr, springt ein
  // anderes ein und übernimmt die Rolle.
  async function ablaufSchritt() {
    if (schreibt || !imSpiel(spiel, ich())) return;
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
      const alleFertig = aktive(spiel).every((sid) => hatErgebnis(sid, spiel.runde));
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

  // --- Verlassen und Abbrechen im laufenden Spiel ------------------------------------------------
  // Ein kleiner Knopf oben, dazu eine Rückfrage, weil man beim Wischen und Tippen sonst schnell aus
  // Versehen draußen wäre. Der Spielleiter beendet das Spiel für alle, die anderen gehen allein.

  const rueckfrage = (() => {
    const titel = h('h2', {});
    const text = h('p', { class: 'leise' });
    const meldung = h('p', { class: 'fehler fehler-kompakt', role: 'alert' });
    const ja = h('button', { type: 'button', class: 'knopf knopf-warnung knopf-breit' });
    const nein = h('button', { type: 'button', class: 'knopf knopf-gold knopf-breit' }, 'Weiterspielen');
    const dialog = h('dialog', { class: 'rueckfrage', 'aria-labelledby': 'rueckfrage-titel' },
      h('div', { class: 'stapel' }, titel, text, meldung, h('div', { class: 'stapel' }, nein, ja)));
    titel.id = 'rueckfrage-titel';
    document.body.append(dialog);
    nein.addEventListener('click', () => dialog.close());

    async function bestaetigen() {
      meldung.textContent = '';
      ja.disabled = true;
      const leiter = istSpielleiter();
      raus = true;
      try {
        if (leiter) await backend.spielAbbrechen(spiel.id);
        else await backend.spielVerlassen(spiel.id, ich());
        dialog.close();
        ctx.gehe('start');
      } catch (e) {
        raus = false;
        meldung.textContent = e.message;
      } finally {
        ja.disabled = false;
      }
    }
    ja.addEventListener('click', bestaetigen);

    return {
      oeffnen() {
        const leiter = istSpielleiter();
        titel.textContent = leiter ? 'Spiel für alle abbrechen?' : 'Spiel verlassen?';
        text.textContent = leiter
          ? 'Das Spiel endet für alle Wichtel und zählt nicht für die Rangliste.'
          : 'Die anderen spielen ohne dich weiter. Im Endstand landest du hinter allen, die bis zum Schluss dabei sind. Zurück kannst du nicht.';
        ja.textContent = leiter ? 'Für alle abbrechen' : 'Verlassen';
        meldung.textContent = '';
        if (!dialog.open) dialog.showModal();
      },
      schliessen() { if (dialog.open) dialog.close(); },
      entfernen() { dialog.remove(); },
    };
  })();

  // Kopfzeile für Countdown, Spiel, Warten und Zwischenstand: Runde links, Knopf rechts.
  function spielleiste() {
    const knopf = h('button', { type: 'button', class: 'knopf knopf-raus', onclick: () => rueckfrage.oeffnen() });
    leiste = {
      aktualisiere() {
        const text = istSpielleiter() ? 'Abbrechen' : 'Verlassen';
        if (knopf.textContent !== text) knopf.textContent = text;
      },
    };
    leiste.aktualisiere();
    return h('div', { class: 'spielleiste' }, h('p', { class: 'augenbraue' }, rundenText()), knopf);
  }

  const ergebnisseVon = (spielerId) => ergebnisse.filter((e) => e.spielerId === spielerId);

  function spielerZeile(sid, rechts, extraKlasse = '') {
    const s = spielerNachId.get(sid) || { id: sid, name: 'Unbekannt', fakten: [], seed: 1 };
    const weg = spiel && istGegangen(spiel, sid);
    return h('li', { class: `zeile ${sid === ich() ? 'zeile-ich' : ''} ${weg ? 'zeile-gegangen' : ''} ${extraKlasse}` },
      wichtelBild(s, 48),
      h('div', { class: 'zeile-text' },
        h('span', { class: 'zeile-name' }, s.name),
        weg ? h('span', { class: 'leise klein' }, 'hat das Spiel verlassen') : faktenChips(s.fakten),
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
        h('p', { class: 'leise' }, spiel.runde === 0
          ? 'Der Spielleiter hat das Spiel beendet, bevor es losging.'
          : 'Der Spielleiter hat das Spiel abgebrochen. Es zählt nicht für die Rangliste.'),
        h('button', { type: 'button', class: 'knopf knopf-gold', onclick: () => ctx.gehe('start') }, 'Zur Startseite'),
      ));
    },

    draussen() {
      wurzel.append(h('div', { class: 'stapel' },
        h('h1', {}, istGegangen(spiel, ich()) ? 'Du hast dieses Spiel verlassen' : 'Du bist nicht in diesem Spiel'),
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
      wurzel.append(spielleiste(), h('div', { class: 'countdown' },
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
      wurzel.append(h('div', { class: 'stapel' }, spielleiste(), flaeche));
      const runde = spiel.runde;
      const abbauen = m().einbauen(flaeche, {
        startwert: spiel.startwert,
        startAt: spiel.startAt,
        runde,
        spielId: spiel.id,
        live,
        ich: profil,
        spieler: rundenSpieler(spiel).map((sid) => spielerNachId.get(sid)).filter(Boolean),
        // Wann jemand gegangen ist, oder null. Liest immer den neuesten Stand.
        gegangen: (sid) => (spiel.gegangen && spiel.gegangen[sid]) || null,
        fertig: async ({ punkte, details }) => {
          if (raus) return;
          await backend.ergebnisEintragen({ spielId: spiel.id, spielerId: ich(), runde, punkte, details });
          lade();
        },
      });
      return { aufraeumen: abbauen };
    },

    warten() {
      const punkte = h('p', { class: 'kachel-zahl', style: 'color:var(--gold)' });
      const status = h('div', {});
      wurzel.append(spielleiste(), h('div', { class: 'countdown' },
        h('h1', {}, 'Geschafft'),
        punkte,
        status,
      ));
      return {
        aktualisiere() {
          const meins = ergebnisse.find((e) => e.spielerId === ich() && e.runde === spiel.runde);
          punkte.textContent = meins ? m().ergebnisText(meins) : 'Zeit ist um';
          const dabei = aktive(spiel);
          const fertig = dabei.filter((sid) => hatErgebnis(sid, spiel.runde)).length;
          status.replaceChildren(warten(`Warte auf die anderen: ${fertig} von ${dabei.length} fertig`));
        },
      };
    },

    rundenende() {
      const liste = h('ul', { class: 'liste' });
      wurzel.append(h('div', { class: 'stapel-gross' },
        h('div', { class: 'stapel' },
          spielleiste(),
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
    rueckfrage.entfernen();
    document.body.dataset.modus = '';
  };
}
