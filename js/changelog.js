'use strict';
/**
 * changelog.js – app version and release notes.
 *
 * Releasing a new version:
 *   1. Add an entry at the TOP of RELEASES (newest first) with the version,
 *      date and the changes in Finnish (fi) and English (en).
 *   2. Bump VERSION in sw.js.
 *   3. Update CHANGELOG.md from the same entry.
 * Versioning: 1.0.1 = fix, 1.1.0 = new feature, 2.0.0 = big change.
 *
 * Users who have seen an older version get a one-time "What's new" dialog
 * listing the releases newer than the one they last saw (see ui.js).
 */

const RELEASES = [
  {
    v: '1.3.0',
    date: '30.11.2026',
    fi: [
      'Uusi: äänimerkki, kun laukaisukello käynnistyy uudelleen. Pussituksen jälkeen kuuluu hiljainen tikitys, vuoron vaihtuessa selkeä kaksoisnaksaus. Kuuluu myös live-seuraajalle.',
      'Vikailmoituksen tekniset tiedot ovat nyt kokonaan englanniksi.',
    ],
    en: [
      'New: a sound when the shot clock restarts. A quiet tick after a pot, a clear double click when the turn passes. Also heard by live followers.',
      'The technical details in bug reports are now entirely in English.',
    ],
  },
  {
    v: '1.2.0',
    date: '29.11.2026',
    fi: [
      'Punaisten laskurissa −/+ -napit: − poistaa punaisen ilman pisteitä (esim. virheessä pussiin mennyt), + palauttaa.',
      'Useampi punainen samalla lyönnillä: paina punaista palloa uudelleen. Erillinen nappi poistettu.',
      'Ilmoita viasta -linkki myös pelinäkymässä.',
    ],
    en: [
      'Reds counter now has −/+ buttons: − removes a red without points (e.g. potted in a foul), + puts one back.',
      'Several reds on the same shot: tap the red ball again. The separate button is gone.',
      'Report a bug link also in the match view.',
    ],
  },
  {
    v: '1.1.1',
    date: '29.11.2026',
    fi: [
      'Korjattu: Mitä uutta -ilmoitus näkyy nyt myös niille, jotka käyttivät sovellusta jo ennen päivitystä.',
    ],
    en: ["Fixed: the What's new dialog now also appears for people who used the app before the update."],
  },
  {
    v: '1.1.0',
    date: '29.11.2026',
    fi: [
      'Uusi: Ilmoita viasta (Asetukset). Raportti lähetetään viestinä, ja tekniset tiedot liitetään automaattisesti.',
      'Uusi: Asenna sovellus -nappi. iPhonelle ohje kotivalikkoon lisäämiseen.',
      'Uusi: Mitä uutta -ilmoitus ja versionumero Asetuksissa.',
      'Korjattu: seurantanäkymän kello ei enää välky päivitysten aikana.',
    ],
    en: [
      'New: Report a bug (Settings). The report is sent as a message, with technical details attached automatically.',
      'New: Install app button, with Add to Home Screen instructions for iPhone.',
      "New: What's new dialog and the version number in Settings.",
      'Fixed: the clock in the follower view no longer flickers on updates.',
    ],
  },
  {
    v: '1.0.0',
    date: '29.11.2026',
    fi: [
      'Pelin kirjaus Shoot Out -säännöillä: yksi frame, framekello ja laukaisukello (15 s / 10 s), käsipallo jokaisesta virheestä ja aikarike.',
      'Tiukka pallojärjestys, punaisten laskuri, pöydällä olevat pisteet ja tieto, kun tarvitaan snookereita.',
      'Turnaus: pudotuspeli, uusi arvonta joka kierrokselle ja tilastot.',
      'Live-seuranta: muut seuraavat peliä tai turnausta omalla puhelimellaan QR-koodilla, ilman tiliä.',
      'Äänimerkit ja puhutut kuulutukset, puheäänen valinta.',
      'Suomi ja englanti.',
      'Säädettävät säännöt, ja muutetuista säännöistä näkyy merkki.',
      'Asennus kotivalikkoon, toimii myös ilman verkkoa.',
    ],
    en: [
      'Scoring with Shoot Out rules: one frame, frame clock and shot clock (15 s / 10 s), ball in hand after every foul and shot clock violations.',
      'Strict ball sequence, reds counter, points left on the table and a hint when snookers are needed.',
      'Tournament: knockout with a new random draw every round, plus statistics.',
      'Live following: others follow a game or tournament on their own phone via a QR code, no account needed.',
      'Beeps and spoken announcements, with a choice of voice.',
      'Finnish and English.',
      'Adjustable rules, with a badge when they differ from the official ones.',
      'Install to the home screen; also works offline.',
    ],
  },
];

/** Current app version (the newest release). */
const APP_VERSION = RELEASES[0].v;

/** Release date of the current version. */
const APP_DATE = RELEASES[0].date;

/** Compares version strings: negative if a < b, 0 if equal, positive if a > b. */
const cmpVersion = (a, b) => {
  const pa = String(a).split('.').map(Number),
    pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
};
