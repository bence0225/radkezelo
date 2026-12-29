import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { NewMovement, Product, StockRow, UsagePlace } from '../lib/types'
import { Field, Loading, Notice } from '../components/ui'
import { SearchSelect } from '../components/SearchSelect'
import { productOptions } from '../lib/search'
import { QuantityField } from '../components/QuantityField'
import { breakdown, fmtNum, packagingFields, round3, unitsOf } from '../lib/packaging'
import { expiryLabel, expiryState } from '../lib/expiry'
import Atruhazas from './Atruhazas'

export type KiadasMode = 'KIVET' | 'SELEJT'

/** A Készletből (vagy értesítésből) érkezve: ezt a tételt kell selejtezni. A key kattintásonként új. */
export interface ScrapPreset { locationId: number; productId: number; lot: string | null; lejarat: string | null; key: number }

const INDOKOK = ['Lejárt', 'Sérült / szennyeződött', 'Egyéb'] as const

// Két fül, közös űrlappal: Kivét (felhasználási helyre) és Selejtezés (indokkal).
// Mindkettő csak meglévő tételből, legfeljebb a készletnyit engedi (negatív készlet tilos).
export default function Kivet({ preset = null }: { preset?: ScrapPreset | null }) {
  const { locations, session } = useAuth()
  const products = useQuery(
    () => supabase.from(T.products).select('*, termek_csomagolasok(*), kategoriak(lejarat_figyelmeztetes_nap)')
      .eq('aktiv', true).order('nev').returns<Product[]>(),
    [],
  )
  const usagePlaces = useQuery(
    () => supabase.from(T.usagePlaces).select('*').eq('aktiv', true).order('nev').returns<UsagePlace[]>(),
    [],
  )

  const [mode, setMode] = useState<KiadasMode>(preset ? 'SELEJT' : 'KIVET')
  // Harmadik fül: átruházás felhasználási helyek között (külön űrlap, lásd Atruhazas.tsx)
  const [atruhaz, setAtruhaz] = useState(false)
  const [locationId, setLocationId] = useState(preset ? String(preset.locationId) : '')
  const [productId, setProductId] = useState(preset ? String(preset.productId) : '')
  const [stockKey, setStockKey] = useState('')
  // A Készletből kért tétel: amint betöltődik a lista, ez lesz kiválasztva
  const [wanted, setWanted] = useState<{ lot: string | null; lejarat: string | null } | null>(preset)
  const [usagePlaceId, setUsagePlaceId] = useState('')
  const [indok, setIndok] = useState(preset ? 'Lejárt' : '')
  const [qty, setQty] = useState('')
  const [unitName, setUnitName] = useState('')
  const [megjegyzes, setMegjegyzes] = useState('')
  const [status, setStatus] = useState<{ kind: 'ok' | 'warn' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  // Új "Selejtezés" kattintás a Készletben, miközben ez a képernyő már nyitva van
  const [seenPresetKey, setSeenPresetKey] = useState(preset?.key ?? null)
  if (preset && preset.key !== seenPresetKey) {
    setSeenPresetKey(preset.key)
    setMode('SELEJT'); setAtruhaz(false); setIndok('Lejárt'); setStatus(null); setQty(''); setUnitName('')
    setLocationId(String(preset.locationId)); setProductId(String(preset.productId))
    setStockKey(''); setWanted(preset)
  }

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
  const product = products.data?.find((p) => String(p.id) === productId)
  const nap = product?.kategoriak?.lejarat_figyelmeztetes_nap
  const isExpired = (r: StockRow) => expiryState(r.lejarat, nap) === 'lejart'

  // Kivételnél a lejárt tétel nem választható (selejtezni kell); a javasolt tétel a legkorábban
  // lejáró, még jó tétel. Selejtezésnél bármelyik választható, a legkorábban lejáró az első.
  const selectable = (r: StockRow) => mode === 'SELEJT' || !isExpired(r)
  // A Készletből kért tétel csak akkor marad kiválasztva, ha ebben a módban választható
  // (Selejtezésből a Kivét fülre váltva a lejárt tétel NEM maradhat kijelölve)
  const wantedIdx = wanted ? rows.findIndex((r) => r.lot === wanted.lot && r.lejarat === wanted.lejarat && selectable(r)) : -1
  const firstOk = rows.findIndex(selectable)
  const key = stockKey !== '' && rows[Number(stockKey)] && selectable(rows[Number(stockKey)])
    ? stockKey
    : wantedIdx >= 0 ? String(wantedIdx) : firstOk >= 0 ? String(firstOk) : ''
  const selected = key !== '' ? rows[Number(key)] : undefined

  const noStock = !!locationId && !!productId && !stock.loading && !rows.length
  const onlyExpired = mode === 'KIVET' && !!rows.length && firstOk < 0
  // Kivenni is lehet csomagolásban; alapból az alapegység (db) van kiválasztva
  const units = product ? unitsOf(product.mertekegyseg, product.termek_csomagolasok) : []
  const unit = units.find((u) => u.nev === unitName) ?? units[0]
  const amount = unit && qty ? round3(Math.abs(Number(qty)) * unit.tartalom) : 0 // alapegységben
  const tooMuch = !!selected && amount > selected.mennyiseg
  const base = product?.mertekegyseg ?? ''
  // Ennyi van a tételből, csomagolásban is: "5 230 db (1 raklap + 4 karton + 30 db)"
  const tetelBontas = selected ? breakdown(selected.mennyiseg, base, product?.termek_csomagolasok) : null
  const available = selected ? `${fmtNum(selected.mennyiseg)} ${base}${tetelBontas ? ` (${tetelBontas})` : ''}` : ''

  function switchMode(m: KiadasMode) {
    setMode(m); setAtruhaz(false); setStatus(null); setStockKey('')
  }
  function resetItem() {
    setStockKey(''); setWanted(null)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!session || !unit) return
    // Negatív készlet nem megengedett: csak meglévő tételből, legfeljebb a készletnyit
    // (az adatbázis-trigger is ellenőrzi, lásd migration_no_negative_stock.sql)
    if (!selected) {
      setStatus({ kind: 'error', text: onlyExpired ? 'Ennek a terméknek csak lejárt tétele van ezen a lerakaton — selejtezni kell.' : 'Ebből a termékből ezen a lerakaton nincs készlet.' })
      return
    }
    if (mode === 'KIVET' && isExpired(selected)) {
      setStatus({ kind: 'error', text: 'Lejárt tételt nem lehet kivenni — a Selejtezés fülön lehet kivezetni.' })
      return
    }
    if (!(amount > 0)) {
      setStatus({ kind: 'error', text: 'A mennyiségnek 0-nál nagyobbnak kell lennie.' })
      return
    }
    if (amount > selected.mennyiseg) {
      setStatus({ kind: 'error', text: `Ebből a tételből csak ${available} van készleten.` })
      return
    }
    const extra = megjegyzes.trim()
    if (mode === 'SELEJT' && indok === 'Egyéb' && !extra) {
      setStatus({ kind: 'error', text: '„Egyéb” indoknál írd le a megjegyzésben, mi történt.' })
      return
    }
    setBusy(true)
    setStatus(null)
    const row: NewMovement = {
      tipus: mode,
      product_id: Number(productId),
      location_id: Number(locationId),
      lot: selected.lot,
      lejarat: selected.lejarat,
      mennyiseg: -amount, // kivét / selejt: −
      felhasznalo_id: session.user.id,
      idopont: new Date().toISOString(),
      egysegar: null,
      // selejtezésnél az indok a megjegyzés elejére kerül (az adatbázis is megköveteli)
      megjegyzes: mode === 'SELEJT' ? `${indok}${extra ? `: ${extra}` : ''}` : extra || null,
      javitott_mozgas_id: null,
      felhasznalasi_hely_id: mode === 'KIVET' && usagePlaceId ? Number(usagePlaceId) : null,
      ...packagingFields(unit, Math.abs(Number(qty))),
    }
    const { error } = await supabase.from(T.movements).insert(row)
    if (error) setStatus({ kind: 'error', text: error.message })
    else {
      setStatus({ kind: 'ok', text: mode === 'SELEJT' ? 'Selejtezve.' : 'Kivéve.' })
      setQty('')
      setMegjegyzes('')
      resetItem() // a kiürült tétel eltűnik a listából: vissza a javaslatra
      stock.reload()
    }
    setBusy(false)
  }

  return (
    <section>
      <h2>{atruhaz ? 'Átruházás' : mode === 'SELEJT' ? 'Selejtezés' : 'Kivét'}</h2>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!atruhaz && mode === 'KIVET'} className={!atruhaz && mode === 'KIVET' ? 'active' : ''} onClick={() => switchMode('KIVET')}>Kivét</button>
        <button type="button" role="tab" aria-selected={!atruhaz && mode === 'SELEJT'} className={!atruhaz && mode === 'SELEJT' ? 'active' : ''} onClick={() => switchMode('SELEJT')}>Selejtezés</button>
        <button type="button" role="tab" aria-selected={atruhaz} className={atruhaz ? 'active' : ''} onClick={() => { setAtruhaz(true); setStatus(null) }}>Átruházás</button>
      </div>
      {atruhaz ? <Atruhazas /> : (<>
      <Loading loading={products.loading} error={products.error} />
      <form className="card form" onSubmit={submit}>
        <Field label="Lerakat">
          <select value={locationId} onChange={(e) => { setLocationId(e.target.value); resetItem() }} required>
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
            onChange={(v) => { setProductId(v); resetItem(); setUnitName('') }}
            placeholder="Keresés név vagy cikkszám szerint…"
            required
          />
        </Field>
        <Field label="Tétel (LOT / lejárat)">
          <select value={key} onChange={(e) => { setStockKey(e.target.value); setWanted(null) }} disabled={!rows.length} required>
            {(!rows.length || key === '') && <option value="">{rows.length ? '— nincs választható tétel —' : 'nincs készlet'}</option>}
            {rows.map((r, i) => {
              const allapot = expiryState(r.lejarat, nap)
              return (
                <option key={`${r.lot}-${r.lejarat}`} value={i} disabled={!selectable(r)}>
                  {mode === 'KIVET' && i === firstOk && rows.length > 1 ? '★ FIFO javasolt · ' : ''}
                  {allapot === 'lejart' ? '⚠ LEJÁRT · ' : allapot === 'hamarosan' && r.lejarat ? `⏳ ${expiryLabel(r.lejarat)} · ` : ''}
                  LOT: {r.lot ?? '—'} · lejárat: {r.lejarat ?? '—'} · készlet: {fmtNum(r.mennyiseg)} {base}
                </option>
              )
            })}
          </select>
        </Field>
        {onlyExpired && (
          <Notice kind="warn">Ennek a terméknek ezen a lerakaton csak lejárt tétele van, ezért nem vehető ki — a Selejtezés fülön lehet kivezetni.</Notice>
        )}
        <QuantityField base={product?.mertekegyseg} units={units} qty={qty} onQty={setQty} unit={unit} onUnit={setUnitName} />
        {mode === 'SELEJT' && selected && (
          <button type="button" className="link qty__all" onClick={() => { setUnitName(''); setQty(String(selected.mennyiseg)) }}>
            Az egész tétel ({fmtNum(selected.mennyiseg)} {base})
          </button>
        )}
        {noStock && <Notice kind="warn">Ebből a termékből ezen a lerakaton nincs készlet.</Notice>}
        {tooMuch && <Notice kind="error">Ebből a tételből csak {available} van készleten.</Notice>}

        {mode === 'KIVET' ? (
          <>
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
          </>
        ) : (
          <Field label="Selejtezés oka">
            <select value={indok} onChange={(e) => setIndok(e.target.value)} required>
              <option value="">— válassz —</option>
              {INDOKOK.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </Field>
        )}
        <Field label={mode === 'SELEJT' && indok === 'Egyéb' ? 'Megjegyzés (kötelező)' : 'Megjegyzés'}>
          <input value={megjegyzes} onChange={(e) => setMegjegyzes(e.target.value)} required={mode === 'SELEJT' && indok === 'Egyéb'} />
        </Field>
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button disabled={busy || noStock || tooMuch || onlyExpired} className={mode === 'SELEJT' ? 'danger' : undefined}>
          {mode === 'SELEJT' ? 'Selejtezés' : 'Kivét'}
        </button>
      </form>
      </>)}
    </section>
  )
}
