import { useState } from 'react'
import { LocationsAdmin } from './torzsadatok/LocationsAdmin'
import { OrderPlacesAdmin, UsagePlacesAdmin } from './torzsadatok/PlaceListAdmin'
import { CategoriesAdmin } from './torzsadatok/CategoriesAdmin'
import { ProductsAdmin } from './torzsadatok/ProductsAdmin'
import { UsersAdmin } from './torzsadatok/UsersAdmin'

// Admin-only CRUD a törzsadatokhoz (spec 4.5). A hozzáférés két szinten védett:
// (1) az App.tsx navigációja eleve csak Adminnak mutatja ezt a képernyőt,
// (2) a Supabase RLS policy-k (schema.sql) is kizárólag Adminnak engedik az
// insert/update-et ezeken a táblákon — tehát a védelem akkor is áll, ha valaki
// megkerülné a felületet.
//
// Minden fül külön fájlban: src/pages/torzsadatok/

const TABS = [
  { key: 'products', label: 'Termékek' },
  { key: 'locations', label: 'Lerakatok' },
  { key: 'categories', label: 'Kategóriák' },
  { key: 'usagePlaces', label: 'Felhasználási helyek' },
  { key: 'orderPlaces', label: 'Rendelési helyek' },
  { key: 'users', label: 'Felhasználók' },
] as const

export default function Torzsadatok() {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('products')

  return (
    <section>
      <h2>Törzsadatok</h2>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={t.key === tab ? 'active' : ''} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>
      {tab === 'products' && <ProductsAdmin />}
      {tab === 'locations' && <LocationsAdmin />}
      {tab === 'categories' && <CategoriesAdmin />}
      {tab === 'usagePlaces' && <UsagePlacesAdmin />}
      {tab === 'orderPlaces' && <OrderPlacesAdmin />}
      {tab === 'users' && <UsersAdmin />}
    </section>
  )
}
