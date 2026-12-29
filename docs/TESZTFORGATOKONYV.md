# Raktárkezelő – tesztforgatókönyv

SZTE Radiológiai Klinika · élesítés előtti funkcionális teszt

Teszt dátuma: ……………………   Tesztelő(k): ……………………………………   Verzió / commit: ……………

## Hogyan használd

- A tesztek az éles rendszeren futnak, ezért mindenhol a lent létrehozott TESZT adatokat használd, ne valódi termékeket.
- Minden sornál hajtsd végre a lépéseket, majd hasonlítsd össze az eredményt az „Elvárt eredmény” oszloppal. Az „OK / Hiba” oszlopba írj OK-t vagy HIBA-t; hiba esetén a Megjegyzésbe a pontos hibaüzenetet (vagy képernyőkép nevét).
- A sorrend számít: a későbbi fejezetek a korábban felvett teszt adatokra épülnek. Egy fejezeten belül is sorban haladj.
- Két fiók kell: egy Admin és egy Felhasználó (Felhasználó szerepkör, csak a TESZT lerakathoz rendelve; a fiókot a Supabase Authentication felületén kell létrehozni, a szerepkört és a lerakatot a 2. fejezetben állítod be). Ahol a lépés szerepkört ír, azzal a fiókkal jelentkezz be. Érdemes két böngészőben (vagy egy privát ablakban) párhuzamosan belépni.
- A napló (készletmozgások) nem törölhető. A teszt után a TESZT készletet leltárral vagy javítással lehet nullázni, a TESZT terméket pedig inaktiválni (13. fejezet).

## Teszt adatok (az 1–2. fejezetben jönnek létre)

- Lerakat: „TESZT raktár”. Felhasználási helyek: „TESZT hely” és „TESZT hely 2”. Rendelési hely: „TESZT beszállító”.
- Kategória: „TESZT kontraszt” – LOT kötelező, lejárat kötelező, lejárati figyelmeztetés 30 nap.
- Kategória: „TESZT eszköz” – se LOT, se lejárat nem kötelező.
- Termék A: „TESZT kontrasztanyag” (TESZT kontraszt, mértékegység ml, minimum 100, csomagolás: doboz = 50 ml, karton = 10 doboz = 500 ml).
- Termék B: „TESZT kesztyű” (TESZT eszköz, mértékegység db, minimum 20, csomagolás: doboz = 100 db).

## 1. Bejelentkezés és jogosultságok

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 1.1 | Nyisd meg az oldalt kijelentkezve. | A bejelentkező képernyő jelenik meg, más oldal nem érhető el. | ☐ | |
| 1.2 | Jelentkezz be hibás jelszóval. | Érthető hibaüzenet, nem lép be. | ☐ | |
| 1.3 | Jelentkezz be Admin fiókkal. | Belép; a fejlécben a neve és az „Admin” szerepkör látszik. A menüben a Törzsadatok is szerepel. | ☐ | |
| 1.4 | Jelentkezz be Felhasználó fiókkal (másik böngészőben). | Belép; „Felhasználó” szerepkör. A Törzsadatok menüpont NEM látszik. | ☐ | |
| 1.5 | Felhasználó: nézd meg a lerakat-választókat (Készlet, Bevételezés, Kivét). | Csak a hozzá rendelt lerakat(ok) választhatók, más lerakat adatai nem látszanak. | ☐ | |
| 1.6 | Kattints a Kilépés gombra. | Kijelentkezik, a bejelentkező képernyő jelenik meg. | ☐ | |

## 2. Törzsadatok (Admin)

