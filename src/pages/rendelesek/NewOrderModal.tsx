import { useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { useQuery } from '../../lib/useQuery'
import type { OrderPlace, Product } from '../../lib/types'
import { Field, Modal, Notice } from '../../components/ui'
import { SearchSelect } from '../../components/SearchSelect'
import { productOptions } from '../../lib/search'
import { defaultUnit, fmtNum, packagingFields, round3, unitsOf } from '../../lib/packaging'
import { todayLocal } from '../../lib/expiry'

// Új rendelés (Admin)

interface ItemRow { key: number; productId: string; qty: string; unitName: string }

export function NewOrderModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (azonosito: string) => void }) {
  const { locations } = useAuth()
  const products = useQuery(
    () => supabase.from(T.products).select('id, nev, cikkszam, mertekegyseg, termek_csomagolasok(*)').eq('aktiv', true).order('nev').returns<Product[]>(),
    [],
  )
  const places = useQuery(
    () => supabase.from(T.orderPlaces).select('*').eq('aktiv', true).order('nev').returns<OrderPlace[]>(),
    [],
  )
  const nextKey = useRef(2)
  const [azonosito, setAzonosito] = useState('')
  const [placeId, setPlaceId] = useState('')
  const [locationId, setLocationId] = useState(locations.length === 1 ? String(locations[0].id) : '')
  const [rendelve, setRendelve] = useState(todayLocal)
  const [megjegyzes, setMegjegyzes] = useState('')
  const [items, setItems] = useState<ItemRow[]>([{ key: 1, productId: '', qty: '', unitName: '' }])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const productOf = (id: string) => products.data?.find((p) => String(p.id) === id)
  const update = (key: number, patch: Partial<ItemRow>) => setItems((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const ids = items.map((r) => r.productId)
    if (new Set(ids).size !== ids.length) { setError('Egy termék csak egyszer szerepelhet a rendelésben — add össze a mennyiséget.'); return }
    if (items.some((r) => !(Number(r.qty) > 0))) { setError('Minden tétel mennyiségének 0-nál nagyobbnak kell lennie.'); return }
    setBusy(true)
    const { data, error: orderError } = await supabase.from(T.orders)
      .insert({ azonosito: azonosito.trim(), location_id: Number(locationId), rendelesi_hely_id: placeId ? Number(placeId) : null, rendelve, megjegyzes: megjegyzes.trim() || null })
      .select('id').single()
    if (orderError || !data) {
      setError(orderError?.code === '23505' ? 'Ilyen azonosítójú rendelés már van.' : orderError?.message ?? 'A mentés nem sikerült.')
      setBusy(false)
      return
    }
    const rows = items.map((r) => {
      const p = productOf(r.productId)!
      const units = unitsOf(p.mertekegyseg, p.termek_csomagolasok)
      const unit = units.find((u) => u.nev === r.unitName) ?? units[0]
      const count = Number(r.qty)
      return { rendeles_id: data.id, product_id: p.id, mennyiseg: round3(count * unit.tartalom), ...packagingFields(unit, count) }
    })
    const { error: itemsError } = await supabase.from(T.orderItems).insert(rows)
    if (itemsError) {
      // ne maradjon félkész, tételek nélküli rendelés
      await supabase.from(T.orders).delete().eq('id', data.id)
      setError(itemsError.message)
      setBusy(false)
      return
    }
    setBusy(false)
    onSaved(azonosito.trim())
  }

  return (
    <Modal open={open} title="Új rendelés" onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <div className="form-2col">
          <Field label="Azonosító (rendelésszám)">
            <input value={azonosito} onChange={(e) => setAzonosito(e.target.value)} required />
          </Field>
          <Field label="Rendelés dátuma">
            <input type="date" value={rendelve} onChange={(e) => setRendelve(e.target.value)} required />
          </Field>
        </div>
        <Field label="Honnan rendeltük (rendelési hely)">
          <select value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
            <option value="">— nincs megadva —</option>
            {places.data?.map((h) => <option key={h.id} value={h.id}>{h.nev}</option>)}
          </select>
        </Field>
        {places.data && !places.data.length && (
          <Notice kind="warn">Még nincs rendelési hely — a Törzsadatok → Rendelési helyek fülön veheted fel.</Notice>
        )}
        <Field label="Ide érkezik (lerakat)">
          <select value={locationId} onChange={(e) => setLocationId(e.target.value)} required>
            <option value="">— válassz —</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.nev}</option>)}
          </select>
        </Field>

        <fieldset className="packs">
          <legend>Tételek</legend>
          {items.map((r) => {
            const p = productOf(r.productId)
            const units = p ? unitsOf(p.mertekegyseg, p.termek_csomagolasok) : []
            const unit = units.find((u) => u.nev === r.unitName) ?? units[0]
            const total = unit && r.qty ? round3(Number(r.qty) * unit.tartalom) : 0
            return (
              <div className="order-row" key={r.key}>
                <SearchSelect
                  options={productOptions(products.data)}
                  value={r.productId}
                  onChange={(v) => {
                    const np = productOf(v)
                    update(r.key, { productId: v, unitName: np ? defaultUnit(np.mertekegyseg, np.termek_csomagolasok) : '' })
                  }}
                  placeholder="Termék keresése…"
                  required
                />
                <input aria-label="Mennyiség" type="number" min="0" step="any" placeholder="Menny." value={r.qty} required
                  onChange={(e) => update(r.key, { qty: e.target.value })} />
                {units.length > 1 && unit ? (
                  <select aria-label="Egység" value={unit.nev} onChange={(e) => update(r.key, { unitName: e.target.value })}>
                    {units.map((u) => <option key={u.nev} value={u.nev}>{u.nev}</option>)}
                  </select>
                ) : <span className="order-row__unit muted">{p?.mertekegyseg ?? ''}</span>}
                <button type="button" className="link danger packs__remove" aria-label="Tétel törlése" title="Tétel törlése"
                  disabled={items.length === 1} onClick={() => setItems((prev) => prev.filter((x) => x.key !== r.key))}>×</button>
                {unit?.csomagolas && !!total && <small className="packs__hint">= {fmtNum(total)} {p?.mertekegyseg}</small>}
              </div>
            )
          })}
          <button type="button" className="link"
            onClick={() => setItems((prev) => [...prev, { key: nextKey.current++, productId: '', qty: '', unitName: '' }])}>
            + Tétel hozzáadása
          </button>
        </fieldset>

        <Field label="Megjegyzés (pl. beszállító)">
          <input value={megjegyzes} onChange={(e) => setMegjegyzes(e.target.value)} />
        </Field>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="modal__actions">
          <button type="button" className="link" onClick={onClose}>Mégse</button>
          <button disabled={busy}>Rendelés felvétele</button>
        </div>
      </form>
    </Modal>
  )
}
