# Raktárkezelő
**Használati útmutató**

SZTE Radiológiai Klinika

Az útmutató a raktárkezelő webes felületének mindennapi használatát írja le: bevételezés, kivét, átruházás, rendelések, selejtezés, leltár, riportok. A végén külön fejezet szól az Admin feladatairól (törzsadatok, jóváhagyások).

Változat: 2026. december (átruházással)

## Tartalom

- [Újdonságok a 2026. decemberi verzióban](#újdonságok-a-2026-decemberi-verzióban)
- [1. Alapok](#1-alapok)
- [2. Készlet](#2-készlet)
- [3. Bevételezés](#3-bevételezés)
- [4. Rendelések](#4-rendelések)
- [5. Kivét](#5-kivét)
- [6. Selejtezés](#6-selejtezés)
- [7. Napló és javítás](#7-napló-és-javítás)
- [8. Leltár](#8-leltár)
- [9. Riportok](#9-riportok)
- [10. Értesítések](#10-értesítések)
- [11. Admin feladatok – Törzsadatok](#11-admin-feladatok--törzsadatok)
- [12. Gyakori kérdések](#12-gyakori-kérdések)

## Újdonságok a 2026. decemberi verzióban

Az alábbi fejlesztések a klinikai egyeztetés alapján kerültek a rendszerbe. A részletes leírás a hivatkozott fejezetekben található.

### Új funkciók

- **Csomagolás-kezelés** – termékenként több csomagolási szint (doboz, karton, raklap …). Bevételezni, kivenni és rendelni csomagolásban is lehet; a Készlet, a Napló és a leltárív csomagolásra bontva is mutatja a mennyiséget (1.4, 3, 11).
- **Rendelések** – rendelés felvétele tételekkel, beérkeztetés tételenként, állapotkövetés (nyitott / részben teljesült / teljesült / lezárva), lezárás és újranyitás (4).
- **Rendelési helyek** – a Törzsadatokban felvehető, honnan rendelünk; a rendelésnél kiválasztható, a Rendelések táblázatában „Honnan” oszlopként látszik (4, 11).
- **Leltár (audit)** – lerakatonkénti leltár: számolás a felületen, beküldés, Admin-jóváhagyás; az eltérések korrekcióként a Naplóba kerülnek (8).
- **Lejárat-figyelés és selejtezés** – kategóriánként beállítható figyelmeztetési idő, „Hamarosan lejár” / „Lejárt” jelölés a Készletben, napi értesítés; új Selejtezés fül kötelező indokkal, a selejt külön oszlopban a statisztikában (2, 6, 10).
- **Kereső** – minden termékválasztóban és listában gépelve lehet keresni, kis- és nagybetűtől, illetve ékezettől függetlenül (1.5).
- **Átruházás felhasználási helyek között** – pl. Elektív CT → Titkárság; a raktár készletét nem érinti, mindkét hely leltárívén megjelenik (átadva / átvéve) (5.1).
- **Leltárív felhasználási helyekre** – a nyomtatható leltárív felhasználási helyre is kérhető: raktárból kapott, átvett, átadott és nyilvántartás szerinti mennyiség tételenként (8.3).

### Változások a működésben

- **Negatív készlet tiltása** – többet nem lehet kiadni vagy selejtezni, mint ami a tételből van; a Kivét alapból a leghamarabb lejáró tételt ajánlja (5).
- **Piros jelölés és értesítés már a minimumnál** – a Készlet sora akkor is piros, és akkor is jön értesítés, ha a készlet pontosan eléri a minimumot, illetve ha elfogy (2, 10).
- **Kifogyott tételek** – a Felhasználó csak a meglévő (0-nál nagyobb) tételeket látja a Készletben; az Admin a kifogyottakat is (2).
- **Nyomtatás** – a leltárív táblázata minden nyomtatott oldal alján le van zárva (8.3).
- **Biztonság** – 30 perc tétlenség után automatikus kijelentkezés; új fiók csak Admin általi aktiválás után használható; a kollégák e-mail-címét csak az Admin látja; szigorúbb adatbázis- és böngészővédelem.

### Javított hibák

- Lejárt tételt semmilyen úton nem lehet kivenni (a Selejtezésből a Kivét fülre váltva sem); a rendszer az adatbázis szintjén is megakadályozza.
- 0 mennyiségű bevételezés, kivét, selejtezés vagy rendelési tétel nem rögzíthető; csomagolásnál sem jelenik meg többé angol adatbázishiba.
- A Javítással visszavont kivét és selejt nem számít bele az időszakos statisztika felhasznált / selejtezett mennyiségébe.

## 1. Alapok

### 1.1 Belépés

1. Nyisd meg a raktárkezelő címét a böngészőben (számítógépen, tableten vagy telefonon egyaránt működik).
2. Add meg az e-mail címedet és a jelszavadat, majd kattints a **Belépés** gombra.
3. Ha a rendszer azt írja, hogy nincs aktív profilod, szólj egy Adminnak: ő tud felvenni és lerakathoz rendelni.

Kilépni a jobb felső sarokban, a neved melletti **Kilépés** ikonnal lehet. Közös gépen mindig lépj ki.

### 1.2 Szerepkörök

| Szerepkör | Mit tehet |
|---|---|
| **Felhasználó** | A hozzá rendelt lerakat(ok)ban: bevételezés, rendelés beérkeztetése, kivét, selejtezés, leltár számolása és beküldése, napló és riportok megtekintése. |
| **Admin** | Mindent, amit a Felhasználó, minden lerakatban. Ezen felül: törzsadatok (termékek, csomagolások, kategóriák, lerakatok, felhasználási és rendelési helyek, felhasználók), rendelések felvétele és lezárása, leltár jóváhagyása. |

### 1.3 A képernyő felépítése

Felül (telefonon alul) a menü található:

- **Készlet** – mi van most az egyes lerakatokban.
- **Bevételezés** – beérkező áru rögzítése; a **Rendelések** fül is itt van.
- **Kivét** – áru kiadása egy felhasználási helyre; a **Selejtezés** és az **Átruházás** fül is itt van.
- **Napló** – minden készletmozgás visszakereshetően, javítási lehetőséggel.
- **Riportok és leltár** – diagram, statisztika, nyomtatható leltárív; a **Leltár** fül is itt van.
- **Törzsadatok** – csak Adminnak látszik.

Jobb felül található a **harang** (értesítések) és a világos/sötét téma kapcsolója.

### 1.4 Fogalmak

| Fogalom | Jelentés |
|---|---|
| **Lerakat** | Ahol a készletet tároljuk és nyilvántartjuk (raktár). A készlet mindig lerakatonként értendő. |
| **Felhasználási hely** | Ahova az árut kiadjuk (pl. CT, MR, titkárság). Itt nincs raktári készlet; a rendszer azt tartja nyilván, mi került oda (raktárból kapott + más helyről átvett − más helyre átadott). |
| **Átruházás** | Áru átadása az egyik felhasználási helyről a másikra (pl. Elektív CT → Titkárság). A raktár készletét nem érinti. |
| **Rendelési hely** | Ahonnan rendelünk (beszállító, webshop, központi raktár). A rendelésnél választható ki. |
| **Alapegység** | A termék mértékegysége (pl. db, ml). A készlet mindig alapegységben szerepel. |
| **Csomagolás** | Nagyobb egység, pl. doboz = 100 db, karton = 10 doboz. Bevételezni és kiadni csomagolásban is lehet; a rendszer átszámolja. |
| **LOT** | Gyártási tételszám. Bizonyos kategóriáknál kötelező. |
| **Lejárat** | Szavatossági idő. Bizonyos kategóriáknál kötelező; a rendszer figyelmeztet a lejárat előtt. |
| **Tétel** | Egy termék adott LOT-tal és lejárattal. Ugyanabból a termékből több tétel is lehet a raktárban. |

### 1.5 Keresés a listákban

Minden termékválasztó mezőbe gépelni lehet: a lista a beírt szövegre szűkül. A keresés nem érzékeny a kis- és nagybetűre és az ékezetekre („kesztyu” is megtalálja a „Kesztyű”-t), és a cikkszámra is keres. A találatok közt a fel/le nyilakkal lehet mozogni, az **Enter** választ.

## 2. Készlet

A **Készlet** oldal mutatja, mi van most az egyes lerakatokban, termékenként és tételenként (LOT, lejárat).

1. Válaszd ki a lerakatot (ha többhöz is hozzáférsz).
2. A keresőmezőbe írva szűrheted a listát név vagy cikkszám szerint.
3. A mennyiség alatt a csomagolási bontás is látszik, pl. „1 karton + 4 doboz + 30 db”.

### Jelölések

| Jelölés | Jelentés |
|---|---|
| **Piros sor** | A készlet elérte a termékre beállított minimumot, vagy elfogyott. Ideje rendelni. |
| **„Hamarosan lejár”** | A tétel lejárata a kategóriánál beállított figyelmeztetési időn belül van (pl. 30 napon belül). |
| **„Lejárt”** | A tétel lejárt. Kiadni már nem lehet, csak selejtezni – a sorban a **Selejtezés** link egyből oda visz. |

Felhasználóként csak a meglévő (0-nál nagyobb) tételeket látod; az Admin a kifogyottakat is.

## 3. Bevételezés

Beérkező áru rögzítése egy lerakatba. Ha az áru egy rendeléshez tartozik, inkább a **Rendelések** fülön érkeztesd be (4. fejezet), így a rendelés állapota is frissül.

1. Menü: **Bevételezés** → **Bevételezés** fül.
2. Válaszd ki a **lerakatot** és a **terméket** (gépeléssel keresve).
3. Válaszd ki az **egységet**: a rendszer felajánlja, ahogy a termék általában érkezik (pl. karton), de átválthatod darabra/ml-re vagy más csomagolásra.
4. Add meg a **mennyiséget**. A mező alatt látszik, mennyi ez alapegységben (pl. „2 karton = 1000 ml”).
5. Add meg a **LOT**-ot és a **lejáratot**, ha a terméknél kötelező (a rendszer szól, ha hiányzik). Egységár és megjegyzés opcionális.
6. Kattints a **Bevételezés** gombra. A készlet azonnal nő, a mozgás a Naplóba kerül.

> **Tipp:** Ugyanabból a termékből eltérő LOT-tal vagy lejárattal érkező árut külön sorban rögzíts – így a lejárat-figyelés és a kivét is tételenként pontos marad.

## 4. Rendelések

A rendelés követi, mit rendeltünk és abból mi érkezett meg. A rendelést Admin veszi fel, beérkeztetni pedig bárki tud, aki a lerakathoz hozzáfér.

### 4.1 Rendelés felvétele (Admin)

1. Menü: **Bevételezés** → **Rendelések** fül → **+ Új rendelés**.
2. Add meg az **azonosítót** (rendelésszám – egyedinek kell lennie) és a **dátumot**.
3. Válaszd ki, **honnan rendeltük** (rendelési hely). Nem kötelező; ha a lista üres, előbb a Törzsadatok → Rendelési helyek fülön kell felvenni.
4. Válaszd ki a **lerakatot**, ahova az áru érkezik, és ha kell, írj megjegyzést.
5. Vedd fel a tételeket: termék, egység (csomagolás is lehet), mennyiség. Tételt a sor végén lehet törölni.
6. Kattints a **Rendelés felvétele** gombra.

### 4.2 Beérkeztetés

1. A Rendelések listában (itt látszik a **Honnan** oszlop is; a keresés a rendelési hely nevére is talál) kattints a rendelésre (**Megnyitás**).
2. A tételeknél látszik a rendelt, a beérkezett és a hiányzó mennyiség.
3. A beérkezett tételnél kattints a **Beérkeztetés** gombra, add meg a mennyiséget (csomagolásban is), a LOT-ot és a lejáratot (egységár opcionális), majd kattints a lenti **Beérkeztetés** gombra.
4. A rendszer bevételezést rögzít a rendeléshez kötve: a készlet nő, a rendelés állapota frissül.

Ha a rendeltnél többet érkeztetsz be, a rendszer figyelmeztet („a rendelés túlteljesül”), de engedi – pl. ha a beszállító többet küldött.

### 4.3 Állapotok

| Állapot | Jelentés |
|---|---|
| **Nyitott** | Még semmi nem érkezett meg. |
| **Részben teljesült** | Valamennyi már megérkezett, de van még hiányzó mennyiség. |
| **Teljesült** | Minden tétel megérkezett. |
| **Lezárva** | Az Admin lezárta: a hiányzó rész már nem érkezik meg, beérkeztetni nem lehet. Az Admin újra is nyithatja. |

Rendelést csak addig lehet törölni, amíg semmi nem érkezett rá; utána le kell zárni. Hibás beérkeztetést a Naplóban lehet javítani – ez a rendelés beérkezett mennyiségét is visszacsökkenti.

## 5. Kivét

Áru kiadása egy lerakatból egy felhasználási helyre (pl. Norbi átviszi az MR-be).

1. Menü: **Kivét** → **Kivét** fül.
2. Válaszd ki a **lerakatot**, a **terméket** és a **felhasználási helyet** (kötelező).
3. Ha a terméknek több tétele van, válaszd ki a **tételt** (LOT / lejárat). Érdemes a leghamarabb lejárót kiadni először.
4. Válaszd ki az egységet, és add meg a **mennyiséget**.
5. Kattints a **Kivét** gombra. A készlet csökken, a mozgás a Naplóba kerül.

> **Figyelem:** Többet nem lehet kiadni, mint amennyi a készleten van – a rendszer ilyenkor hibát jelez. Ha a valóságban mégis van az áruból, előbb a bevételezést kell pótolni (vagy leltárral korrigálni).

Lejárt tételt nem lehet kiadni; azt selejtezni kell.

### 5.1 Átruházás felhasználási helyek között

Ha egy felhasználási helyről viszünk át árut egy másikra (pl. az Elektív CT-ből a Titkárságra), azt **átruházásként** kell rögzíteni. A raktár készlete nem változik, de mindkét hely nyilvántartásában és leltárívén megjelenik: a kiinduló helynél „Átadva”, a célhelynél „Átvéve”.

1. Menü: **Kivét** → **Átruházás** fül.
2. Válaszd ki, **honnan** (kiinduló felhasználási hely) és **hova** (cél felhasználási hely) kerül az áru.
3. Válaszd ki a **terméket** – a lista csak azokat mutatja, amik a kiinduló helyre már odakerültek – és a **tételt** (LOT / lejárat). A tétel mellett látszik, mennyi van ott nyilvántartva.
4. Add meg a **mennyiséget** (csomagolásban is lehet), és ha kell, írj megjegyzést (pl. ki vette át).
5. Kattints az **Átruházás** gombra, és erősítsd meg.

A rögzített átruházások a fül alján, a **Legutóbbi átruházások** listában látszanak (ki, mikor, mit, honnan hova). Többet nem lehet átadni, mint amennyi a kiinduló helyen nyilvántartva van. Átruházást nem lehet törölni: tévedés esetén rögzíts egy visszairányú átruházást.

## 6. Selejtezés

Lejárt, sérült vagy más okból használhatatlan áru kivezetése a készletből.

1. Menü: **Kivét** → **Selejtezés** fül (vagy a Készlet oldalon egy lejárt / hamarosan lejáró sor **Selejtezés** linkje, ami előre kitölti a terméket és a tételt).
2. Válaszd ki a lerakatot, a terméket és a tételt, majd add meg a mennyiséget.
3. Írd be a **selejtezés okát** (kötelező), pl. „lejárt”, „sérült csomagolás”.
4. Kattints a **Selejtezés** gombra. A selejtezett mennyiség a riportokban külön oszlopban látszik.

## 7. Napló és javítás

A **Napló** minden készletmozgást tartalmaz: ki, mikor, mit, mennyit, melyik lerakatban, honnan / hova. Szűrni lehet termékre, lerakatra, felhasználóra, felhasználási helyre és időszakra.

| Típus | Jelentés |
|---|---|
| **BEVET** | Bevételezés (rendelésből is). |
| **KIVET** | Kivét egy felhasználási helyre. |
| **SELEJT** | Selejtezés, az okkal együtt. |
| **JAVITAS** | Egy hibás sor javítása (ellentétes előjelű sor). |
| **LELTAR** | Leltár utáni korrekció (jóváhagyott eltérés). |

### Hibás rögzítés javítása

1. Keresd meg a hibás sort a Naplóban.
2. Kattints a sor végén a **Javítás** gombra, és erősítsd meg.
3. A rendszer egy ellentétes előjelű javító sort rögzít, így a készlet visszaáll. Az eredeti sor megmarad, „javítva” jelöléssel.
4. Ha kell, rögzítsd újra helyesen (bevételezés / kivét).

> **Tipp:** A napló sorai soha nem törölhetők és nem írhatók át – így mindig visszakövethető, mi történt. Ezért javítani is csak új sorral lehet.

## 8. Leltár

A leltár a lerakat tényleges készletét veti össze a nyilvántartással. A folyamat: **indítás → számolás → beküldés → Admin-jóváhagyás**.

### 8.1 Leltár indítása és számolás

1. Menü: **Riportok és leltár** → **Leltár** fül.
2. Válaszd ki a lerakatot, és kattints a **Leltár indítása** gombra. A rendszer ekkor rögzíti a könyv szerinti készletet minden tételre.
3. Számold meg a polcon az árut, és minden sorba írd be a **számolt** mennyiséget. A mentés automatikus, amikor kilépsz a mezőből; az **Enter** ment és a következő sorra ugrik.
4. Ha egy tételnél pontosan annyi van, amennyi a könyv szerint, kattints a **„= könyv”** gombra.
5. Az eltérés azonnal látszik: **piros** sor = hiány, **sárga** sor = többlet, ✓ = egyezik.
6. Ha minden sort megszámoltál, kattints a **Beküldés jóváhagyásra** gombra. Ezután a számok már nem módosíthatók.

> **Figyelem:** Leltár közben lehetőleg ne legyen bevételezés vagy kivét az adott lerakatban. Ha mégis volt, a rendszer figyelmeztet, mert ez hamis eltérést okozhat.

Egy lerakatban egyszerre csak egy nyitott leltár lehet. A még be nem küldött leltárt az indítója vagy egy Admin törölheti.

### 8.2 Jóváhagyás (Admin)

1. Nyisd meg a „Jóváhagyásra vár” állapotú leltárt.
2. Nézd át az eltéréseket. Ha valami gyanús, kattints a **Visszaküldés javításra** gombra – ekkor újra lehet számolni.
3. Ha rendben van, kattints a **Jóváhagyás** gombra. A készlet a számolt értékekre áll, minden eltérés LELTAR korrekcióként a Naplóba kerül.

### 8.3 Papíros leltárív

Ha papíron számoltok: **Riportok** fül → **Leltár ív** → válaszd ki a lerakatot vagy felhasználási helyet → **Nyomtatás**. Az íven szerepel a könyv szerinti mennyiség, egy üres „Számlált” oszlop és az aláírás-mezők. Felhasználási helynél tételenként látszik, mennyi jött a raktárból, mennyit vettek át más helyről, mennyit adtak át más helyre, és ezekből a nyilvántartás szerinti mennyiség. (A tényleges felhasználást a rendszer még nem követi; ez a betegintegrációval jön.)

## 9. Riportok

- **Készletmozgás diagram** – egy termék készletének alakulása egy lerakatban az idő függvényében.
- **Időszakos statisztika** – adott időszakban termékenként a felhasznált és a selejtezett mennyiség, valamint a költség (ha volt egységár). Szűrhető lerakatra és felhasználási helyre.
- **Leltár ív** – nyomtatható ív a számoláshoz (8.3).

## 10. Értesítések

A jobb felső **harang** mutatja az új értesítéseket (a szám az olvasatlanokat). Az értesítések frissítés nélkül, azonnal megjelennek. Ha be van állítva, e-mailben is megérkeznek.

| Értesítés | Mikor jön |
|---|---|
| **Alacsony készlet** | Egy termék készlete elérte a minimumot. |
| **Elfogyott** | Egy termék készlete 0 lett. |
| **Hamarosan lejár** | Egy tétel a figyelmeztetési időn belülre került (naponta egyszer, reggel ellenőrzi a rendszer). |
| **Lejárt** | Egy tétel lejárt. |

Az értesítésre kattintva olvasottá válik, és a rendszer a megfelelő oldalra visz (pl. a Készletre). A **Mind olvasott** gomb mindet egyszerre olvasottnak jelöli.

## 11. Admin feladatok – Törzsadatok

A **Törzsadatok** menü csak Adminnak látszik. Fülei:

### Termékek

- Név, cikkszám (EOS, opcionális), kategória, mértékegység, **minimum mennyiség** (ennél piros a Készlet és ekkor jön értesítés), aktív/inaktív.
- **Csomagolási szintek**: pl. doboz = 100 db, karton = 10 doboz, raklap = 48 karton. A tartalom egy kisebb szinthez képest is megadható; a rendszer alapegységre számolja át.
- **Szokásos beérkezés**: ezt az egységet ajánlja fel a Bevételezés.
- Használatban lévő terméket törlés helyett inkább inaktiválj – így a napló és a riportok épek maradnak.

### Kategóriák

- **LOT kötelező**, **Lejárat kötelező**: bevételezéskor ezek nélkül nem lehet menteni.
- **Lejárati figyelmeztetés (nap)**: ennyi nappal a lejárat előtt jelez a rendszer.

### Lerakatok, felhasználási helyek, rendelési helyek

- Lerakat = ahol készletet tartunk; felhasználási hely = ahova kiadunk (CT, MR, titkárság …); rendelési hely = ahonnan rendelünk (beszállító, webshop …).
- Mindháromnál: név és aktív/inaktív. Amire már hivatkozik valami (mozgás, rendelés), az nem törölhető, csak inaktiválható; az inaktív elem nem jelenik meg a választólistákban.

### Felhasználók

1. Új kolléga fiókját a Supabase felületén (Authentication) kell létrehozni vagy meghívni. Automatikusan megjelenik a Felhasználók listában, de biztonsági okból **inaktívként**: amíg nem aktiválod, semmihez nem fér hozzá.
2. Kapcsold be nála az **Aktív** jelölőt.
3. Állítsd be a **szerepkörét** (Felhasználó / Admin) és a **hozzárendelt lerakatokat**. Felhasználó csak ezeket látja.
4. Kilépő kolléga fiókját inaktiváld vagy töröld.

### További Admin teendők

- Rendelések felvétele, lezárása, újranyitása, törlése (4. fejezet).
- Beküldött leltárak jóváhagyása vagy visszaküldése (8.2).

## 12. Gyakori kérdések

| Kérdés / hibaüzenet | Mit tegyél |
|---|---|
| „A készlet nem mehet negatívba” | Többet próbálsz kiadni, mint amennyi van. Ellenőrizd a tételt (LOT / lejárat) és a mennyiséget; ha a polcon tényleg több van, hiányzik egy bevételezés. |
| „A mennyiségnek 0-nál nagyobbnak kell lennie” | 0 mennyiséget nem lehet rögzíteni (sem alapegységben, sem csomagolásban). Írd be a tényleges mennyiséget. |
| „A LOT / lejárat megadása kötelező” | Ennél a termékkategóriánál ezek nélkül nem lehet bevételezni. A csomagoláson megtalálod. |
| „Nincs aktív profilod” | A fiókod még nincs aktiválva, vagy inaktívra állították. Kérd meg egy Admint, hogy aktiválja. |
| Kijelentkeztetett a rendszer | Biztonsági okból 30 perc tétlenség után automatikusan kijelentkeztet (közös gépeken ne maradjon nyitva). Lépj be újra. |
| Nem látok egy lerakatot | Nem vagy hozzá rendelve. Kérd egy Admintól. |
| Nem látom a 0 készletű terméket | Felhasználóként a kifogyott tételek rejtve vannak; az Admin látja őket. |
| Rossz mennyiséget rögzítettem | Napló → a sor **Javítás** gombja, majd rögzítsd újra helyesen. |
| Lejárt tételt nem tudok kiadni | Lejárt áru nem adható ki; selejtezd (6. fejezet). |
| Rossz helyre ruháztam át | Átruházást nem lehet törölni: rögzíts egy visszairányú átruházást (a célhelyről vissza a kiinduló helyre). |
| „Nincs elég a kiinduló helyen” | A kiinduló helyen nyilvántartva ennél kevesebb van ebből a tételből. Ellenőrizd a tételt (LOT / lejárat), vagy előbb vigyél oda Kivéttel a raktárból. |
| „Lezárt rendelésre nem lehet bevételezni” | Kérd az Admint, hogy nyissa újra a rendelést. |
| „Ezen a lerakaton már van egy nyitott leltár” | Előbb azt kell befejezni (beküldeni és jóváhagyatni) vagy törölni. |
