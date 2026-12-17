// Ablauf eines Spiels: Lobby, Countdown, Minispiel, Zwischenstand, Endstand.
// Der Spielleiter steuert die Übergänge, alle anderen folgen dem gespeicherten Spielstand.

import { h, wichtelBild, faktenChips, geschenkIcon, warten } from '../ui.js';
import { minispiel, rundenDauer } from '../games/index.js';
import { MAX_SPIELER, MIN_SPIELER, NACHFRIST_MS, WEG_MS, ZWISCHENSTAND_MS, aktive, gegangenAm, imSpiel, istGegangen, istWeg, naechsteRunde, naechsterSchritt, rundenSpieler, ueberfaellig, zuLangeWeg } from '../regeln.js';
import { jetzt as uhrJetzt } from '../uhr.js';
import { platzierung } from '../wertung.js';

const UEBERNAHME_PAUSE_MS = 3000; // Abstand zwischen zwei Versuchen, ein hängendes Spiel weiterzuschalten
const WEG_HINWEIS = `Bleib während der Runden in der App: Wer sie länger als ${WEG_MS / 1000} Sekunden verlässt, fliegt raus.`;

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
  let meldetDa = false; // Rückmeldung „wieder da“ ist unterwegs
  let wachSperre = null; // hält den Bildschirm an, solange das Spiel läuft
  let wachAngefragt = false;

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
        weg ? h('span', { class: 'leise klein' }, zuLangeWeg(spiel, sid) ? 'war zu lange weg' : 'hat das Spiel verlassen')
          : spiel && istWeg(spiel, sid) ? h('span', { class: 'leise klein' }, 'ist gerade nicht in der App')
            : faktenChips(s.fakten),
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
      const zuLange = zuLangeWeg(spiel, ich());
      wurzel.append(h('div', { class: 'stapel' },
        h('h1', {}, zuLange ? 'Du warst zu lange weg'
          : istGegangen(spiel, ich()) ? 'Du hast dieses Spiel verlassen' : 'Du bist nicht in diesem Spiel'),
        zuLange ? h('p', { class: 'leise' }, `Dein Handy war während der Runde länger als ${WEG_MS / 1000} Sekunden nicht im Spiel. `
          + 'Die anderen spielen ohne dich weiter. Im Endstand landest du hinter allen, die bis zum Schluss dabei sind.') : null,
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
          h('p', { class: 'leise klein' }, WEG_HINWEIS),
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
        h('p', { class: 'leise klein', style: 'max-width:340px' }, WEG_HINWEIS),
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
        gegangen: (sid) => gegangenAm(spiel, sid),
        fertig: async ({ punkte, details }) => {
          // Wer inzwischen raus ist (etwa nach dem Aufwachen eines gesperrten Handys), gibt nichts mehr ab.
          if (raus || !imSpiel(spiel, ich())) return;
          try {
            await backend.ergebnisEintragen({ spielId: spiel.id, spielerId: ich(), runde, punkte, details });
          } catch (e) {
            console.warn('Ergebnis nicht gespeichert:', e.message);
          }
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

  // --- Handy minimiert ------------------------------------------------------------------------------
  // Beim Minimieren oder Sperren meldet sich das Handy sofort ab, denn danach läuft auf ihm nichts
  // mehr. Ist es während einer Runde länger als WEG_MS weg, wartet niemand mehr darauf, und es ist
  // raus wie beim Verlassen (siehe rausAb in regeln.js).
  const laeuft = () => spiel && !raus && !beendet && imSpiel(spiel, ich())
    && ['lobby', 'runde', 'rundenende'].includes(spiel.status);

  function wegMelden() {
    if (!laeuft() || istWeg(spiel, ich())) return;
    spiel = { ...spiel, weg: { ...spiel.weg, [ich()]: uhrJetzt() } };
    backend.spielWeg(spiel.id, true).catch((e) => console.warn('Abmeldung nicht gesendet:', e.message));
  }

  async function daMelden() {
    if (meldetDa || !spiel || raus || beendet || !istWeg(spiel, ich())) return;
    if (!spiel.spieler.includes(ich()) || !['lobby', 'runde', 'rundenende'].includes(spiel.status)) return;
    meldetDa = true;
    try {
      const antwort = await backend.spielWeg(spiel.id, false);
      if (antwort === 'raus') raus = true;
      await lade();
    } catch (e) {
      console.warn('Rückmeldung nicht gesendet, nächster Versuch gleich:', e.message);
    } finally {
      meldetDa = false;
    }
  }

  // Viele Handys sperren sich nach 30 Sekunden ohne Berührung, etwa beim Zuschauen im Zeichnen und
  // Raten. Damit niemand deshalb rausfliegt, bleibt der Bildschirm an, solange das Spiel läuft.
  // Beim Minimieren gibt der Browser die Sperre frei, danach wird sie neu angefragt.
  async function wachHalten() {
    const soll = laeuft() && document.visibilityState === 'visible';
    if (!soll) {
      if (wachSperre) { wachSperre.release().catch(() => {}); wachSperre = null; }
      return;
    }
    if (wachSperre || wachAngefragt || !('wakeLock' in navigator)) return;
    wachAngefragt = true;
    try {
      const sperre = await navigator.wakeLock.request('screen');
      if (beendet) { sperre.release().catch(() => {}); return; }
      wachSperre = sperre;
      sperre.addEventListener('release', () => { if (wachSperre === sperre) wachSperre = null; });
    } catch {
      // Nicht erlaubt oder nicht unterstützt: Dann sperrt sich das Handy wie gewohnt.
    } finally {
      wachAngefragt = false;
    }
  }

  function sichtbarkeit() {
    if (document.visibilityState === 'hidden') wegMelden();
    else daMelden();
  }
  document.addEventListener('visibilitychange', sichtbarkeit);
  window.addEventListener('pagehide', wegMelden);

  const abmelden = backend.beobachten(lade, { spielId: id });
  const takt = setInterval(() => {
    if (!spiel) return;
    // Steht man noch als „weg“ drin, obwohl die Seite sichtbar ist (etwa nach dem Neuladen
    // oder weil die Rückmeldung nicht ankam), wird das nachgeholt.
    if (document.visibilityState === 'visible') daMelden();
    wachHalten();
    zeige();
    ablaufSchritt();
  }, 200);
  lade();

  return () => {
    beendet = true;
    clearInterval(takt);
    document.removeEventListener('visibilitychange', sichtbarkeit);
    window.removeEventListener('pagehide', wegMelden);
    if (wachSperre) wachSperre.release().catch(() => {});
    abmelden();
    if (phase && phase.aufraeumen) phase.aufraeumen();
    live.schliessen();
    rueckfrage.entfernen();
    document.body.dataset.modus = '';
  };
}
