import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { PlaceBalance, Product, Profile, Transfer, UsagePlace } from '../lib/types'
import { Field, Loading, Notice } from '../components/ui'
import { SearchSelect } from '../components/SearchSelect'
import { productOptions } from '../lib/search'
import { QuantityField } from '../components/QuantityField'
import { breakdown, fmtNum, packagingFields, round3, unitsOf } from '../lib/packaging'
import { placeBalance } from '../lib/transfers'

type Status = { kind: 'ok' | 'warn' | 'error'; text: string }

const fmtTime = (iso: string) => new Date(iso).toLocaleString('hu-HU', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

// Átruházás két felhasználási hely között (pl. Elektív CT → Titkárság). A raktár készletét nem
// érinti; legfeljebb annyi adható át, amennyi a kiinduló helyen az adott tételből nyilvántartva van
// (raktárból kapott + átvett − átadott). Mindkét hely leltárívén megjelenik.
export default function Atruhazas() {
  const { session } = useAuth()
  const places = useQuery(() => supabase.from(T.usagePlaces).select('*').order('nev').returns<UsagePlace[]>(), [])
  const products = useQuery(
    () => supabase.from(T.products).select('id, nev, cikkszam, mertekegyseg, termek_csomagolasok(*)').order('nev').returns<Product[]>(),
    [],
  )
  const users = useQuery(() => supabase.from(T.users).select('id, nev').returns<Pick<Profile, 'id' | 'nev'>[]>(), [])

  const [honnan, setHonnan] = useState('')
  const [hova, setHova] = useState('')
  const [productId, setProductId] = useState('')
  const [tetelKey, setTetelKey] = useState('')
  const [qty, setQty] = useState('')
  const [unitName, setUnitName] = useState('')
  const [megjegyzes, setMegjegyzes] = useState('')
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  // A kiinduló hely tételei, amiből van mit átadni
  const balance = useQuery(
    () => honnan
      ? placeBalance(Number(honnan))
      : Promise.resolve({ data: [] as PlaceBalance[], error: null }),
    [honnan],
  )
  const available = (balance.data ?? []).filter((b) => b.egyenleg > 0)
  const productIds = new Set(available.map((b) => b.product_id))
  const productList = (products.data ?? []).filter((p) => productIds.has(p.id))
  const product = productList.find((p) => String(p.id) === productId)
  const tetelek = available
    .filter((b) => String(b.product_id) === productId)
    .sort((a, b) => (a.lejarat ?? '9999').localeCompare(b.lejarat ?? '9999'))
  const tetel = tetelek[Number(tetelKey)] ?? tetelek[0]

  const base = product?.mertekegyseg ?? ''
  const units = product ? unitsOf(product.mertekegyseg, product.termek_csomagolasok) : []
  const unit = units.find((u) => u.nev === unitName) ?? units[0]
  const amount = unit && qty ? round3(Math.abs(Number(qty)) * unit.tartalom) : 0
  const tooMuch = !!tetel && amount > tetel.egyenleg

  const recent = useQuery(
    () => supabase.from(T.transfers)
      .select('*, products(nev, mertekegyseg), honnan:felhasznalasi_helyek!honnan_hely_id(nev), hova:felhasznalasi_helyek!hova_hely_id(nev)')
      .order('idopont', { ascending: false }).limit(50).returns<Transfer[]>(),
    [],
  )
  const userName = (id: string) => users.data?.find((u) => u.id === id)?.nev ?? '—'

  function resetItem() { setProductId(''); setTetelKey(''); setQty(''); setUnitName('') }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!session || !unit || !product) return
    if (!tetel) { setStatus({ kind: 'error', text: 'Ebből a termékből a kiinduló helyen nincs nyilvántartott mennyiség.' }); return }
    if (honnan === hova) { setStatus({ kind: 'error', text: 'A kiinduló és a cél hely nem lehet ugyanaz.' }); return }
    if (!(amount > 0)) { setStatus({ kind: 'error', text: 'A mennyiségnek 0-nál nagyobbnak kell lennie.' }); return }
    if (tooMuch) { setStatus({ kind: 'error', text: `Ebből a tételből a kiinduló helyen csak ${fmtNum(tetel.egyenleg)} ${base} van nyilvántartva.` }); return }
    const from = places.data?.find((h) => String(h.id) === honnan)?.nev
    const to = places.data?.find((h) => String(h.id) === hova)?.nev
    if (!window.confirm(`Átruházás: ${fmtNum(amount)} ${base} ${product.nev}\n${from} → ${to}`)) return
    setBusy(true)
    setStatus(null)
    const pack = packagingFields(unit, Math.abs(Number(qty)))
    const { error } = await supabase.rpc('atruhazas', {
      termek: product.id, tetel_lot: tetel.lot, tetel_lejarat: tetel.lejarat, menny: amount,
      honnan: Number(honnan), hova: Number(hova), megj: megjegyzes.trim() || null,
      cs_nev: pack.csomagolas_nev, cs_db: pack.csomagolas_db, cs_tartalom: pack.csomagolas_tartalom,
    })
    setBusy(false)
    if (error) { setStatus({ kind: 'error', text: error.message }); return }
    setStatus({ kind: 'ok', text: `Átruházva: ${fmtNum(amount)} ${base} ${product.nev} — ${from} → ${to}.` })
    setQty(''); setMegjegyzes(''); setTetelKey('')
    balance.reload()
    recent.reload()
  }

  return (
    <div>
      <p className="msg muted">
        Felhasználási helyek közötti átadás (pl. Elektív CT → Titkárság). A raktár készletét nem érinti — raktárból a Kivét fülön
        lehet kiadni. Mindkét hely leltárívén megjelenik: az egyiknél átadva, a másiknál átvéve.
      </p>
      <Loading loading={places.loading || products.loading} error={places.error || products.error} />
      <form className="card form" onSubmit={submit}>
        <div className="form-2col">
          <Field label="Honnan (felhasználási hely)">
            <select value={honnan} onChange={(e) => { setHonnan(e.target.value); resetItem() }} required>
              <option value="">— válassz —</option>
              {places.data?.map((h) => <option key={h.id} value={h.id}>{h.nev}{h.aktiv ? '' : ' (inaktív)'}</option>)}
            </select>
          </Field>
          <Field label="Hova (felhasználási hely)">
            <select value={hova} onChange={(e) => setHova(e.target.value)} required>
              <option value="">— válassz —</option>
              {places.data?.filter((h) => h.aktiv && String(h.id) !== honnan).map((h) => <option key={h.id} value={h.id}>{h.nev}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Termék">
          <SearchSelect
            options={productOptions(productList)}
            value={productId}
            onChange={(v) => { setProductId(v); setTetelKey(''); setUnitName('') }}
            placeholder={honnan ? 'Keresés a kiinduló hely termékei között…' : 'Előbb válaszd ki, honnan'}
            required
          />
        </Field>
        {honnan && !balance.loading && !available.length && (
          <Notice kind="warn">Erre a helyre még nem került semmi (sem Kivéttel, sem átruházással), így nincs mit átadni.</Notice>
        )}
        <Field label="Tétel (LOT / lejárat)">
          <select value={tetel ? String(tetelek.indexOf(tetel)) : ''} onChange={(e) => setTetelKey(e.target.value)} disabled={!tetelek.length} required>
            {!tetelek.length && <option value="">—</option>}
            {tetelek.map((t, i) => (
              <option key={`${t.lot}-${t.lejarat}`} value={i}>
                LOT: {t.lot ?? '—'} · lejárat: {t.lejarat ?? '—'} · itt: {fmtNum(t.egyenleg)} {base}
              </option>
            ))}
          </select>
        </Field>
        <QuantityField base={product?.mertekegyseg} units={units} qty={qty} onQty={setQty} unit={unit} onUnit={setUnitName} />
        {tetel && (
          <small className="muted">
            A kiinduló helyen nyilvántartva: {fmtNum(tetel.egyenleg)} {base}
            {breakdown(tetel.egyenleg, base, product?.termek_csomagolasok) ? ` (${breakdown(tetel.egyenleg, base, product?.termek_csomagolasok)})` : ''}
          </small>
        )}
        {tooMuch && <Notice kind="error">Ebből a tételből a kiinduló helyen csak {fmtNum(tetel.egyenleg)} {base} van nyilvántartva.</Notice>}
        <Field label="Megjegyzés">
          <input value={megjegyzes} onChange={(e) => setMegjegyzes(e.target.value)} placeholder="pl. ki vette át" />
        </Field>
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button disabled={busy || tooMuch || !tetel}>Átruházás</button>
      </form>

      <h3>Legutóbbi átruházások</h3>
      <Loading loading={recent.loading} error={recent.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Időpont</th><th>Termék</th><th>LOT / lejárat</th><th className="num">Mennyiség</th><th>Honnan → Hova</th><th>Ki</th><th>Megjegyzés</th></tr></thead>
          <tbody>
            {(recent.data ?? []).map((t) => (
              <tr key={t.id}>
                <td>{fmtTime(t.idopont)}</td>
                <td className="wrap">{t.products?.nev}</td>
                <td>{t.lot ?? '—'} · {t.lejarat ?? '—'}</td>
                <td className="num">
                  {fmtNum(t.mennyiseg)} {t.products?.mertekegyseg}
                  {t.csomagolas_nev && <span className="qty-breakdown">{fmtNum(t.csomagolas_db ?? 0)} {t.csomagolas_nev}</span>}
                </td>
                <td>{t.honnan?.nev} → <strong>{t.hova?.nev}</strong></td>
                <td>{userName(t.felhasznalo_id)}</td>
                <td className="wrap">{t.megjegyzes}</td>
              </tr>
            ))}
            {!recent.loading && !recent.data?.length && <tr><td colSpan={7} className="muted">Még nem volt átruházás.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
