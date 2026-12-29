// Táblanevek egy helyen, hogy ha a Supabase-ben másképp hívják őket, itt kelljen átírni.
export const T = {
  users: 'users',
  locations: 'locations',
  userLocations: 'user_locations',
  categories: 'kategoriak',
  products: 'products',
  packagings: 'termek_csomagolasok',
  usagePlaces: 'felhasznalasi_helyek',
  orderPlaces: 'rendelesi_helyek',
  transfers: 'atruhazasok',
  stock: 'stock',
  movements: 'stock_movements',
  notifications: 'ertesitesek',
  orders: 'rendelesek',
  orderItems: 'rendeles_tetelek',
  audits: 'leltarak',
  auditItems: 'leltar_tetelek',
} as const
