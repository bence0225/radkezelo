import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { StockRow } from '../lib/types'
import { Field, Loading } from '../components/ui'
import { matches } from '../lib/search'
import { fmtNum } from '../lib/packaging'
import { PackBreakdown } from '../components/QuantityField'
import { expiryLabel, expiryState } from '../lib/expiry'
import type { ScrapPreset } from './Kivet'

/** Értesítésből érkezve: erre a termékre/lerakatra ugrik a lista. A key kattintásonként új. */
export interface StockFocus { productId: number; locationId: number; key: number }

export default function Keszlet({ focus = null, onScrap }: { focus?: StockFocus | null; onScrap?: (p: Omit<ScrapPreset, 'key'>) => void }) {
  const { locations, isAdmin } = useAuth()
  const [locationId, setLocationId] = useState(focus ? String(focus.locationId) : '')
  const [kereses, setKereses] = useState('')
  const tableRef = useRef<HTMLDivElement>(null)
  const scrolledFor = useRef<number | null>(null)

  // Új értesítésre kattintva a lerakat-szűrő az értesítés lerakatára áll
  const [seenFocusKey, setSeenFocusKey] = useState(focus?.key ?? null)
  if (focus && focus.key !== seenFocusKey) {
    setSeenFocusKey(focus.key)
    setLocationId(String(focus.locationId))
    setKereses('') // a keresés ne rejtse el a kiemelt terméket
  }

  const stock = useQuery(() => {
    let q = supabase.from(T.stock).select('*, products(nev, mertekegyseg, min_mennyiseg, cikkszam, termek_csomagolasok(nev, mennyiseg), kategoriak(lejarat_figyelmeztetes_nap)), locations(nev)')
    if (locationId) q = q.eq('location_id', Number(locationId))
    // Felhasználó csak azt látja, amiből ki tud venni; az Admin a kifogyott (0-s) tételeket is
    if (!isAdmin) q = q.gt('mennyiseg', 0)
    return q.order('product_id').returns<StockRow[]>()
  }, [locationId, isAdmin])

  const rows = stock.data ?? []
  // Termék+lerakat összmennyiség a minimumhoz képest (spec 4.3)
  const totals = new Map<string, number>()
  for (const r of rows) {
    const k = `${r.product_id}:${r.location_id}`
    totals.set(k, (totals.get(k) ?? 0) + r.mennyiseg)
  }
  const isLow = (r: StockRow) => {
    const total = totals.get(`${r.product_id}:${r.location_id}`) ?? 0
    const min = r.products?.min_mennyiseg
    // piros, ha elfogyott (0 vagy régi negatív), vagy elérte/alá esett a minimumnak
    return total <= 0 || (min != null && total <= min)
  }

  // A keresés csak a megjelenítést szűri; a minimum-számítás (fent) a lerakat összes sorát nézi
  const shown = kereses
    ? rows.filter((r) => matches(`${r.products?.nev ?? ''} ${r.products?.cikkszam ?? ''} ${r.lot ?? ''}`, kereses))
    : rows

  const isFocus =(r: StockRow) => focus != null && r.product_id === focus.productId && r.location_id === focus.locationId
  const focusRow = focus ? rows.find(isFocus) : undefined

  // Betöltés után egyszer odagörget a kiemelt termékhez
  useEffect(() => {
    if (!focus || stock.loading || scrolledFor.current === focus.key) return
    const el = tableRef.current?.querySelector('tr.is-focus')
    if (!el) return
    scrolledFor.current = focus.key
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [focus, stock.loading, stock.data])

  return (
    <section>
      <h2>Készlet</h2>
      <div className="filters">
        <Field label="Lerakat">
          <select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">Összes</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>{l.nev}</option>
            ))}
          </select>
        </Field>
        <Field label="Keresés">
          <input
            type="search"
            className="search-input"
            value={kereses}
            onChange={(e) => setKereses(e.target.value)}
            placeholder="Név, cikkszám vagy LOT…"
          />
        </Field>
      </div>
      <Loading loading={stock.loading} error={stock.error} />
      {focus && !stock.loading && !focusRow && (
        <p className="msg muted">Az értesítésben szereplő termékhez ezen a lerakaton nincs készletsor.</p>
      )}
      <div className="table-wrap table-wrap--stack" ref={tableRef}>
        <table className="table-stack">
          <thead>
            <tr><th>Termék</th><th>Lerakat</th><th>LOT</th><th>Lejárat</th><th className="num">Mennyiség</th></tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={`${r.product_id}-${r.location_id}-${r.lot}-${r.lejarat}`} className={[isLow(r) && 'low', isFocus(r) && 'is-focus'].filter(Boolean).join(' ') || undefined}>
                <td className="stack-title wrap" data-label="Termék">{r.products?.nev}</td>
                <td data-label="Lerakat">{r.locations?.nev}</td>
                <td data-label="LOT">{r.lot ?? '—'}</td>
                <td data-label="Lejárat">
                  <Lejarat r={r} onScrap={onScrap} />
                </td>
                <td className="num" data-label="Mennyiség">
                  {/* egyetlen elem, hogy mobilon a kártyanézetben egy cellában maradjon */}
                  <span>
                    {fmtNum(r.mennyiseg)} {r.products?.mertekegyseg}
                    <PackBreakdown qty={r.mennyiseg} base={r.products?.mertekegyseg} packs={r.products?.termek_csomagolasok} />
                  </span>
                </td>
              </tr>
            ))}
            {!stock.loading && !shown.length && (
              <tr><td colSpan={5} className="muted">{rows.length ? 'Nincs a keresésnek megfelelő készletsor.' : 'Nincs készletsor.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// Lejárat a jelölésével: piros "lejárt", sárga "12 nap", és lejáró tételnél Selejtezés link.
// Egyetlen elemben, hogy mobilon a kártyanézetben egy cellában maradjon.
function Lejarat({ r, onScrap }: { r: StockRow; onScrap?: (p: Omit<ScrapPreset, 'key'>) => void }) {
  if (!r.lejarat) return <span>—</span>
  const allapot = r.mennyiseg > 0 ? expiryState(r.lejarat, r.products?.kategoriak?.lejarat_figyelmeztetes_nap) : null
  return (
    <span className="expiry">
      {r.lejarat}
      {allapot && <span className={`expiry__badge expiry__badge--${allapot}`}>{expiryLabel(r.lejarat)}</span>}
      {allapot && onScrap && (
        <button type="button" className="link danger expiry__scrap"
          onClick={() => onScrap({ locationId: r.location_id, productId: r.product_id, lot: r.lot, lejarat: r.lejarat })}>
          Selejtezés
        </button>
      )}
    </span>
  )
}