Minden lépés Admin fiókkal.

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 2.1 | Lerakatok fül: vegyél fel „TESZT raktár” lerakatot. | Megjelenik a listában, aktív. | ☐ | |
| 2.2 | Felhasználási helyek fül: vegyél fel „TESZT hely”-et és „TESZT hely 2”-t. | Mindkettő megjelenik a listában. | ☐ | |
| 2.3 | Rendelési helyek fül: vegyél fel „TESZT beszállító”-t, és egy „TESZT régi beszállító”-t, amit utána inaktívra állítasz. | Mindkettő megjelenik a listában; a második „Aktív: nem”. | ☐ | |
| 2.4 | Kategóriák fül: vegyél fel „TESZT kontraszt” kategóriát (LOT és lejárat kötelező, figyelmeztetés 30 nap), és „TESZT eszköz” kategóriát (semmi nem kötelező). | Mindkettő megjelenik a beállított értékekkel. | ☐ | |
| 2.5 | Termékek fül: vegyél fel „TESZT kontrasztanyag” terméket (ml, minimum 100). Csomagolási szintek: doboz = 50 ml, karton = 10 doboz (a tartalom kisebb szinthez képest is megadható). Szokásos beérkezés: karton. | Mentés sikeres; a karton alapegységben 500 ml-ként mentődik, a szintek a terméknél látszanak. | ☐ | |
| 2.6 | Vegyél fel „TESZT kesztyű” terméket (db, minimum 20), csomagolás: doboz = 100. | Mentés sikeres. | ☐ | |
| 2.7 | Próbálj csomagolási szintet üres névvel vagy üres tartalommal menteni. | Nem engedi menteni (kötelező mező). | ☐ | |
| 2.8 | Termék keresése: írd be „teszt kontraszt” (kis/nagybetű, ékezet nélkül is: „kontraszt”, „TESZT KONT”). | A keresés kis- és nagybetűtől, illetve ékezettől függetlenül megtalálja a terméket. | ☐ | |
| 2.9 | Hozz létre egy új fiókot a Supabase Authentication felületén, és jelentkezz be vele. | „Nincs aktív profilod” üzenet: az új fiók alapból inaktív, semmihez nem fér hozzá. A Felhasználók fülön inaktívként jelenik meg. | ☐ | |
| 2.10 | Felhasználók fül: a Felhasználó fióknál kapcsold be az Aktív jelölőt, állítsd be a szerepkört Felhasználóra, és rendeld hozzá csak a „TESZT raktár” lerakatot. | Mentés után a Felhasználó (újratöltés után) csak a TESZT raktárt látja. | ☐ | |
| 2.11 | Szerkessz egy teszt terméket (pl. minimum módosítása), majd állítsd vissza. | A módosítás mentődik és megjelenik a Készletben is. | ☐ | |

## 3. Bevételezés

Alapértelmezés szerint Felhasználó fiókkal, a TESZT raktárba.

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 3.1 | Bevételezés: válaszd a „TESZT kontrasztanyag”-ot LOT és lejárat nélkül, mentsd. | Nem engedi: hibaüzenet, hogy ennél a kategóriánál a LOT (illetve a lejárat) kötelező. | ☐ | |
| 3.2 | Termék: TESZT kontrasztanyag. Nézd meg az egység-választót. | Alapból a „karton” van kiválasztva (szokásos beérkezés); választható a ml és a doboz is. | ☐ | |
| 3.3 | Vegyél be 2 kartont, LOT: „L1”, lejárat: ma + 1 év. | Siker; a felület kiírja, hogy ez 1000 ml. A Készletben 1000 ml jelenik meg, „2 karton” bontással. | ☐ | |
| 3.4 | Vegyél be ugyanebből 1 dobozt, LOT: „L2”, lejárat: ma + 10 nap. | Siker; a Készletben külön sorban 50 ml, L2. (Ez a tétel lejárat közelinek számít – lásd 8. és 9. fejezet.) | ☐ | |
| 3.5 | Vegyél be „TESZT kesztyű”-t: 1 doboz (LOT és lejárat nélkül). | Siker, mert ennél a kategóriánál nem kötelező; a Készletben 100 db. | ☐ | |
| 3.6 | Termékválasztóban keress gépeléssel („kesz”, „kontr”). | A lista szűkül, a találat kiválasztható billentyűzettel (nyilak + Enter) is. | ☐ | |
| 3.7 | Próbálj 0 mennyiséget bevételezni: egyszer alapegységben (ml), egyszer kartonban, egyszer dobozban. | Mindháromszor magyar hibaüzenet: „A mennyiségnek 0-nál nagyobbnak kell lennie.” Nem kerül sor a Naplóba, és értesítés sem jön. (Nyers angol adatbázishiba nem jelenhet meg.) | ☐ | |
| 3.8 | Próbálj negatív mennyiséget bevételezni. | Nem engedi. | ☐ | |

