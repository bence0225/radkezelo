import { useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { NewMovement, Order, OrderItem, OrderPlace, Product } from '../lib/types'
import { Field, Loading, Modal, Notice } from '../components/ui'
import { SearchSelect } from '../components/SearchSelect'
import { PackBreakdown, QuantityField } from '../components/QuantityField'
import { matches, productOptions } from '../lib/search'
import { defaultUnit, fmtNum, packagingFields, round3, unitsOf } from '../lib/packaging'
import { itemDone, itemMissing, ORDER_STATE_LABEL, orderState, type OrderState } from '../lib/orders'
import { todayLocal } from '../lib/expiry'

type Status = { kind: 'ok' | 'warn' | 'error'; text: string }

function StateBadge({ state }: { state: OrderState }) {
  return <span className={`badge badge--${state}`}>{ORDER_STATE_LABEL[state]}</span>
}

// "2 raklap (9 600 db)" — a rendelt mennyiség abban, amiben rendelték
function orderedText(t: OrderItem, base: string) {
  return t.csomagolas_nev && t.csomagolas_db != null
    ? `${fmtNum(t.csomagolas_db)} ${t.csomagolas_nev} (${fmtNum(t.mennyiseg)} ${base})`
    : `${fmtNum(t.mennyiseg)} ${base}`
}

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------

export default function Rendelesek() {
  const { isAdmin } = useAuth()
  const [openId, setOpenId] = useState<number | null>(null)
  const [szuro, setSzuro] = useState<'aktiv' | 'mind'>('aktiv')
  const [kereses, setKereses] = useState('')
  const [newKey, setNewKey] = useState(0) // új kulcs = friss, üres űrlap
  const [newOpen, setNewOpen] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)

  const list = useQuery(
    () => supabase.from(T.orders).select('*, locations(nev), rendelesi_helyek(nev), rendeles_tetelek(id, mennyiseg, beerkezett)')
      .order('rendelve', { ascending: false }).order('id', { ascending: false }).limit(300).returns<Order[]>(),
    [],
  )

  if (openId != null) {
    return <OrderDetail id={openId} onBack={(msg) => { setOpenId(null); setStatus(msg ?? null); list.reload() }} />
  }

  const rows = (list.data ?? [])
    .map((o) => ({ o, state: orderState(o, o.rendeles_tetelek) }))
    .filter(({ o, state }) =>
      (szuro === 'mind' || state === 'nyitott' || state === 'reszben') &&
      (!kereses || matches(`${o.azonosito} ${o.locations?.nev ?? ''} ${o.rendelesi_helyek?.nev ?? ''} ${o.megjegyzes ?? ''}`, kereses)))

  return (
    <div>
      <NewOrderModal
        key={newKey}
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onSaved={(azon) => { setNewOpen(false); setStatus({ kind: 'ok', text: `A(z) ${azon} rendelés felvéve.` }); list.reload() }}
      />

      <div className="filters">
        <Field label="Mutasd">
          <select value={szuro} onChange={(e) => setSzuro(e.target.value as 'aktiv' | 'mind')}>
            <option value="aktiv">Nyitott és részben megérkezett</option>
            <option value="mind">Mind (teljesült és lezárt is)</option>
          </select>
        </Field>
        <Field label="Keresés">
          <input type="search" className="search-input" value={kereses} onChange={(e) => setKereses(e.target.value)}
            placeholder="Azonosító, honnan, lerakat, megjegyzés…" />
        </Field>
      </div>

      <div className="toolbar">
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        {isAdmin && <button type="button" onClick={() => { setNewKey((k) => k + 1); setStatus(null); setNewOpen(true) }}>+ Új rendelés</button>}
      </div>

      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Azonosító</th><th>Honnan</th><th>Lerakat</th><th>Rendelve</th><th>Tételek</th><th>Állapot</th><th></th></tr></thead>
          <tbody>
            {rows.map(({ o, state }) => {
              const items = o.rendeles_tetelek ?? []
              return (
                <tr key={o.id} className="row-click" onClick={() => setOpenId(o.id)}>
                  <td><strong>{o.azonosito}</strong></td>
                  <td>{o.rendelesi_helyek?.nev ?? <span className="muted">—</span>}</td>
                  <td>{o.locations?.nev}</td>
                  <td>{o.rendelve}</td>
                  <td>{items.filter(itemDone).length} / {items.length} megérkezett</td>
                  <td><StateBadge state={state} /></td>
                  <td><button type="button" className="link" onClick={(e) => { e.stopPropagation(); setOpenId(o.id) }}>Megnyitás</button></td>
                </tr>
              )
            })}
            {!list.loading && !rows.length && (
              <tr><td colSpan={7} className="muted">
                {list.data?.length ? 'Nincs a szűrésnek megfelelő rendelés.' : 'Még nincs rendelés.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Új rendelés (Admin)
// ---------------------------------------------------------------------------

interface ItemRow { key: number; productId: string; qty: string; unitName: string }

function NewOrderModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (azonosito: string) => void }) {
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

// ---------------------------------------------------------------------------
// Egy rendelés: tételek, beérkeztetés, lezárás
// ---------------------------------------------------------------------------

function OrderDetail({ id, onBack }: { id: number; onBack: (msg?: Status) => void }) {
  const { isAdmin } = useAuth()
  const order = useQuery(() => supabase.from(T.orders).select('*, locations(nev), rendelesi_helyek(nev)').eq('id', id).returns<Order[]>(), [id])
  const items = useQuery(
    () => supabase.from(T.orderItems)
      .select('*, products(nev, mertekegyseg, cikkszam, termek_csomagolasok(*), kategoriak(lot_kotelezo, lejarat_kotelezo))')
      .eq('rendeles_id', id).order('id').returns<OrderItem[]>(),
    [id],
  )
  const [receiving, setReceiving] = useState<OrderItem | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  const o = order.data?.[0]
  const list = items.data ?? []
  const state = o ? orderState(o, list) : 'nyitott'
  const anyArrived = list.some((t) => t.beerkezett !== 0)

  async function setClosed(closed: boolean) {
    if (!o) return
    if (closed && !window.confirm('Lezárod a rendelést? A hiányzó tételeket a rendszer ezután nem várja, és nem lehet rájuk bevételezni (később újranyitható).')) return
    setBusy(true)
    const { error } = await supabase.from(T.orders).update({ lezarva: closed ? new Date().toISOString() : null }).eq('id', o.id)
    setStatus(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: closed ? 'Rendelés lezárva.' : 'Rendelés újranyitva.' })
    order.reload()
    setBusy(false)
  }

  async function remove() {
    if (!o || !window.confirm(`Biztosan törlöd a(z) ${o.azonosito} rendelést?`)) return
    setBusy(true)
    const { data, error } = await supabase.from(T.orders).delete().eq('id', o.id).select('id')
    setBusy(false)
    if (error) setStatus({ kind: 'error', text: error.code === '23503' ? 'Nem törölhető: már érkezett rá bevételezés. Helyette zárd le.' : error.message })
    else if (!data?.length) setStatus({ kind: 'error', text: 'A törlés nem történt meg (nincs jogosultság).' })
    else onBack({ kind: 'ok', text: `A(z) ${o.azonosito} rendelés törölve.` })
  }

  return (
    <div>
      <button type="button" className="link back-link" onClick={() => onBack()}>← Vissza a rendelésekhez</button>
      <Loading loading={order.loading || items.loading} error={order.error || items.error} />
      {o && (
        <>
          <div className="order-head">
            <h3>Rendelés: {o.azonosito}</h3>
            <StateBadge state={state} />
          </div>
          <dl className="order-meta">
            <div><dt>Honnan</dt><dd>{o.rendelesi_helyek?.nev ?? '—'}</dd></div>
            <div><dt>Lerakat</dt><dd>{o.locations?.nev}</dd></div>
            <div><dt>Rendelve</dt><dd>{o.rendelve}</dd></div>
            {o.megjegyzes && <div><dt>Megjegyzés</dt><dd>{o.megjegyzes}</dd></div>}
          </dl>

          {status && <Notice kind={status.kind}>{status.text}</Notice>}

          <div className="table-wrap">
            <table>
              <thead><tr><th>Termék</th><th className="num">Rendelve</th><th className="num">Beérkezett</th><th className="num">Hiányzik</th><th></th></tr></thead>
              <tbody>
                {list.map((t) => {
                  const base = t.products?.mertekegyseg ?? ''
                  const missing = itemMissing(t)
                  const done = itemDone(t)
                  return (
                    <tr key={t.id} className={done ? 'is-done' : undefined}>
                      <td className="wrap">{t.products?.nev}</td>
                      <td className="num">{orderedText(t, base)}</td>
                      <td className="num">
                        {fmtNum(t.beerkezett)} {base}
                        <PackBreakdown qty={t.beerkezett} base={base} packs={t.products?.termek_csomagolasok} />
                      </td>
                      <td className="num">
                        {done ? <span className="ok">✓ megjött</span> : <>{fmtNum(missing)} {base}<PackBreakdown qty={missing} base={base} packs={t.products?.termek_csomagolasok} /></>}
                      </td>
                      <td>
                        {!o.lezarva && (
                          <button type="button" className={done ? 'link' : undefined} onClick={() => { setStatus(null); setReceiving(t) }}>
                            Beérkeztetés
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {isAdmin && (
            <div className="order-actions">
              {o.lezarva
                ? <button type="button" className="link" disabled={busy} onClick={() => setClosed(false)}>Rendelés újranyitása</button>
                : state !== 'teljesult' && <button type="button" className="link" disabled={busy} onClick={() => setClosed(true)}>Rendelés lezárása (a hiányzó rész nem érkezik meg)</button>}
              {!anyArrived && <button type="button" className="link danger" disabled={busy} onClick={remove}>Rendelés törlése</button>}
            </div>
          )}

          <Modal open={receiving != null} title={`Beérkeztetés: ${receiving?.products?.nev ?? ''}`} onClose={() => setReceiving(null)}>
            {receiving && (
              <ReceiveForm
                key={receiving.id}
                item={receiving}
                order={o}
                onCancel={() => setReceiving(null)}
                onDone={(text) => { setReceiving(null); setStatus({ kind: 'ok', text }); items.reload() }}
              />
            )}
          </Modal>
        </>
      )}
    </div>
  )
}

// Egy tétel beérkeztetése = rendeléshez kötött bevételezés (ugyanazok a szabályok: LOT/lejárat a
// kategória szerint). A hiányzó mennyiséget ajánlja, a rendelt csomagolásban, ha egészre kijön.
function ReceiveForm({ item, order, onCancel, onDone }: { item: OrderItem; order: Order; onCancel: () => void; onDone: (text: string) => void }) {
  const { session } = useAuth()
  const p = item.products
  const base = p?.mertekegyseg ?? ''
  const units = unitsOf(base, p?.termek_csomagolasok)
  const missing = itemMissing(item)
  const ordered = units.find((u) => u.nev === item.csomagolas_nev)
  const suggestInOrdered = !!ordered && missing > 0 && Number.isInteger(round3(missing / ordered.tartalom))

  const [unitName, setUnitName] = useState(suggestInOrdered ? ordered!.nev : base)
  const [qty, setQty] = useState(missing > 0 ? String(suggestInOrdered ? round3(missing / ordered!.tartalom) : missing) : '')
  const [lot, setLot] = useState('')
  const [lejarat, setLejarat] = useState('')
  const [egysegar, setEgysegar] = useState('')
  const [megjegyzes, setMegjegyzes] = useState(`Rendelés: ${order.azonosito}`)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const unit = units.find((u) => u.nev === unitName) ?? units[0]
  const amount = qty ? round3(Math.abs(Number(qty)) * unit.tartalom) : 0
  const lotRequired = p?.kategoriak?.lot_kotelezo ?? false
  const lejaratRequired = p?.kategoriak?.lejarat_kotelezo ?? false

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!session) return
    if (!(amount > 0)) { setError('A mennyiségnek 0-nál nagyobbnak kell lennie.'); return }
    setBusy(true)
    setError(null)
    const count = Math.abs(Number(qty))
    const row: NewMovement = {
      tipus: 'BEVET',
      product_id: item.product_id,
      location_id: order.location_id,
      lot: lot.trim() || null,
      lejarat: lejarat || null,
      mennyiseg: amount,
      felhasznalo_id: session.user.id,
      idopont: new Date().toISOString(),
      egysegar: egysegar ? Number(egysegar) : null,
      megjegyzes: megjegyzes.trim() || null,
      javitott_mozgas_id: null,
      felhasznalasi_hely_id: null,
      rendeles_tetel_id: item.id,
      ...packagingFields(unit, count),
    }
    const { error: insertError } = await supabase.from(T.movements).insert(row)
    setBusy(false)
    if (insertError) setError(insertError.message)
    else onDone(`Beérkeztetve: ${p?.nev} — ${fmtNum(amount)} ${base}.`)
  }

  return (
    <form className="form" onSubmit={submit}>
      <p className="msg muted">
        Rendelve: {orderedText(item, base)} · eddig beérkezett: {fmtNum(item.beerkezett)} {base} · hiányzik: {fmtNum(missing)} {base}
      </p>
      <QuantityField base={base} units={units} qty={qty} onQty={setQty} unit={unit} onUnit={setUnitName} />
      {amount > missing && (
        <Notice kind="warn">
          {missing > 0 ? `Ez ${fmtNum(round3(amount - missing))} ${base}-val több, mint ami hiányzik.` : 'Ebből a tételből már minden megérkezett.'} Mentés után a rendelés túlteljesül.
        </Notice>
      )}
      <Field label={`LOT${lotRequired ? ' *' : ''}`}>
        <input value={lot} onChange={(e) => setLot(e.target.value)} required={lotRequired} />
      </Field>
      <Field label={`Lejárat${lejaratRequired ? ' *' : ''}`}>
        <input type="date" value={lejarat} onChange={(e) => setLejarat(e.target.value)} required={lejaratRequired} />
      </Field>
      <Field label={`Egységár (opcionális, Ft / ${base})`}>
        <input type="number" min="0" step="any" value={egysegar} onChange={(e) => setEgysegar(e.target.value)} />
      </Field>
      <Field label="Megjegyzés">
        <input value={megjegyzes} onChange={(e) => setMegjegyzes(e.target.value)} />
      </Field>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="modal__actions">
        <button type="button" className="link" onClick={onCancel}>Mégse</button>
        <button disabled={busy}>Beérkeztetés</button>
      </div>
    </form>
  )
}
