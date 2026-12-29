import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { NewMovement, Product } from '../lib/types'
import { Field, Loading, Notice } from '../components/ui'
import { SearchSelect } from '../components/SearchSelect'
import { productOptions } from '../lib/search'
import { QuantityField } from '../components/QuantityField'
import Rendelesek from './Rendelesek'
import { defaultUnit, fmtNum, packagingFields, round3, unitsOf } from '../lib/packaging'

function BevetelezesForm() {
  const { locations, session } = useAuth()
  const products = useQuery(
    () => supabase.from(T.products).select('*, kategoriak(*), termek_csomagolasok(*)').eq('aktiv', true).order('nev').returns<Product[]>(),
    [],
  )

  const [locationId, setLocationId] = useState('')
  const [productId, setProductId] = useState('')
  const [qty, setQty] = useState('')
  const [unitName, setUnitName] = useState('')
  const [lot, setLot] = useState('')
  const [lejarat, setLejarat] = useState('')
  const [egysegar, setEgysegar] = useState('')
  const [megjegyzes, setMegjegyzes] = useState('')
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const product = products.data?.find((p) => String(p.id) === productId)
  // A LOT/lejárat kötelezettség a termék kategóriáján dől el (spec 4.1)
  const lotRequired = product?.kategoriak?.lot_kotelezo ?? false
  const lejaratRequired = product?.kategoriak?.lejarat_kotelezo ?? false
  // Egység: alapegység vagy csomagolás; termékváltáskor a "szokásos beérkezés" az alapértelmezett
  const units = product ? unitsOf(product.mertekegyseg, product.termek_csomagolasok) : []
  const unit = units.find((u) => u.nev === unitName) ?? units[0]

  function selectProduct(id: string) {
    setProductId(id)
    const p = products.data?.find((x) => String(x.id) === id)
    setUnitName(p ? defaultUnit(p.mertekegyseg, p.termek_csomagolasok) : '')
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!session || !unit) return
    const count = Math.abs(Number(qty))
    const amount = round3(count * unit.tartalom) // a készlet alapegységben számol
    if (!(amount > 0)) {
      setStatus({ kind: 'error', text: 'A mennyiségnek 0-nál nagyobbnak kell lennie.' })
      return
    }
    setBusy(true)
    setStatus(null)
    const row: NewMovement = {
      tipus: 'BEVET',
      product_id: Number(productId),
      location_id: Number(locationId),
      lot: lot.trim() || null,
      lejarat: lejarat || null,
      mennyiseg: amount, // bevét: +
      felhasznalo_id: session.user.id,
      idopont: new Date().toISOString(),
      egysegar: egysegar ? Number(egysegar) : null,
      megjegyzes: megjegyzes.trim() || null,
      javitott_mozgas_id: null,
      felhasznalasi_hely_id: null,
      ...packagingFields(unit, count),
    }
    // A stock tábla frissítését az adatbázis-trigger végzi (spec 5. fejezet)
    const { error } = await supabase.from(T.movements).insert(row)
    if (error) setStatus({ kind: 'error', text: error.message })
    else {
      setStatus({ kind: 'ok', text: unit.csomagolas ? `Bevételezve: ${fmtNum(count)} ${unit.nev} = ${fmtNum(amount)} ${units[0].nev}.` : 'Bevételezve.' })
      setQty('')
      setLot('')
      setLejarat('')
      setEgysegar('')
      setMegjegyzes('')
    }
    setBusy(false)
  }

  return (
    <>
      <Loading loading={products.loading} error={products.error} />
      <form className="card form" onSubmit={submit}>
        <Field label="Lerakat">
          <select value={locationId} onChange={(e) => setLocationId(e.target.value)} required>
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
            onChange={selectProduct}
            placeholder="Keresés név vagy cikkszám szerint…"
            required
          />
        </Field>
        <QuantityField base={product?.mertekegyseg} units={units} qty={qty} onQty={setQty} unit={unit} onUnit={setUnitName} />
        <Field label={`LOT${lotRequired ? ' *' : ''}`}>
          <input value={lot} onChange={(e) => setLot(e.target.value)} required={lotRequired} />
        </Field>
        <Field label={`Lejárat${lejaratRequired ? ' *' : ''}`}>
          <input type="date" value={lejarat} onChange={(e) => setLejarat(e.target.value)} required={lejaratRequired} />
        </Field>
        <Field label={`Egységár (opcionális${product ? `, Ft / ${product.mertekegyseg}` : ''})`}>
          <input type="number" min="0" step="any" value={egysegar} onChange={(e) => setEgysegar(e.target.value)} />
        </Field>
        <Field label="Megjegyzés">
          <input value={megjegyzes} onChange={(e) => setMegjegyzes(e.target.value)} />
        </Field>
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button disabled={busy}>Bevételezés</button>
      </form>
    </>
  )
}

// Két fül: sima Bevételezés, és Rendelések (rendelés felvétele, beérkeztetés tételenként)
export default function Bevetelezes() {
  const [tab, setTab] = useState<'bevet' | 'rendelesek'>('bevet')
  return (
    <section>
      <h2>{tab === 'bevet' ? 'Bevételezés' : 'Rendelések'}</h2>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'bevet'} className={tab === 'bevet' ? 'active' : ''} onClick={() => setTab('bevet')}>Bevételezés</button>
        <button type="button" role="tab" aria-selected={tab === 'rendelesek'} className={tab === 'rendelesek' ? 'active' : ''} onClick={() => setTab('rendelesek')}>Rendelések</button>
      </div>
      {tab === 'bevet' ? <BevetelezesForm /> : <Rendelesek />}
    </section>
  )
}