## 4. Rendelések (Bevételezés → Rendelések fül)

A rendelést Admin veszi fel és zárja le, a beérkeztetést a lerakathoz hozzáférő bárki végezheti.

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 4.1 | Admin: + Új rendelés: nézd meg a „Honnan rendeltük (rendelési hely)” választót. | A „TESZT beszállító” választható, az inaktív „TESZT régi beszállító” NEM jelenik meg. | ☐ | |
| 4.2 | Admin: Rendelés felvétele: azonosító „TESZT-001”, honnan: TESZT beszállító, lerakat TESZT raktár, tételek: TESZT kontrasztanyag 3 karton, TESZT kesztyű 2 doboz. | A rendelés megjelenik a listában „Nyitott” állapotban, a „Honnan” oszlopban „TESZT beszállító”. A részleteknél is látszik, honnan rendeltük; a tételeknél a rendelt mennyiség alapegységben és csomagolásban is. | ☐ | |
| 4.3 | Admin: vegyél fel rendelést úgy, hogy egy tétel mennyisége 0. | Nem engedi: „Minden tétel mennyiségének 0-nál nagyobbnak kell lennie.” | ☐ | |
| 4.4 | Admin: próbálj még egy rendelést „TESZT-001” azonosítóval felvenni. | Nem engedi (az azonosító egyedi), vagy egyértelmű hibaüzenet. | ☐ | |
| 4.5 | Felhasználó: nyisd meg a TESZT-001-et, és érkeztess be a kontrasztanyagból 1 kartont (LOT „L3”, lejárat ma + 1 év). | Az állapot „Részben teljesült”; a tételnél 500 / 1500 ml beérkezett, hiány 1000 ml. A Készletben megjelenik az L3 tétel 500 ml-rel. A Naplóban a bevételezés a rendeléshez kötve látszik. | ☐ | |
| 4.6 | Felhasználó: érkeztesd be a teljes kesztyű mennyiséget (2 doboz). | A kesztyű tétel teljesült (zöld pipa). A rendelés még „Részben teljesült”, mert a kontrasztanyagból hiányzik. | ☐ | |
| 4.7 | Felhasználó: próbálj a rendelt mennyiségnél többet beérkeztetni. | Figyelmeztetés: „…több, mint ami hiányzik … a rendelés túlteljesül.” Mentés megengedett (pl. ha a beszállító többet küldött), de csak tudatosan. | ☐ | |
| 4.8 | Admin: Rendelés lezárása (a hiányzó rész nem érkezik meg). | Megerősítést kér; utána „Lezárva” állapot, beérkeztetés nem lehetséges. | ☐ | |
| 4.9 | Admin: Rendelés újranyitása. | Újra „Részben teljesült”, beérkeztetni lehet. | ☐ | |
| 4.10 | Napló: a TESZT-001-ből érkezett egyik bevételezést javítsd (Javítás gomb). | A rendelés beérkezett mennyisége a javítással csökken. | ☐ | |
| 4.11 | Admin: vegyél fel egy „TESZT-002” rendelést, és beérkeztetés nélkül töröld. | Megerősítés után eltűnik. Ha a TESZT-001-et próbálod törölni: „Nem törölhető: már érkezett rá bevételezés. Helyette zárd le.” | ☐ | |
| 4.12 | Rendelések listája: szűrés (Mutasd), keresés azonosítóra és a rendelési hely nevére („beszállító”). | A szűrés és a keresés helyesen szűkíti a listát. | ☐ | |
| 4.13 | Admin: Törzsadatok → Rendelési helyek: próbáld törölni a „TESZT beszállító”-t. | Nem törölhető, mert már van innen rendelés; az üzenet az inaktiválást javasolja. | ☐ | |

## 5. Kivét

