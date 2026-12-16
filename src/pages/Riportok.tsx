import { useState, type ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { Movement, Product, StockRow, UsagePlace } from '../lib/types'
import { Field, Loading } from '../components/ui'
import MovementChart from '../components/MovementChart'
import { SearchSelect } from '../components/SearchSelect'
import { productOptions } from '../lib/search'
import { fmtNum } from '../lib/packaging'
import { PackBreakdown } from '../components/QuantityField'
import Leltar from './Leltar'

const monthAgo = () => new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
const today = () => new Date().toISOString().slice(0, 10)

// Két fül: Riportok (diagram, összesítő, leltárív) és Leltár (számolás + jóváhagyás)
export default function Riportok() {
  const [tab, setTab] = useState<'riport' | 'leltar'>('riport')
  return tab === 'riport' ? <RiportokTab tabs={<Tabs tab={tab} setTab={setTab} />} /> : (
    <section>
      <h2>Leltár</h2>
      <Tabs tab={tab} setTab={setTab} />
      <Leltar />
    </section>
  )
}

function Tabs({ tab, setTab }: { tab: 'riport' | 'leltar'; setTab: (t: 'riport' | 'leltar') => void }) {
  return (
    <div className="tabs" role="tablist">
      <button type="button" role="tab" aria-selected={tab === 'riport'} className={tab === 'riport' ? 'active' : ''} onClick={() => setTab('riport')}>Riportok</button>
      <button type="button" role="tab" aria-selected={tab === 'leltar'} className={tab === 'leltar' ? 'active' : ''} onClick={() => setTab('leltar')}>Leltár</button>
    </div>
  )
}

function RiportokTab({ tabs }: { tabs: ReactNode }) {
  const { locations } = useAuth()
  const [locationId, setLocationId] = useState('')
  const [usagePlaceId, setUsagePlaceId] = useState('')
  const [from, setFrom] = useState(monthAgo)
  const [to, setTo] = useState(today)

  // --- Készletmozgás diagram ---
  const products = useQuery(() => supabase.from(T.products).select('*').eq('aktiv', true).order('nev').returns<Product[]>(), [])
  const [chartProductId, setChartProductId] = useState('')
  const [chartLocationId, setChartLocationId] = useState('')
  const chartProduct = products.data?.find((p) => String(p.id) === chartProductId)

  // --- Időszakos statisztika ---
  const usagePlaces = useQuery(() => supabase.from(T.usagePlaces).select('*').order('nev').returns<UsagePlace[]>(), [])
  const usage = useQuery(() => {
    let q = supabase
      .from(T.movements)
      .select('tipus, product_id, mennyiseg, egysegar, products(nev, mertekegyseg)')
      .in('tipus', ['KIVET', 'SELEJT'])
      .gte('idopont', from)
      .lte('idopont', `${to}T23:59:59`)
    if (locationId) q = q.eq('location_id', Number(locationId))
    if (usagePlaceId) q = q.eq('felhasznalasi_hely_id', Number(usagePlaceId))
    return q.returns<Pick<Movement, 'tipus' | 'product_id' | 'mennyiseg' | 'egysegar' | 'products'>[]>()
  }, [locationId, usagePlaceId, from, to])

  // A mennyiség mindig beleszámít, a költség csak ahol van egységár (spec 4.6).
  // TODO: az egységár a BEVET soron van — a KIVET sorok árát a trigger/riport-lekérdezés kösse a LOT bevételi árához.
  // A selejt külön oszlopba kerül (felhasználási helyre szűrve értelemszerűen nincs selejt)
  const byProduct = new Map<number, { nev: string; unit: string; qty: number; selejt: number; cost: number }>()
  for (const m of usage.data ?? []) {
    const cur = byProduct.get(m.product_id) ?? { nev: m.products?.nev ?? String(m.product_id), unit: m.products?.mertekegyseg ?? '', qty: 0, selejt: 0, cost: 0 }
    if (m.tipus === 'SELEJT') cur.selejt += Math.abs(m.mennyiseg)
    else cur.qty += Math.abs(m.mennyiseg)
    if (m.egysegar != null) cur.cost += Math.abs(m.mennyiseg) * m.egysegar
    byProduct.set(m.product_id, cur)
  }

  // --- Leltár ív ---
  const [sheetLoc, setSheetLoc] = useState('')
  const sheetLocName = locations.find((l) => String(l.id) === sheetLoc)?.nev ?? ''
  const [printDate] = useState(() => new Date().toLocaleDateString('hu-HU'))
  // Nyomtatás idejére a lapcím a leltárívé (PDF-mentésnél ez lesz a fájlnév)
  function printSheet() {
    const old = document.title
    document.title = `Leltárív – ${sheetLocName} – ${printDate}`
    window.print()
    document.title = old
  }
  const sheet = useQuery(
    () =>
      sheetLoc
        ? supabase
            .from(T.stock)
            .select('*, products(nev, mertekegyseg, cikkszam, termek_csomagolasok(nev, mennyiseg))')
            .eq('location_id', Number(sheetLoc))
            .order('product_id')
            .returns<StockRow[]>()
        : Promise.resolve({ data: [] as StockRow[], error: null }),
    [sheetLoc],
  )

  return (
    <section>
      <h2>Riportok és leltár</h2>
      {tabs}

      <h3>Készletmozgás diagram</h3>
      <div className="filters">
        <Field label="Termék">
          <SearchSelect options={productOptions(products.data)} value={chartProductId} onChange={setChartProductId} placeholder="Keresés…" />
        </Field>
        <Field label="Lerakat">
          <select value={chartLocationId} onChange={(e) => setChartLocationId(e.target.value)}>
            <option value="">— válassz —</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.nev}</option>)}
          </select>
        </Field>
      </div>
      {chartProductId && chartLocationId ? (
        <MovementChart
          productId={Number(chartProductId)}
          locationId={Number(chartLocationId)}
          unit={chartProduct?.mertekegyseg ?? ''}
        />
      ) : (
        <p className="msg muted">Válassz terméket és lerakatot a diagram megjelenítéséhez.</p>
      )}

      <h3>Időszakos statisztika (felhasználás és selejt)</h3>
      <div className="filters">
        <Field label="Lerakat">
          <select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
            <option value="">Összes</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.nev}</option>)}
          </select>
        </Field>
        <Field label="Felhasználási hely">
          <select value={usagePlaceId} onChange={(e) => setUsagePlaceId(e.target.value)}>
            <option value="">Összes</option>
            {usagePlaces.data?.map((h) => <option key={h.id} value={h.id}>{h.nev}</option>)}
          </select>
        </Field>
        <Field label="Ettől"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Eddig"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      <Loading loading={usage.loading} error={usage.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Termék</th><th className="num">Felhasznált</th><th className="num">Selejtezett</th><th className="num">Költség</th></tr></thead>
          <tbody>
            {[...byProduct.values()].map((r) => (
              <tr key={r.nev}>
                <td>{r.nev}</td>
                <td className="num">{r.qty ? `${fmtNum(r.qty)} ${r.unit}` : '—'}</td>
                <td className="num">{r.selejt ? `${fmtNum(r.selejt)} ${r.unit}` : '—'}</td>
                <td className="num">{r.cost ? r.cost.toLocaleString('hu-HU') : '—'}</td>
              </tr>
            ))}
            {!usage.loading && !byProduct.size && <tr><td colSpan={4} className="muted">Nincs adat az időszakban.</td></tr>}
          </tbody>
        </table>
      </div>

      <h3>Leltár ív</h3>
      <div className="filters no-print">
        <Field label="Lerakat">
          <select value={sheetLoc} onChange={(e) => setSheetLoc(e.target.value)}>
            <option value="">— válassz —</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.nev}</option>)}
          </select>
        </Field>
        <button disabled={!sheet.data?.length} onClick={printSheet}>Nyomtatás</button>
      </div>
      <Loading loading={sheet.loading} error={sheet.error} />
      {!!sheet.data?.length && (
        <div className="print-area leltariv">
          <div className="table-wrap">
            <table>
              <thead>
                {/* Csak nyomtatásban: az ív fejléce, minden oldal tetején megismétlődik.
                    A felső térköz itt van, mert a böngésző saját fejléce miatt a lapmargó 0. */}
                <tr className="print-only leltariv__headrow">
                  <th colSpan={8}>
                    <div className="leltariv__head">
                      <h1>Leltárív</h1>
                      <dl>
                        <div><dt>Lerakat</dt><dd>{sheetLocName}</dd></div>
                        <div><dt>Készült</dt><dd>{printDate}</dd></div>
                        <div><dt>Leltározás napja</dt><dd className="leltariv__blank" /></div>
                      </dl>
                    </div>
                  </th>
                </tr>
                <tr>
                  <th className="num leltariv__nr">#</th><th>Termék</th><th>Cikkszám</th><th>LOT</th><th>Lejárat</th>
                  <th className="num">Könyv szerint</th><th className="count">Számlált</th><th className="count print-only">Eltérés</th>
                </tr>
              </thead>
              <tbody>
                {sheet.data.map((r, i) => (
                  <tr key={`${r.product_id}-${r.lot}-${r.lejarat}`}>
                    <td className="num leltariv__nr">{i + 1}</td>
                    <td className="wrap">{r.products?.nev}</td><td>{r.products?.cikkszam ?? ''}</td><td>{r.lot ?? '—'}</td><td>{r.lejarat ?? '—'}</td>
                    <td className="num">
                      {fmtNum(r.mennyiseg)} {r.products?.mertekegyseg}
                      <PackBreakdown qty={r.mennyiseg} base={r.products?.mertekegyseg} packs={r.products?.termek_csomagolasok} />
                    </td><td className="count"></td><td className="count print-only"></td>
                  </tr>
                ))}
              </tbody>
              {/* Csak nyomtatásban: alsó térköz minden oldal alján */}
              <tfoot className="print-only"><tr className="leltariv__spacer"><td colSpan={8} /></tr></tfoot>
            </table>
          </div>
          {/* Csak nyomtatásban: aláírások */}
          <footer className="leltariv__sign print-only">
            <div><span className="leltariv__line" />Leltározó neve, aláírása</div>
            <div><span className="leltariv__line" />Ellenőrző neve, aláírása</div>
          </footer>
        </div>
      )}
    </section>
  )
}
