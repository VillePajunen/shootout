# Snooker Shoot Out – julkaisuohje

Sovellus on tavallinen verkkosovellus (PWA). Se toimii selaimessa, sen voi lisätä kotivalikkoon ja se toimii ilman verkkoa. Live-seuranta tarvitsee verkon ja Firebasen.

Kertaluontoinen asennus vie noin 20 minuuttia. Kaverit eivät tarvitse tiliä.

---

## Vaihe 1: Julkaisu GitHub Pagesiin (noin 10 min)

1. Luo tili osoitteessa github.com, jos sinulla ei vielä ole.
2. Valitse oikeasta yläkulmasta **+** → **New repository**.
   - Repository name: `shootout`
   - Valitse **Public**.
   - Paina **Create repository**.
3. Valitse avautuvalla sivulla **uploading an existing file**.
4. Pura zip-paketti ja raahaa **kaikki tiedostot ja kansiot** (`index.html`, `config.js`, `js/`, `fonts/`, `icons/` ja niin edelleen) selaimeen. Kansio `shootout` itsessään ei tule mukaan, vain sen sisältö.
5. Paina **Commit changes**.
6. Valitse **Settings** → **Pages**.
   - Source: **Deploy from a branch**
   - Branch: **main**, kansio **/ (root)** → **Save**
7. Odota pari minuuttia. Sovellus on tämän jälkeen osoitteessa
   `https://KÄYTTÄJÄNIMESI.github.io/shootout/`

Laskuri toimii tässä vaiheessa jo kokonaan, livea lukuun ottamatta.

## Vaihe 2: Live-seuranta Firebaseen (noin 10 min)

1. Mene osoitteeseen console.firebase.google.com ja kirjaudu Google-tililläsi.
2. Valitse **Create a project** ja anna nimeksi `shootout`. Google Analyticsia ei tarvita, joten kytke se pois.
3. Valitse vasemmasta valikosta **Build** → **Realtime Database** → **Create database**.
   - Sijainniksi **Belgium (europe-west1)**.
   - Valitse **Start in locked mode**.
4. Avaa välilehti **Rules**. Poista sieltä kaikki ja liitä tilalle tiedoston `database.rules.json` sisältö. Paina **Publish**.
5. Valitse vasemmasta yläkulmasta ratas → **Project settings** → **Your apps** → web-kuvake **`</>`**.
   - Nimeksi `shootout`. Firebase Hostingia ei tarvita.
   - Paina **Register app**.
6. Kopioi näytölle tuleva `firebaseConfig = { ... }` -lohko.
7. Avaa GitHubissa tiedosto `config.js` ja valitse kynäkuvake (Edit). Korvaa rivi
   `window.FIREBASE_CONFIG = null;`
   tällä:
   `window.FIREBASE_CONFIG = { ...kopioimasi sisältö... };`
   Tarkista, että mukana on rivi `databaseURL`. Jos sitä ei ole, kopioi osoite Realtime Database -sivun yläreunasta.
8. Paina **Commit changes**. Muutos on käytössä parin minuutin päästä.

Testaa: avaa sovellus puhelimella → **Jaa** → **Aloita live**. Skannaa toisella laitteella QR-koodi "Seuraa peliä".

Firebase-avaimet näkyvät sovelluksen koodissa, ja se on Firebasen verkkosovelluksissa normaalia. Tietokantaa suojaavat säännöt (vaihe 2.4). Ilmainen Spark-taso riittää hyvin pienelle porukalle.

## Testiympäristö

Uusi versio testataan ensin erillisellä testisivulla **villepajunen.github.io/shootout-test/**. Vasta kun se toimii, sama versio julkaistaan oikeaan sovellukseen.

**Kertaluontoinen asennus:**
1. Luo GitHubiin uusi julkinen repo `shootout-test`.
2. Lataa sinne puretun **shootout-test.zip**-paketin koko sisältö. Paketin config.js:ssä on valmiina `APP_ENV = "test"`.
3. Ota Pages käyttöön: Settings → Pages → main / (root) → Save.

Testisivun tunnistaa keltaisesta **TESTI**-merkistä vasemmassa alakulmassa. Testisivun pelit ja asetukset tallentuvat erilleen oikean sovelluksen tiedoista. Live-seuranta toimii molemmissa samalla Firebasella.

**Julkaisu:**
1. Lataa uudet tiedostot ensin **shootout-test**-repoon ja testaa ne.
2. Kun kaikki toimii, lataa samat tiedostot **shootout**-repoon.
3. **config.js:ää ei ladata kumpaankaan.** Kummassakin repossa on oma config.js.



Kun saat uuden version:

1. GitHubissa valitse **Add file** → **Upload files**.
2. Raahaa muuttuneet tiedostot ja paina **Commit changes**. Samannimiset tiedostot korvautuvat.
3. **Älä korvaa `config.js`:ää**, ellei sitä erikseen pyydetä. Muuten Firebase-asetukset häviävät.

Puhelimet hakevat uuden version, kun sovellus avataan seuraavan kerran verkossa.

## Kaverien kanssa

- Sovelluksen **Jaa**-napissa on kaksi QR-koodia:
  - **Sovelluksen linkki** avaa laskurin. Sen voi lisätä kotivalikkoon: iPhonessa Safari → Jaa → Lisää Koti-valikkoon, Androidilla Chrome → ⋮ → Lisää aloitusnäytölle.
  - **Seuraa peliä / turnausta** avaa suoraan live-seurannan.
- Jokaisen pelit ja turnaukset tallentuvat vain hänen omaan laitteeseensa. Live näyttää kirjaajan tilanteen muille.

## Tietoturva

- Pelikoodin tietävä voi seurata peliä. Seuranta on tarkoitettu kaveriporukalle eikä ole salainen.
- Kukaan muu kuin pelin aloittaja ei voi muuttaa käynnissä olevaa peliä, sillä säännöt sallivat sen vain aloittavalle laitteelle. Vanhan pelikoodin voi ottaa uuteen käyttöön 6 tunnin jälkeen.

---

## Myöhemmin: sovelluskaupat

Rakenne on tehty niin, ettei mikään estä sovelluksen paketoimista App Storeen tai Google Playhin, esimerkiksi Capacitor-työkalulla:

- Kaikki tiedostot ovat paikallisia: fontit, kirjastot ja ikonit ovat mukana, eikä sovellus käytä ulkoisia CDN-palveluita.
- Polut ovat suhteellisia, ja sovellus toimii ilman verkkoa.
- Tila tallentuu laitteen omaan muistiin (localStorage).
- `config.js` sisältää kohdan `APP_URL`. Kauppaversiossa siihen tulee julkinen verkko-osoite, jotta QR-koodit osoittavat oikeaan paikkaan.

Kauppaversiota varten tarvitaan lisäksi:
- Kehittäjätilit: Apple 99 USD vuodessa, Google Play 25 USD kertamaksu. Google Playn uusilla henkilötileillä vaaditaan 14 päivän suljettu testi vähintään 12 testaajalla.
- iOS-käännökseen Mac ja Xcode tai pilvikäännöspalvelu.
- Tietosuojaseloste, kauppakuvat ja tukiosoite.
- Natiiveja lisäominaisuuksia, kuten tärinät ja näytön pitäminen päällä natiivisti. Apple hylkää helposti pelkän verkkosivukääreen.