Felhasználó fiókkal, a TESZT raktárból.

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 5.1 | Kivét: TESZT kesztyű, felhasználási hely nélkül. | Nem engedi: a felhasználási hely kötelező. | ☐ | |
| 5.2 | Vegyél ki 30 db kesztyűt a „TESZT hely”-re. | Siker; a készlet ennyivel csökken. | ☐ | |
| 5.3 | Vegyél ki kesztyűt doboz egységben (1 doboz) szintén a „TESZT hely”-re. | Siker; 100 db-bal csökken a készlet. | ☐ | |
| 5.4 | Próbálj több kesztyűt kivenni, mint amennyi a készleten van. | Nem engedi: a készlet nem mehet negatívba, hibaüzenet jelenik meg. | ☐ | |
| 5.5 | TESZT kontrasztanyag: nézd meg a „Tétel (LOT / lejárat)” választót. | Látszanak a tételek LOT és lejárat szerint, a mennyiséggel együtt. | ☐ | |
| 5.6 | (Ha van lejárt tétel – lásd 9.4) próbáld a lejárt tételt kiválasztani. | A lejárt tétel nem választható kivételhez (csak selejtezéshez). | ☐ | |
| 5.7 | Vegyél ki 100 ml-t az L1 tételből. | Siker; az L1 tétel 900 ml. | ☐ | |
| 5.8 | Próbálj 0 mennyiséget kivenni (alapegységben és csomagolásban is). | Magyar hibaüzenet: „A mennyiségnek 0-nál nagyobbnak kell lennie.” | ☐ | |
| 5.9 | (Lejárt tétel kell hozzá – lásd 9.4.) Készlet → a lejárt tételnél „Selejtezés” → a Selejtezés fülön átváltás a „Kivét” fülre. | A lejárt tétel NEM marad kiválasztva: a választó a legkorábban lejáró, még jó tételre ugrik (vagy jelzi, hogy csak lejárt tétel van). A lejárt tételt Kivéttel semmilyen úton nem lehet lekönyvelni. | ☐ | |

## 6. Selejtezés (Kivét → Selejtezés fül)

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 6.1 | Selejtezés: TESZT kontrasztanyag, L2 tétel, 50 ml, indok nélkül. | Nem engedi: az indok kötelező. | ☐ | |
| 6.2 | Ugyanez „Teszt: sérült csomagolás” indokkal. | Siker; az L2 tétel 0 lesz. A Naplóban SELEJT típusú sor jelenik meg az indokkal. | ☐ | |
| 6.3 | Próbálj több mennyiséget selejtezni, mint ami a tételen van. | Nem engedi (nem mehet negatívba). | ☐ | |
| 6.4 | Készlet oldalon egy lejárt / lejárat közeli tételnél kattints a „Selejtezés” linkre. | A Selejtezés fül nyílik meg előre kitöltött termékkel és tétellel. | ☐ | |
| 6.5 | Riportok → Időszakos statisztika: nézd meg a TESZT kontrasztanyagot. | A „Selejtezett” oszlopban megjelenik az 50 ml. | ☐ | |
| 6.6 | Vegyél ki 10 ml kontrasztanyagot, majd a Naplóban javítsd (Javítás). Nézd meg újra a statisztikát. | A visszavont 10 ml NEM számít felhasználásnak: a „Felhasznált” érték nem nő (pl. 110 ml marad, nem 120 ml). | ☐ | |

## 7. Átruházás felhasználási helyek között (Kivét → Átruházás fül)

