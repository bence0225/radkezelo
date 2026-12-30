import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import type { NewMovement, Order, OrderItem } from '../../lib/types'
import { Field, Notice } from '../../components/ui'
import { QuantityField } from '../../components/QuantityField'
import { fmtNum, packagingFields, round3, unitsOf } from '../../lib/packaging'
import { itemMissing, orderedText } from '../../lib/orders'

export function ReceiveForm({ item, order, onCancel, onDone }: { item: OrderItem; order: Order; onCancel: () => void; onDone: (text: string) => void }) {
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
