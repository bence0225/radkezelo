// A specifikáció (v0.7, 3. fejezet) táblái. Ha a valós séma eltér, itt és a
// lib/tables.ts-ben kell igazítani.

export type Role = 'ADMIN' | 'FELHASZNALO'
export type MovementType = 'BEVET' | 'KIVET' | 'JAVITAS' | 'SELEJT' | 'LELTAR'

export interface Profile {
  id: string
  email: string
  nev: string
  szerepkor: Role
  aktiv: boolean
}

export interface Location {
  id: number
  nev: string
  aktiv: boolean
}

export interface Category {
  id: number
  nev: string
  lot_kotelezo: boolean
  lejarat_kotelezo: boolean
  /** Ennyi nappal a lejárat előtt jön "Hamarosan lejár" értesítés. */
  lejarat_figyelmeztetes_nap: number
  aktiv: boolean
}

export interface UsagePlace {
  id: number
  nev: string
  aktiv: boolean
}

/** Rendelési hely: honnan rendeltük (beszállító, webshop …). Ugyanolyan egyszerű törzsadat. */
export type OrderPlace = UsagePlace

/** Csomagolási szint (karton, raklap …). A mennyiség a termék alapegységében értendő. */
export interface Packaging {
  id: number
  product_id: number
  nev: string
  mennyiseg: number
  alapertelmezett: boolean
}

export interface Product {
  id: number
  nev: string
  cikkszam: string | null
  mertekegyseg: string
  kategoria_id: number
  min_mennyiseg: number | null
  aktiv: boolean
  kategoriak?: Category | null
  termek_csomagolasok?: Packaging[] | null
}

export interface StockRow {
  id?: number
  product_id: number
  location_id: number
  lot: string | null
  lejarat: string | null
  mennyiseg: number
  products?: (Pick<Product, 'nev' | 'mertekegyseg' | 'min_mennyiseg' | 'cikkszam'> & {
    termek_csomagolasok?: Pick<Packaging, 'nev' | 'mennyiseg'>[] | null
    kategoriak?: Pick<Category, 'lejarat_figyelmeztetes_nap'> | null
  }) | null
  locations?: Pick<Location, 'nev'> | null
}

export interface Movement {
  id: number
  tipus: MovementType
  product_id: number
  location_id: number
  lot: string | null
  lejarat: string | null
  mennyiseg: number
  felhasznalo_id: string
  idopont: string
  egysegar: number | null
  megjegyzes: string | null
  javitott_mozgas_id: number | null
  felhasznalasi_hely_id: number | null
  /** Miben rögzítették (pl. "raklap"), hány darabot, és az akkori átváltás. Alapegységnél null. */
  csomagolas_nev: string | null
  csomagolas_db: number | null
  csomagolas_tartalom: number | null
  /** Rendelésből beérkeztetett bevételezésnél: a rendelés tétele. */
  rendeles_tetel_id?: number | null
  products?: Pick<Product, 'nev' | 'mertekegyseg'> | null
  locations?: Pick<Location, 'nev'> | null
  felhasznalasi_helyek?: Pick<UsagePlace, 'nev'> | null
}

/** Új mozgás. Az időpontot az adatbázis adja (szerveridő), ezért itt nem kell megadni. */
export type NewMovement = Omit<Movement, 'id' | 'idopont' | 'products' | 'locations' | 'felhasznalasi_helyek'>

export type NotificationType = 'ALACSONY' | 'ELFOGYOTT' | 'NEGATIV' | 'LEJAR' | 'LEJART'

/** Készlet-értesítés (alacsony / elfogyott / negatív: DB-trigger; lejár / lejárt: napi ellenőrzés). */
export interface Ertesites {
  id: number
  user_id: string
  tipus: NotificationType
  product_id: number
  location_id: number
  mennyiseg: number
  min_mennyiseg: number | null
  uzenet: string
  letrehozva: string
  olvasva: string | null
  /** Lejárat-értesítésnél: melyik tételről szól. */
  lot: string | null
  lejarat: string | null
}

/** Rendelés. Az állapota a tételekből következik (lásd lib/orders.ts). */
export interface Order {
  id: number
  azonosito: string
  location_id: number
  rendelesi_hely_id: number | null
  rendelve: string
  megjegyzes: string | null
  letrehozta: string | null
  letrehozva: string
  lezarva: string | null
  locations?: Pick<Location, 'nev'> | null
  rendelesi_helyek?: Pick<OrderPlace, 'nev'> | null
  rendeles_tetelek?: Pick<OrderItem, 'id' | 'mennyiseg' | 'beerkezett'>[] | null
}

/** Rendelés tétele. A mennyiség alapegységben; a "beerkezett"-et trigger tartja karban. */
export interface OrderItem {
  id: number
  rendeles_id: number
  product_id: number
  mennyiseg: number
  csomagolas_nev: string | null
  csomagolas_db: number | null
  csomagolas_tartalom: number | null
  beerkezett: number
  products?: (Pick<Product, 'nev' | 'mertekegyseg' | 'cikkszam'> & {
    termek_csomagolasok?: Packaging[] | null
    kategoriak?: Pick<Category, 'lot_kotelezo' | 'lejarat_kotelezo'> | null
  }) | null
}

export type AuditState = 'FOLYAMATBAN' | 'BEKULDVE' | 'JOVAHAGYVA'

/** Leltár (audit) egy lerakaton. Az állapotváltásokat DB-függvények végzik (leltar_*). */
export interface Audit {
  id: number
  location_id: number
  allapot: AuditState
  megjegyzes: string | null
  letrehozta: string | null
  letrehozva: string
  bekuldte: string | null
  bekuldve: string | null
  jovahagyta: string | null
  jovahagyva: string | null
  locations?: Pick<Location, 'nev'> | null
  leltar_tetelek?: Pick<AuditItem, 'konyv_szerint' | 'szamolt'>[] | null
}

/** Leltár tétele: könyv szerinti pillanatkép az indításkor, és a számolt mennyiség (alapegységben). */
export interface AuditItem {
  id: number
  leltar_id: number
  product_id: number
  lot: string | null
  lejarat: string | null
  konyv_szerint: number
  szamolt: number | null
  products?: (Pick<Product, 'nev' | 'mertekegyseg' | 'cikkszam'> & {
    termek_csomagolasok?: Pick<Packaging, 'nev' | 'mennyiseg'>[] | null
  }) | null
}

/** Átruházás két felhasználási hely között (a raktár készletét nem érinti). Mennyiség alapegységben. */
export interface Transfer {
  id: number
  product_id: number
  lot: string | null
  lejarat: string | null
  mennyiseg: number
  honnan_hely_id: number
  hova_hely_id: number
  felhasznalo_id: string
  idopont: string
  megjegyzes: string | null
  csomagolas_nev: string | null
  csomagolas_db: number | null
  csomagolas_tartalom: number | null
  products?: Pick<Product, 'nev' | 'mertekegyseg'> | null
  honnan?: Pick<UsagePlace, 'nev'> | null
  hova?: Pick<UsagePlace, 'nev'> | null
}

/** Egy felhasználási hely tételenkénti összesítője (hely_egyenleg függvény). */
export interface PlaceBalance {
  product_id: number
  lot: string | null
  lejarat: string | null
  kapott: number   // raktárból kivéttel (javításokkal együtt)
  atvett: number   // másik helyről átruházással
  atadott: number  // másik helyre átruházással
  egyenleg: number
}