Előfeltétel: az 5. fejezetben a „TESZT hely”-re kivett kesztyű és kontrasztanyag. Felhasználó fiókkal.

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 7.1 | Kivét → Átruházás fül. Honnan: „TESZT hely”. | A termékválasztóban csak az oda került termékek (kesztyű, kontrasztanyag) jelennek meg; a tételnél látszik, mennyi van ott nyilvántartva („itt: … db”). | ☐ | |
| 7.2 | Nézd meg a „Hova” listát. | A kiinduló hely („TESZT hely”) és az inaktív helyek nem választhatók. | ☐ | |
| 7.3 | Honnan: olyan felhasználási hely, ahova még semmi nem került. | Figyelmeztetés: nincs mit átadni; a termékválasztó üres. | ☐ | |
| 7.4 | Ruházz át 30 db kesztyűt: TESZT hely → TESZT hely 2, megjegyzés „Teszt átruházás”. | Megerősítést kér (mennyiség, honnan → hova), majd siker. A „Legutóbbi átruházások” listában megjelenik időponttal, termékkel, LOT-tal, mennyiséggel, honnan → hova, ki végezte, megjegyzéssel. | ☐ | |
| 7.5 | Ruházz át 1 doboz kesztyűt csomagolás egységben. | Siker; a listában 100 db és „1 doboz” látszik. | ☐ | |
| 7.6 | Próbálj több kontrasztanyagot átruházni, mint amennyi a TESZT hely-en nyilvántartva van. | Nem engedi: „…csak … van nyilvántartva”. | ☐ | |
| 7.7 | Próbálj 0 mennyiséget átruházni. | Magyar hibaüzenet: „A mennyiségnek 0-nál nagyobbnak kell lennie.” | ☐ | |
| 7.8 | Nézd meg a TESZT raktár Készletét. | Az átruházás a raktár készletét NEM változtatja meg. | ☐ | |
| 7.9 | Riportok → Leltár ív: „TESZT hely”, majd „TESZT hely 2”. | TESZT hely: a kesztyűnél „Átadva −130” (30 + 100), a nyilvántartás szerinti mennyiség ennyivel kevesebb. TESZT hely 2: „Átvéve +130”, nyilvántartás szerint 130 db. | ☐ | |
| 7.10 | Visszairányú átruházás: 30 db kesztyű TESZT hely 2 → TESZT hely. | Siker; mindkét hely leltárívén frissül az Átvéve / Átadva és a nyilvántartás szerinti mennyiség. | ☐ | |

## 8. Készlet oldal

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 8.1 | Admin: Készlet, TESZT raktár. | Minden TESZT tétel látszik termék, LOT, lejárat szerint; csomagolási bontással (pl. „1 karton + 4 doboz”). | ☐ | |
| 8.2 | Keresés: írd be „kontr”. | Csak a kontrasztanyag sorai maradnak. | ☐ | |
| 8.3 | Vigyél egy terméket a minimum alá vagy pontosan a minimumra (pl. kesztyű: vegyél ki annyit, hogy 20 db maradjon). | A sor pirossal jelölt (minimum elérve). | ☐ | |
| 8.4 | Admin: nézd meg a 0 készletű sort (pl. L2, kiselejtezve). | Az Admin látja a 0-s sort (pirossal). | ☐ | |
| 8.5 | Felhasználó: Készlet, ugyanez. | A Felhasználó NEM látja a 0 készletű sorokat, csak a meglévő tételeket. | ☐ | |
| 8.6 | Nézd meg a lejárati jelöléseket (lejárat ma + 10 nap; illetve ha van, lejárt tétel). | „Hamarosan lejár” (figyelmeztetési időn belül) és „Lejárt” jelölés látszik; lejárat nélküli tételnél nincs jelölés. | ☐ | |

## 9. Értesítések (harang ikon, e-mail)

Az értesítést az érintett lerakathoz tartozó felhasználók kapják. Az e-mail csak akkor megy ki, ha az e-mail küldés be van állítva.

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 9.1 | Kesztyű: vegyél ki annyit, hogy a minimumra (20 db) vagy alá kerüljön. | A harangon új értesítés: alacsony készlet. (Ha be van állítva, e-mail is érkezik.) | ☐ | |
| 9.2 | Vegyél ki minden maradék kesztyűt (0 db). | Új értesítés: elfogyott. | ☐ | |
| 9.3 | Kattints a harangra, majd „Mind olvasott”. | Az értesítések olvasottak lesznek, a számláló eltűnik. | ☐ | |
| 9.4 | Lejárat: a lejárat-ellenőrzés naponta egyszer fut (reggel). Másnap reggel nézd meg az L2/L3 tételre vonatkozó értesítést. Gyorsabb teszthez vegyél be egy tételt tegnapi lejárattal. | A figyelmeztetési időn belüli tételre „hamarosan lejár”, a lejárt tételre „lejárt” értesítés érkezik. | ☐ | |
| 9.5 | Nyitott ablaknál, a másik böngészőben végezz el egy kivételt, ami értesítést vált ki. | Az értesítés frissítés nélkül megjelenik a harangon (élő frissítés). | ☐ | |

