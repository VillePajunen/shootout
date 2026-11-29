# Jatkokehitys – Snooker Shoot Out

Sovitut, mutta vielä tekemättömät asiat. Jokainen muutos ehdotetaan ja hyväksytään ennen toteutusta.

## Ennen testiryhmän laajentamista

- **Vikailmoitukset Firebaseen.** Nyt raportti lähetetään viestinä (WhatsApp, viesti tai sähköposti), ja raportit ovat eri viestiketjuissa. Laajemmalla porukalla raportit tallennetaan Firebaseen yhteen paikkaan. Tietokannan säännöt sallivat vain raporttien kirjoittamisen, ei lukemista, ja raportit luetaan Firebase-konsolista. Vaatii Firebase-sääntöjen päivityksen.

## Myöhemmin

- **Valmiiksi äänitetyt kuulutukset.** Kuulutukset: "Viisi", "Aika", "Laukaisukello lyhenee", "Viimeinen minuutti" ja "Frame päättyi", suomeksi ja englanniksi. Ne kuuluvat myös iPhonen äänettömässä tilassa ja kuulostavat hyvältä kaikilla laitteilla. Ensin päätetään, äänitetäänkö kuulutukset itse vai tehdäänkö ne koneäänellä.
- **Oma verkkotunnus**, esim. shootout.fi. Mukaan DNS-asetukset, GitHub Pages ja Google Cloudin avainrajauksen päivitys. Mitä aiemmin tehdään, sitä vähemmän pikakuvakkeita ja tallennettuja pelejä katoaa.
- *Optio:* **Siirto kaverin palvelimelle** (sama palvelin kuin kaverin snookerlaskurilla). Tehdään samalla kertaa oman verkkotunnuksen kanssa, koska kummassakin käyttäjien tallennetut tiedot jäävät vanhaan osoitteeseen. Huomioitavaa:
  - voimassa oleva HTTPS-varmenne (ilman sitä offline-tuki, asennus, näytön pitäminen päällä ja jakaminen eivät toimi)
  - uusi osoite Google Cloudin avainrajaukseen, muuten live lakkaa toimimasta
  - vanhaan GitHub Pages -osoitteeseen jätetään sivu, joka ohjaa uuteen osoitteeseen
  - palvelimen pitää olla aina päällä, ja siitä vastaa palvelimen omistaja
- **LICENSE-tiedosto** ("All rights reserved").
- **Sovelluskaupat** (App Store, Google Play), jos käyttäjiä tulee laajemmin. Rakenne on valmiina, ks. ARCHITECTURE.md.
- *Pieni:* iPhonessa luvun ja yksikön väli steppereissä on hieman leveä.

## Testattavaa

- Asenna sovellus -nappi Androidilla.
- Oikea peli ja turnaus hallissa: laukaisukellon riittävyys kirjaamiseen, kirjaamisen sujuvuus, äänien kuuluvuus, näytön pysyminen päällä, akunkulutus, live hallin verkossa ja tilanteet, joita sääntölogiikka ei hoida.
