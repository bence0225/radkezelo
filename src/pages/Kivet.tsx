import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { NewMovement, Product, StockRow, UsagePlace } from '../lib/types'
import { Field, Loading, Notice } from '../components/ui'
import { SearchSelect } from '../components/SearchSelect'
import { productOptions } from '../lib/search'

export default function Kivet() {
  const { locations, session } = useAuth()
  const products = useQuery(
    () => supabase.from(T.products).select('*').eq('aktiv', true).order('nev').returns<Product[]>(),
    [],
  )
  const usagePlaces = useQuery(
    () => supabase.from(T.usagePlaces).select('*').eq('aktiv', true).order('nev').returns<UsagePlace[]>(),
    [],
  )

  const [locationId, setLocationId] = useState('')
  const [productId, setProductId] = useState('')
  const [stockKey, setStockKey] = useState('')
  const [usagePlaceId, setUsagePlaceId] = useState('')
  const [qty, setQty] = useState('')
  const [megjegyzes, setMegjegyzes] = useState('')
  const [status, setStatus] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // Készletsorok a kiválasztott termék + lerakat párra, legkorábbi lejárat elöl (FIFO javaslat)
  const stock = useQuery(
    () =>
      locationId && productId
        ? supabase
            .from(T.stock)
            .select('*')
            .eq('location_id', Number(locationId))
            .eq('product_id', Number(productId))
            .gt('mennyiseg', 0) // üres (vagy régi, negatív) tételből nem lehet kivenni
            .order('lejarat', { ascending: true, nullsFirst: false })
            .returns<StockRow[]>()
        : Promise.resolve({ data: [] as StockRow[], error: null }),
    [locationId, productId],
  )
  const rows = stock.data ?? []
  // Amíg a felhasználó nem választ, a FIFO szerinti (legkorábban lejáró) tétel az alapértelmezett
  const key = stockKey !== '' ? stockKey : rows.length ? '0' : ''
  const selected = key !== '' ? rows[Number(key)] : undefined
  const product = products.data?.find((p) => String(p.id) === productId)
  const noStock = !!locationId && !!productId && !stock.loading && !rows.length
  const tooMuch = !!selected && Number(qty) > selected.mennyiseg

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!session) return
    const amount = Math.abs(Number(qty))
    // Negatív készlet nem megengedett: csak meglévő tételből, legfeljebb a készletnyit
    // (az adatbázis-trigger is ellenőrzi, lásd migration_no_negative_stock.sql)
    if (!selected) {
      setStatus({ kind: 'error', text: 'Ebből a termékből ezen a lerakaton nincs készlet.' })
      return
    }
    if (amount > selected.mennyiseg) {
      setStatus({ kind: 'error', text: `Ebből a tételből csak ${selected.mennyiseg} ${product?.mertekegyseg ?? ''} van készleten.` })
      return
    }
    setBusy(true)
    setStatus(null)
    const row: NewMovement = {
      tipus: 'KIVET',
      product_id: Number(productId),
      location_id: Number(locationId),
      lot: selected.lot,
      lejarat: selected.lejarat,
      mennyiseg: -amount, // kivét: −
      felhasznalo_id: session.user.id,
      idopont: new Date().toISOString(),
      egysegar: null,
      megjegyzes: megjegyzes.trim() || null,
      javitott_mozgas_id: null,
      felhasznalasi_hely_id: usagePlaceId ? Number(usagePlaceId) : null,
    }
    const { error } = await supabase.from(T.movements).insert(row)
    if (error) setStatus({ kind: 'error', text: error.message })
    else {
      setStatus({ kind: 'ok', text: 'Kivéve.' })
      setQty('')
      setMegjegyzes('')
      setStockKey('') // a kiürült tétel eltűnik a listából: vissza a FIFO-javaslatra
      stock.reload()
    }
    setBusy(false)
  }

  return (
    <section>
      <h2>Kivét</h2>
      <Loading loading={products.loading} error={products.error} />
      <form className="card form" onSubmit={submit}>
        <Field label="Lerakat">
          <select value={locationId} onChange={(e) => { setLocationId(e.target.value); setStockKey('') }} required>
            <option value="">— válassz —</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>{l.nev}</option>
            ))}
          </select>
        </Field>
        <Field label="Termék">
          <SearchSelect
            options={productOptions(products.data)}
            value={productId}
            onChange={(v) => { setProductId(v); setStockKey('') }}
            placeholder="Keresés név vagy cikkszám szerint…"
            required
          />
        </Field>
        <Field label="Tétel (LOT / lejárat)">
          <select value={key} onChange={(e) => setStockKey(e.target.value)} disabled={!rows.length} required>
            {!rows.length && <option value="">nincs készlet</option>}
            {rows.map((r, i) => (
              <option key={`${r.lot}-${r.lejarat}`} value={i}>
                {i === 0 && rows.length > 1 ? '★ FIFO javasolt · ' : ''}
                LOT: {r.lot ?? '—'} · lejárat: {r.lejarat ?? '—'} · készlet: {r.mennyiseg}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Mennyiség${product ? ` (${product.mertekegyseg})` : ''}`}>
          <input
            type="number" min="0" step="any" max={selected?.mennyiseg}
            value={qty} onChange={(e) => setQty(e.target.value)} required
          />
        </Field>
        {noStock && <Notice kind="warn">Ebből a termékből ezen a lerakaton nincs készlet, így nem vehető ki.</Notice>}
        {tooMuch && <Notice kind="error">Ebből a tételből csak {selected?.mennyiseg} {product?.mertekegyseg} van készleten.</Notice>}
        <Field label="Felhasználási hely">
          <select value={usagePlaceId} onChange={(e) => setUsagePlaceId(e.target.value)} required>
            <option value="">— válassz —</option>
            {usagePlaces.data?.map((h) => (
              <option key={h.id} value={h.id}>{h.nev}</option>
            ))}
          </select>
        </Field>
        {usagePlaces.data && !usagePlaces.data.length && (
          <Notice kind="warn">Még nincs aktív felhasználási hely — az Admin a Törzsadatok → Felhasználási helyek fülön veheti fel.</Notice>
        )}
        <Field label="Megjegyzés">
          <input value={megjegyzes} onChange={(e) => setMegjegyzes(e.target.value)} />
        </Field>
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button disabled={busy || noStock || tooMuch}>Kivét</button>
      </form>
    </section>
  )
}