## 10. Napló és javítás

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 10.1 | Napló: szűrés termékre (TESZT kontrasztanyag), lerakatra, időszakra. | Csak a megfelelő sorok látszanak, típus szerint (BEVET, KIVET, SELEJT, JAVITAS, LELTAR). | ☐ | |
| 10.2 | Szűrés felhasználóra és felhasználási helyre. | Helyes szűrés. | ☐ | |
| 10.3 | A sorokon nézd meg a csomagolást. | Ahol csomagolásban vettek be vagy ki, ott a csomagolás (pl. 2 karton) is látszik. | ☐ | |
| 10.4 | Javítás egy kivétel soron (Javítás gomb). | Megerősítést kér; új, ellentétes előjelű JAVITAS sor jön létre, az eredeti sor változatlan marad, és „javítva” jelölést kap. A készlet visszaáll. | ☐ | |
| 10.5 | Próbáld ugyanazt a sort még egyszer javítani. | Nem lehetséges (már javítva). | ☐ | |
| 10.6 | Olyan bevételezés javítása, amelynek a mennyiségét már részben kivették. | Nem engedi, mert a készlet negatívba menne. | ☐ | |

## 11. Riportok és leltárív

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 11.1 | Készletmozgás diagram: TESZT kontrasztanyag + TESZT raktár. | A diagram a mozgásokat időrendben mutatja. | ☐ | |
| 11.2 | Időszakos statisztika: időszak = mai nap, lerakat = TESZT raktár. | A teszt termékek felhasznált és selejtezett mennyisége helyes; felhasználási helyre szűrve csak az oda kivett mennyiség látszik. A Javítással visszavont kivét és selejt nem számít bele. | ☐ | |
| 11.3 | Leltár ív: válaszd a „TESZT raktár”-at (Lerakatok csoport). | A tételek listája könyv szerinti mennyiséggel és csomagolási bontással. | ☐ | |
| 11.4 | Nyomtatás (vagy mentés PDF-be) – lehetőleg olyan lerakattal, ahol a lista több oldalas. | Minden oldal tetején fejléc (Leltárív, lerakat, dátum) és oszlopfejléc; minden oldal alján a táblázat alja le van zárva; a végén aláírás-mezők. Menü, gombok nem látszanak. | ☐ | |
| 11.5 | Leltár ív: válaszd a „TESZT hely”-et (Felhasználási helyek csoport). | Tételenként: Raktárból (kivét), Átvéve, Átadva, Nyilvántartás szerint (= raktárból + átvéve − átadva) és üres „Számlált” oszlop. A 7. fejezet átruházásai itt „Átadva”, a „TESZT hely 2” ívén „Átvéve” sorként látszanak. A fejlécben „Felhasználási hely” szerepel. | ☐ | |
| 11.6 | Leltár ív: olyan felhasználási hely, ahova még nem volt kivét. | „Erre a felhasználási helyre még nem került semmi (sem kivéttel, sem átruházással).” üzenet. | ☐ | |

## 12. Leltár / audit (Riportok → Leltár fül)

Előfeltétel: a TESZT raktárban van készlet (pl. kontrasztanyag L1, L3).

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 12.1 | Felhasználó: válaszd a TESZT raktárt, „Leltár indítása”, erősítsd meg. | Megnyílik a leltár „Számolás folyamatban” állapotban; minden 0-nál nagyobb készletű tétel szerepel a könyv szerinti mennyiséggel. | ☐ | |
| 12.2 | Felhasználó: próbálj ugyanarra a lerakatra még egy leltárt indítani (vissza a listához). | Nem engedi: már van egy nyitott leltár. | ☐ | |
| 12.3 | Az első tételnél kattints „= könyv”. | A számolt érték = könyv szerinti, mentve (✓), eltérés: ✓. | ☐ | |
| 12.4 | A második tételnél írj be kevesebbet (pl. 10-zel kevesebbet), és nyomj Entert. | Mentve; a sor piros, az eltérés negatív. A fókusz a következő mezőre ugrik. | ☐ | |
| 12.5 | Ha van harmadik tétel, írj be többet. | A sor sárga, az eltérés pozitív. A fejlécben „x hiány, y többlet”. | ☐ | |
| 12.6 | Próbálj negatív számot beírni. | Nem menti, hibaüzenet. | ☐ | |
| 12.7 | Hagyj egy tételt üresen, és próbáld beküldeni. | A „Beküldés jóváhagyásra” gomb inaktív, amíg nincs minden tétel megszámolva. | ☐ | |
| 12.8 | Leltár közben (másik ablakban) végezz egy kivételt a TESZT raktárból, majd frissítsd a leltárt. | Figyelmeztetés: a leltár indítása óta mozgás történt ezen a lerakaton. | ☐ | |
| 12.9 | Számold meg az összes tételt, és küldd be. | „Jóváhagyásra vár” állapot; a számolt értékek már nem szerkeszthetők. | ☐ | |
| 12.10 | Felhasználó: nézd meg a beküldött leltárt. | Nincs Jóváhagyás gomb; üzenet: Admin jóváhagyására vár. | ☐ | |
| 12.11 | Admin: nyisd meg, és kattints „Visszaküldés javításra”. | Újra „Számolás folyamatban”, a számok szerkeszthetők. | ☐ | |
| 12.12 | Felhasználó: küldd be újra. Admin: Jóváhagyás. | A megerősítés kiírja az eltérések számát. Utána „Jóváhagyva”; az üzenet szerint n korrekció került a naplóba. | ☐ | |
| 12.13 | Nézd meg a Készletet és a Naplót. | A készlet a számolt értékekre állt; a Naplóban LELTAR típusú sorok „Leltár #… eltérés (könyv: x, számolt: y)” megjegyzéssel. | ☐ | |
| 12.14 | Leltár lista. | A leltár „Jóváhagyva”, ki indította / küldte be / hagyta jóvá és mikor; megszámolva x / x; eltérés. | ☐ | |
| 12.15 | Felhasználó: indíts egy új leltárt, majd töröld („Leltár törlése”). | Megerősítés után eltűnik a listából. Beküldött leltárt nem lehet törölni. | ☐ | |

## 13. Általános / felület

| # | Lépések | Elvárt eredmény | OK / Hiba | Megjegyzés |
|---|---|---|:---:|---|
| 13.1 | Maradj bejelentkezve, és 30 percig ne nyúlj semmihez. | A rendszer automatikusan kijelentkeztet (bejelentkező képernyő). | ☐ | |
| 13.2 | Felhasználó: a böngésző fejlesztői eszközeivel (vagy a Napló képernyőn) nézd meg, látszanak-e más kollégák e-mail-címei. | Nem: a Felhasználó csak a neveket látja, e-mail-címet csak az Admin (Törzsadatok → Felhasználók). | ☐ | |
| 13.3 | Kapcsolj sötét módra (téma kapcsoló), nézz végig pár oldalt. | Minden olvasható; a nyomtatás sötét módban is fehér hátterű. | ☐ | |
| 13.4 | Nyisd meg az oldalt telefonon / keskeny ablakban. | A menü és a táblázatok használhatók (görgethetők vagy kártyás nézet). | ☐ | |
| 13.5 | Tetszőleges lenyíló listában keress (termék, lerakat). | A keresés mindenhol ékezet- és kisbetű-független. | ☐ | |
| 13.6 | Teszt vége – takarítás: a TESZT készletet nullázd leltárral, a TESZT termékeket és helyeket inaktiváld vagy töröld (ha engedi). | A TESZT adatok nem zavarják az éles használatot (Felhasználóknál nem látszanak). | ☐ | |

## Hibajegyzék

Ide kerül minden HIBA-val jelölt sor részletesen, hogy javítani lehessen.

| Teszt # | Fiók (Admin / Felh.) | Mi történt (hibaüzenet, képernyőkép neve) | Böngésző / eszköz | Javítva (dátum) |
|---|---|---|---|---|
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |
|  |  |  |  |  |
