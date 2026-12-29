import { useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import { useAuth } from '../auth/AuthProvider'
import type { Category, Location, Product, Profile, UsagePlace } from '../lib/types'
import { Field, Loading, Modal, Notice, Toggle } from '../components/ui'
import { matches } from '../lib/search'
import { fmtNum, round3 } from '../lib/packaging'

// Admin-only CRUD a törzsadatokhoz (spec 4.5). A hozzáférés két szinten védett:
// (1) az App.tsx navigációja eleve csak Adminnak mutatja ezt a képernyőt,
// (2) a Supabase RLS policy-k (schema.sql) is kizárólag Adminnak engedik az
// insert/update-et ezeken a táblákon — tehát a védelem akkor is áll, ha valaki
// megkerülné a felületet.

type Status = { kind: 'ok' | 'error'; text: string }

// Törlés csak akkor sikerül, ha semmi nem hivatkozik a sorra (FK, 23503-as hiba). A napló
// visszakereshetősége miatt pl. mozgással rendelkező termék nem törölhető — ilyenkor az
// "Aktív" kikapcsolása a megoldás, ezt jelezzük is a felhasználónak.
function deleteStatus(error: { code?: string; message: string } | null, blocker: string): Status {
  if (!error) return { kind: 'ok', text: 'Törölve.' }
  if (error.code === '23503') return { kind: 'error', text: `Nem törölhető: ${blocker}. Helyette állítsd inaktívra.` }
  return { kind: 'error', text: error.message }
}

async function deleteRow(table: string, id: number, blocker: string): Promise<Status> {
  // .select() nélkül egy RLS által csendben elnyelt törlés is "sikeresnek" látszana
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id')
  if (!error && !data?.length) return { kind: 'error', text: 'A törlés nem történt meg (nincs jogosultság, vagy már nem létezik).' }
  return deleteStatus(error, blocker)
}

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

// ---------------------------------------------------------------------------
// Lerakatok
// ---------------------------------------------------------------------------

function LocationsAdmin() {
  const { reloadLocations } = useAuth()
  const list = useQuery(() => supabase.from(T.locations).select('*').order('nev').returns<Location[]>(), [])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [nev, setNev] = useState('')
  const [aktiv, setAktiv] = useState(true)
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  function startNew() { setEditingId(null); setNev(''); setAktiv(true); setFormError(null); setStatus(null); setOpen(true) }
  function startEdit(l: Location) { setEditingId(l.id); setNev(l.nev); setAktiv(l.aktiv); setFormError(null); setStatus(null); setOpen(true) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setStatus(null)
    const row = { nev: nev.trim(), aktiv }
    const { error } = editingId
      ? await supabase.from(T.locations).update(row).eq('id', editingId)
      : await supabase.from(T.locations).insert(row)
    if (error) setFormError(error.message)
    else {
      setOpen(false)
      setStatus({ kind: 'ok', text: 'Mentve.' })
      list.reload()
      reloadLocations() // hogy a Bevételezés/Kivét/stb. azonnal lássa az új/módosított lerakatot
    }
    setBusy(false)
  }

  async function remove(l: Location) {
    if (!window.confirm(`Biztosan törlöd a(z) „${l.nev}” lerakatot?`)) return
    setBusy(true)
    const result = await deleteRow(T.locations, l.id, 'a lerakathoz már tartozik készlet vagy mozgás')
    if (result.kind === 'ok') { list.reload(); reloadLocations() }
    setStatus(result)
    setBusy(false)
  }

  return (
    <div>
      <Modal open={open} title={editingId ? 'Lerakat szerkesztése' : 'Új lerakat'} onClose={() => setOpen(false)}>
        <form className="form" onSubmit={submit}>
          <Field label="Név">
            <input value={nev} onChange={(e) => setNev(e.target.value)} required />
          </Field>
          <Toggle label="Aktív" checked={aktiv} onChange={setAktiv} />
          {formError && <Notice kind="error">{formError}</Notice>}
          <div className="modal__actions">
            <button type="button" className="link" onClick={() => setOpen(false)}>Mégse</button>
            <button disabled={busy}>{editingId ? 'Mentés' : 'Felvétel'}</button>
          </div>
        </form>
      </Modal>

      <div className="toolbar">
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button type="button" onClick={startNew}>+ Új lerakat</button>
      </div>

      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Név</th><th>Aktív</th><th></th></tr></thead>
          <tbody>
            {list.data?.map((l) => (
              <tr key={l.id}>
                <td>{l.nev}</td>
                <td>{l.aktiv ? 'igen' : 'nem'}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="link" onClick={() => startEdit(l)}>Szerkesztés</button>
                    <button type="button" className="link danger" disabled={busy} onClick={() => remove(l)}>Törlés</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Felhasználási helyek — ahol a kivett anyagot felhasználják (pl. CT, MR). Kivételnél
// választható, a Naplóban és a Riportokban szűrhető.
// ---------------------------------------------------------------------------

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

// Felhasználási helyek és rendelési helyek: ugyanaz az egyszerű név + aktív lista
interface PlaceListConfig {
  table: string
  noun: string          // "felhasználási hely" — a szövegekben
  nameHint: string      // a Név mező címkéje
  blocker: string       // miért nem törölhető, ha már hivatkoznak rá
}

function UsagePlacesAdmin() {
  return <PlaceListAdmin cfg={{ table: T.usagePlaces, noun: 'felhasználási hely', nameHint: 'Név (pl. CT, MR, átvilágító)', blocker: 'erre a helyre már történt kivét' }} />
}

function OrderPlacesAdmin() {
  return <PlaceListAdmin cfg={{ table: T.orderPlaces, noun: 'rendelési hely', nameHint: 'Név (honnan rendeljük, pl. beszállító, webshop)', blocker: 'már van innen rendelés' }} />
}

function PlaceListAdmin({ cfg }: { cfg: PlaceListConfig }) {
  const list = useQuery(() => supabase.from(cfg.table).select('*').order('nev').returns<UsagePlace[]>(), [cfg.table])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [nev, setNev] = useState('')
  const [aktiv, setAktiv] = useState(true)
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  function startNew() { setEditingId(null); setNev(''); setAktiv(true); setFormError(null); setStatus(null); setOpen(true) }
  function startEdit(h: UsagePlace) { setEditingId(h.id); setNev(h.nev); setAktiv(h.aktiv); setFormError(null); setStatus(null); setOpen(true) }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setStatus(null)
    const row = { nev: nev.trim(), aktiv }
    const { error } = editingId
      ? await supabase.from(cfg.table).update(row).eq('id', editingId)
      : await supabase.from(cfg.table).insert(row)
    if (error) setFormError(error.message)
    else { setOpen(false); setStatus({ kind: 'ok', text: 'Mentve.' }); list.reload() }
    setBusy(false)
  }

  async function remove(h: UsagePlace) {
    if (!window.confirm(`Biztosan törlöd a(z) „${h.nev}” ${cfg.noun}et?`)) return
    setBusy(true)
    const result = await deleteRow(cfg.table, h.id, cfg.blocker)
    if (result.kind === 'ok') list.reload()
    setStatus(result)
    setBusy(false)
  }

  return (
    <div>
      <Modal open={open} title={editingId ? `${cap(cfg.noun)} szerkesztése` : `Új ${cfg.noun}`} onClose={() => setOpen(false)}>
        <form className="form" onSubmit={submit}>
          <Field label={cfg.nameHint}>
            <input value={nev} onChange={(e) => setNev(e.target.value)} required />
          </Field>
          <Toggle label="Aktív" checked={aktiv} onChange={setAktiv} />
          {formError && <Notice kind="error">{formError}</Notice>}
          <div className="modal__actions">
            <button type="button" className="link" onClick={() => setOpen(false)}>Mégse</button>
            <button disabled={busy}>{editingId ? 'Mentés' : 'Felvétel'}</button>
          </div>
        </form>
      </Modal>

      <div className="toolbar">
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button type="button" onClick={startNew}>+ Új {cfg.noun}</button>
      </div>

      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Név</th><th>Aktív</th><th></th></tr></thead>
          <tbody>
            {list.data?.map((h) => (
              <tr key={h.id}>
                <td>{h.nev}</td>
                <td>{h.aktiv ? 'igen' : 'nem'}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="link" onClick={() => startEdit(h)}>Szerkesztés</button>
                    <button type="button" className="link danger" disabled={busy} onClick={() => remove(h)}>Törlés</button>
                  </div>
                </td>
              </tr>
            ))}
            {!list.loading && !list.data?.length && <tr><td colSpan={3} className="muted">Még nincs {cfg.noun}.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Kategóriák
// ---------------------------------------------------------------------------

function CategoriesAdmin() {
  const list = useQuery(() => supabase.from(T.categories).select('*').order('nev').returns<Category[]>(), [])
  const [editingId, setEditingId] = useState<number | null>(null)
  const [nev, setNev] = useState('')
  const [lotKotelezo, setLotKotelezo] = useState(false)
  const [lejaratKotelezo, setLejaratKotelezo] = useState(false)
  const [figyNap, setFigyNap] = useState('30')
  const [aktiv, setAktiv] = useState(true)
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  function startNew() {
    setEditingId(null); setNev(''); setLotKotelezo(false); setLejaratKotelezo(false); setFigyNap('30'); setAktiv(true)
    setFormError(null); setStatus(null); setOpen(true)
  }
  function startEdit(c: Category) {
    setEditingId(c.id); setNev(c.nev); setLotKotelezo(c.lot_kotelezo); setLejaratKotelezo(c.lejarat_kotelezo); setFigyNap(String(c.lejarat_figyelmeztetes_nap)); setAktiv(c.aktiv)
    setFormError(null); setStatus(null); setOpen(true)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setStatus(null)
    const row = { nev: nev.trim(), lot_kotelezo: lotKotelezo, lejarat_kotelezo: lejaratKotelezo, lejarat_figyelmeztetes_nap: Number(figyNap), aktiv }
    const { error } = editingId
      ? await supabase.from(T.categories).update(row).eq('id', editingId)
      : await supabase.from(T.categories).insert(row)
    if (error) setFormError(error.message)
    else { setOpen(false); setStatus({ kind: 'ok', text: 'Mentve.' }); list.reload() }
    setBusy(false)
  }

  async function remove(c: Category) {
    if (!window.confirm(`Biztosan törlöd a(z) „${c.nev}” kategóriát?`)) return
    setBusy(true)
    const result = await deleteRow(T.categories, c.id, 'a kategóriához még tartozik termék')
    if (result.kind === 'ok') list.reload()
    setStatus(result)
    setBusy(false)
  }

  return (
    <div>
      <Modal open={open} title={editingId ? 'Kategória szerkesztése' : 'Új kategória'} onClose={() => setOpen(false)}>
        <form className="form" onSubmit={submit}>
          <Field label="Név">
            <input value={nev} onChange={(e) => setNev(e.target.value)} required />
          </Field>
          <Toggle label="LOT kötelező" checked={lotKotelezo} onChange={setLotKotelezo} />
          <Toggle label="Lejárat kötelező" checked={lejaratKotelezo} onChange={setLejaratKotelezo} />
          <Field label="Lejárati figyelmeztetés (ennyi nappal előtte)">
            <input type="number" min="0" step="1" value={figyNap} onChange={(e) => setFigyNap(e.target.value)} required />
          </Field>
          <Toggle label="Aktív" checked={aktiv} onChange={setAktiv} />
          {formError && <Notice kind="error">{formError}</Notice>}
          <div className="modal__actions">
            <button type="button" className="link" onClick={() => setOpen(false)}>Mégse</button>
            <button disabled={busy}>{editingId ? 'Mentés' : 'Felvétel'}</button>
          </div>
        </form>
      </Modal>

      <div className="toolbar">
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button type="button" onClick={startNew}>+ Új kategória</button>
      </div>

      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Név</th><th>LOT</th><th>Lejárat</th><th className="num">Figyelmeztetés</th><th>Aktív</th><th></th></tr></thead>
          <tbody>
            {list.data?.map((c) => (
              <tr key={c.id}>
                <td>{c.nev}</td>
                <td>{c.lot_kotelezo ? 'kötelező' : '—'}</td>
                <td>{c.lejarat_kotelezo ? 'kötelező' : '—'}</td>
                <td className="num">{c.lejarat_figyelmeztetes_nap} nappal előtte</td>
                <td>{c.aktiv ? 'igen' : 'nem'}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="link" onClick={() => startEdit(c)}>Szerkesztés</button>
                    <button type="button" className="link danger" disabled={busy} onClick={() => remove(c)}>Törlés</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Termékek
// ---------------------------------------------------------------------------

// Egy csomagolási szint szerkesztés közben. A tartalom megadható egy kisebb szinthez képest is
// ("raklap = 48 karton"); mentéskor alapegységre számoljuk át (raklap = 4 800 db).
interface PackRow {
  key: number          // helyi azonosító a sorhoz (a hivatkozásokhoz)
  id?: number          // már mentett szintnél az adatbázis-azonosító
  nev: string
  tartalom: string
  ref: number          // 0 = alapegység, különben egy korábbi sor key-e
}

// Sorról sorra: tartalom × a hivatkozott szint alapegységben mért tartalma
function packBases(rows: PackRow[]): Map<number, number> {
  const m = new Map<number, number>([[0, 1]])
  for (const r of rows) m.set(r.key, round3(Number(r.tartalom) * (m.get(r.ref) ?? NaN)))
  return m
}

function ProductsAdmin() {
  const list = useQuery(() => supabase.from(T.products).select('*, kategoriak(*), termek_csomagolasok(*)').order('nev').returns<Product[]>(), [])
  const categories = useQuery(() => supabase.from(T.categories).select('*').eq('aktiv', true).order('nev').returns<Category[]>(), [])

  const [editingId, setEditingId] = useState<number | null>(null)
  const [nev, setNev] = useState('')
  const [cikkszam, setCikkszam] = useState('')
  const [mertekegyseg, setMertekegyseg] = useState('')
  const [kategoriaId, setKategoriaId] = useState('')
  const [minMennyiseg, setMinMennyiseg] = useState('')
  const [aktiv, setAktiv] = useState(true)
  const [packs, setPacks] = useState<PackRow[]>([])
  const [packsOrig, setPacksOrig] = useState<number[]>([]) // a szerkesztés előtt mentett szintek id-i
  const [defaultKey, setDefaultKey] = useState(0)        // "szokásos beérkezés": 0 = alapegység
  const nextKey = useRef(1)
  const [kereses, setKereses] = useState('')
  const shown = (list.data ?? []).filter(
    (p) => !kereses || matches(`${p.nev} ${p.cikkszam ?? ''} ${p.kategoriak?.nev ?? ''}`, kereses),
  )
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  const base = mertekegyseg.trim() || 'alapegység'
  const bases = packBases(packs)

  function startNew() {
    setEditingId(null); setNev(''); setCikkszam(''); setMertekegyseg(''); setKategoriaId(''); setMinMennyiseg(''); setAktiv(true)
    setPacks([]); setPacksOrig([]); setDefaultKey(0)
    setFormError(null); setStatus(null); setOpen(true)
  }
  function startEdit(p: Product) {
    setEditingId(p.id); setNev(p.nev); setCikkszam(p.cikkszam ?? ''); setMertekegyseg(p.mertekegyseg)
    setKategoriaId(String(p.kategoria_id)); setMinMennyiseg(p.min_mennyiseg != null ? String(p.min_mennyiseg) : ''); setAktiv(p.aktiv)
    const saved = [...(p.termek_csomagolasok ?? [])].sort((a, b) => a.mennyiseg - b.mennyiseg)
    const rows = saved.map((c) => ({ key: nextKey.current++, id: c.id, nev: c.nev, tartalom: String(c.mennyiseg), ref: 0 }))
    setPacks(rows); setPacksOrig(saved.map((c) => c.id))
    setDefaultKey(rows[saved.findIndex((c) => c.alapertelmezett)]?.key ?? 0)
    setFormError(null); setStatus(null); setOpen(true)
  }

  function addPack() {
    setPacks((prev) => [...prev, { key: nextKey.current++, nev: '', tartalom: '', ref: prev.length ? prev[prev.length - 1].key : 0 }])
  }
  function updatePack(key: number, patch: Partial<PackRow>) {
    setPacks((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }
  function removePack(key: number) {
    // A rá hivatkozó szintek ne vesszenek el: átszámoljuk őket alapegységre
    setPacks((prev) => prev.filter((r) => r.key !== key).map((r) =>
      r.ref === key ? { ...r, ref: 0, tartalom: String(bases.get(r.key) ?? '') } : r))
    if (defaultKey === key) setDefaultKey(0)
  }

  function packsError(): string | null {
    const names = new Set<string>()
    for (const r of packs) {
      const n = r.nev.trim().toLowerCase()
      if (n === mertekegyseg.trim().toLowerCase()) return `A csomagolás neve nem lehet ugyanaz, mint a mértékegység („${r.nev.trim()}”).`
      if (names.has(n)) return `Két csomagolási szintnek ugyanaz a neve: „${r.nev.trim()}”.`
      names.add(n)
      const b = bases.get(r.key)
      if (!b || !Number.isFinite(b) || b <= 0) return `A(z) „${r.nev.trim()}” tartalma nem érvényes.`
    }
    return null
  }

  // A csomagolási szintek mentése a már mentett termékhez
  async function savePacks(pid: number): Promise<string | null> {
    const keep = new Set(packs.flatMap((r) => (r.id ? [r.id] : [])))
    const removed = packsOrig.filter((id) => !keep.has(id))
    if (removed.length) {
      const { error } = await supabase.from(T.packagings).delete().in('id', removed)
      if (error) return error.message
    }
    // Előbb mindet levesszük alapértelmezettről (termékenként csak egy lehet), a végén beállítjuk
    const { error: resetError } = await supabase.from(T.packagings).update({ alapertelmezett: false }).eq('product_id', pid)
    if (resetError) return resetError.message
    for (const r of packs.filter((x) => x.id)) {
      const { error } = await supabase.from(T.packagings).update({ nev: r.nev.trim(), mennyiseg: bases.get(r.key) }).eq('id', r.id!)
      if (error) return error.message
    }
    const fresh = packs.filter((x) => !x.id).map((r) => ({ product_id: pid, nev: r.nev.trim(), mennyiseg: bases.get(r.key) }))
    if (fresh.length) {
      const { error } = await supabase.from(T.packagings).insert(fresh)
      if (error) return error.message
    }
    const def = packs.find((r) => r.key === defaultKey)
    if (def) {
      const { error } = await supabase.from(T.packagings).update({ alapertelmezett: true }).eq('product_id', pid).eq('nev', def.nev.trim())
      if (error) return error.message
    }
    return null
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const packErr = packsError()
    if (packErr) { setFormError(packErr); return }
    setBusy(true)
    setStatus(null)
    setFormError(null)
    const row = {
      nev: nev.trim(),
      cikkszam: cikkszam.trim() || null,
      mertekegyseg: mertekegyseg.trim(),
      kategoria_id: Number(kategoriaId),
      min_mennyiseg: minMennyiseg ? Number(minMennyiseg) : null,
      aktiv,
    }
    let pid = editingId
    if (pid) {
      const { error } = await supabase.from(T.products).update(row).eq('id', pid)
      if (error) { setFormError(error.message); setBusy(false); return }
    } else {
      const { data, error } = await supabase.from(T.products).insert(row).select('id').single()
      if (error || !data) { setFormError(error?.message ?? 'A mentés nem sikerült.'); setBusy(false); return }
      pid = data.id as number
      setEditingId(pid) // ha a csomagolás mentése elakad, az újrapróbálás már ezt a terméket módosítja
    }
    const packSaveError = await savePacks(pid)
    list.reload()
    if (packSaveError) {
      // Az ablakot a ténylegesen elmentett állapotból töltjük újra, hogy egy újrapróbálás
      // ne vegye fel kétszer a már elmentett szinteket
      const { data: saved } = await supabase.from(T.products).select('*, kategoriak(*), termek_csomagolasok(*)').eq('id', pid).single()
      if (saved) startEdit(saved as Product)
      setFormError(`A termék mentve, de a csomagolások mentése nem sikerült: ${packSaveError}`)
    } else {
      setOpen(false)
      setStatus({ kind: 'ok', text: 'Mentve.' })
    }
    setBusy(false)
  }

  async function remove(p: Product) {
    // Ha van előzménye, azt is törli — ezt a megerősítésben külön jelezzük
    const { count } = await supabase.from(T.movements).select('id', { count: 'exact', head: true }).eq('product_id', p.id)
    const warning = count
      ? `\n\nFIGYELEM: a termékhez ${count} napló-bejegyzés és a készletsorai is tartoznak — ezek is véglegesen törlődnek, és a riportokból is eltűnnek.`
      : ''
    if (!window.confirm(`Biztosan véglegesen törlöd a(z) „${p.nev}” terméket?${warning}`)) return
    setBusy(true)
    const { error } = await supabase.rpc('admin_delete_product', { pid: p.id })
    const result = deleteStatus(error, 'a termékhez tartozó adatok miatt')
    if (result.kind === 'ok') list.reload()
    setStatus(result)
    setBusy(false)
  }

  return (
    <div>
      <Modal open={open} title={editingId ? 'Termék szerkesztése' : 'Új termék'} onClose={() => setOpen(false)}>
        <form className="form" onSubmit={submit}>
          <Field label="Név">
            <input value={nev} onChange={(e) => setNev(e.target.value)} required />
          </Field>
          <Field label="Cikkszám (EOS, opcionális)">
            <input value={cikkszam} onChange={(e) => setCikkszam(e.target.value)} />
          </Field>
          <Field label="Mértékegység (pl. db, ml)">
            <input value={mertekegyseg} onChange={(e) => setMertekegyseg(e.target.value)} required />
          </Field>

          <fieldset className="packs">
            <legend>Csomagolás (opcionális)</legend>
            {!packs.length && (
              <p className="packs__empty muted">Csak {base}ban kezelve. Ha kartonban, raklapon is érkezik, add hozzá a szinteket.</p>
            )}
            {packs.map((r, i) => (
              <div className="packs__row" key={r.key}>
                <input aria-label="Csomagolás neve" placeholder="pl. karton" value={r.nev} required
                  onChange={(e) => updatePack(r.key, { nev: e.target.value })} />
                <span className="packs__eq">=</span>
                <input aria-label="Tartalom" type="number" min="0" step="any" placeholder="db" value={r.tartalom} required
                  onChange={(e) => updatePack(r.key, { tartalom: e.target.value })} />
                <select aria-label="Mértékegység" value={r.ref} onChange={(e) => updatePack(r.key, { ref: Number(e.target.value) })}>
                  <option value={0}>{base}</option>
                  {packs.slice(0, i).map((o) => <option key={o.key} value={o.key}>{o.nev.trim() || '(névtelen)'}</option>)}
                </select>
                <button type="button" className="link danger packs__remove" aria-label="Szint törlése" title="Szint törlése"
                  onClick={() => removePack(r.key)}>×</button>
                {r.ref !== 0 && Number.isFinite(bases.get(r.key)) && !!bases.get(r.key) && (
                  <small className="packs__hint">= {fmtNum(bases.get(r.key)!)} {base}</small>
                )}
              </div>
            ))}
            <button type="button" className="link" onClick={addPack}>+ Csomagolási szint hozzáadása</button>
          </fieldset>
          {!!packs.length && (
            <Field label="Szokásos beérkezés (a Bevételezés ezt ajánlja)">
              <select value={defaultKey} onChange={(e) => setDefaultKey(Number(e.target.value))}>
                <option value={0}>{base}</option>
                {packs.map((r) => <option key={r.key} value={r.key}>{r.nev.trim() || '(névtelen)'}</option>)}
              </select>
            </Field>
          )}

          <Field label="Kategória">
            <select value={kategoriaId} onChange={(e) => setKategoriaId(e.target.value)} required>
              <option value="">— válassz —</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.nev}</option>)}
            </select>
          </Field>
          <Field label={`Minimum mennyiség (opcionális, ${base})`}>
            <input type="number" min="0" step="any" value={minMennyiseg} onChange={(e) => setMinMennyiseg(e.target.value)} />
          </Field>
          <Toggle label="Aktív" checked={aktiv} onChange={setAktiv} />
          {formError && <Notice kind="error">{formError}</Notice>}
          <div className="modal__actions">
            <button type="button" className="link" onClick={() => setOpen(false)}>Mégse</button>
            <button disabled={busy}>{editingId ? 'Mentés' : 'Felvétel'}</button>
          </div>
        </form>
      </Modal>

      <div className="toolbar">
        <input
          type="search"
          className="search-input"
          aria-label="Termék keresése"
          value={kereses}
          onChange={(e) => setKereses(e.target.value)}
          placeholder="Keresés név, cikkszám vagy kategória szerint…"
        />
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        <button type="button" onClick={startNew}>+ Új termék</button>
      </div>

      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Név</th><th>Cikkszám</th><th>Egység</th><th>Csomagolás</th><th>Kategória</th><th className="num">Minimum</th><th>Aktív</th><th></th></tr></thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id}>
                <td className="wrap">{p.nev}</td>
                <td>{p.cikkszam ?? '—'}</td>
                <td>{p.mertekegyseg}</td>
                <td className="packs-cell">
                  {p.termek_csomagolasok?.length
                    ? [...p.termek_csomagolasok].sort((a, b) => a.mennyiseg - b.mennyiseg).map((c) => (
                        <div key={c.id} title={c.alapertelmezett ? 'Szokásos beérkezés' : undefined}>
                          {c.nev} = {fmtNum(c.mennyiseg)} {p.mertekegyseg}{c.alapertelmezett ? ' ★' : ''}
                        </div>
                      ))
                    : '—'}
                </td>
                <td>{p.kategoriak?.nev ?? '—'}</td>
                <td className="num">{p.min_mennyiseg ?? '—'}</td>
                <td>{p.aktiv ? 'igen' : 'nem'}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="link" onClick={() => startEdit(p)}>Szerkesztés</button>
                    <button type="button" className="link danger" disabled={busy} onClick={() => remove(p)}>Törlés</button>
                  </div>
                </td>
              </tr>
            ))}
            {!list.loading && kereses && !shown.length && <tr><td colSpan={8} className="muted">Nincs a keresésnek megfelelő termék.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Felhasználók — szerepkör és lerakat-hozzárendelés szerkesztése.
// Új bejelentkezés létrehozása innen NEM lehetséges (ahhoz service_role kulcsot
// használó szerver-oldali funkció kellene, amit szándékosan nem teszünk a
// böngészőbe) — az első lépés mindig a Supabase Dashboard → Authentication.
// ---------------------------------------------------------------------------

function UsersAdmin() {
  const { session } = useAuth()
  const list = useQuery(() => supabase.from(T.users).select('*').order('nev').returns<Profile[]>(), [])
  const locations = useQuery(() => supabase.from(T.locations).select('*').order('nev').returns<Location[]>(), [])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [nev, setNev] = useState('')
  const [szerepkor, setSzerepkor] = useState<'ADMIN' | 'FELHASZNALO'>('FELHASZNALO')
  const [aktiv, setAktiv] = useState(true)
  const [selectedLocations, setSelectedLocations] = useState<Set<number>>(new Set())
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  async function startEdit(u: Profile) {
    // Előbb betöltjük a hozzárendelt lerakatokat, hogy az ablak ne üres listával nyíljon meg
    const { data } = await supabase.from(T.userLocations).select('location_id').eq('user_id', u.id)
    setSelectedLocations(new Set((data ?? []).map((r) => r.location_id as number)))
    setNev(u.nev); setSzerepkor(u.szerepkor); setAktiv(u.aktiv); setFormError(null); setStatus(null)
    setEditingId(u.id)
  }
  function cancelEdit() { setEditingId(null) }

  function toggleLocation(id: number) {
    setSelectedLocations((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!editingId) return
    setBusy(true)
    setStatus(null)
    const { error: profileError } = await supabase
      .from(T.users)
      .update({ nev: nev.trim(), szerepkor, aktiv })
      .eq('id', editingId)
    // Lerakat-hozzárendelés: egyszerűen újraírjuk a sorokat a kiválasztott halmaz szerint.
    const { error: delError } = await supabase.from(T.userLocations).delete().eq('user_id', editingId)
    const rows = [...selectedLocations].map((location_id) => ({ user_id: editingId, location_id }))
    const { error: insError } = rows.length ? await supabase.from(T.userLocations).insert(rows) : { error: null }

    const error = profileError || delError || insError
    if (error) setFormError(error.message)
    else { setEditingId(null); setStatus({ kind: 'ok', text: 'Mentve.' }); list.reload() }
    setBusy(false)
  }

  // A bejelentkezést (auth.users) is törölni kell, különben a felhasználó továbbra is be
  // tudna lépni — ezt csak szerver-oldalon lehet, az admin_delete_user() DB-függvény végzi
  // (supabase/migration_delete_user.sql). A profil és a lerakat-hozzárendelés kaszkádolva törlődik.
  async function remove(u: Profile) {
    if (!window.confirm(`Biztosan törlöd ${u.nev} (${u.email}) felhasználót? A bejelentkezése is megszűnik.`)) return
    setBusy(true)
    const { error } = await supabase.rpc('admin_delete_user', { uid: u.id })
    const result = deleteStatus(error, 'a felhasználó már rögzített mozgást a naplóba')
    if (result.kind === 'ok') list.reload()
    setStatus(result)
    setBusy(false)
  }

  return (
    <div>
      <Notice kind="warn">
        Új felhasználó első lépése mindig a Supabase Dashboard → Authentication → Add user — utána itt
        állítható be a szerepköre és a lerakat-hozzárendelése.
      </Notice>

      <Modal open={editingId != null} title="Felhasználó szerkesztése" onClose={cancelEdit}>
        <form className="form" onSubmit={submit}>
          <Field label="Név">
            <input value={nev} onChange={(e) => setNev(e.target.value)} required />
          </Field>
          <Field label="Szerepkör">
            <select value={szerepkor} onChange={(e) => setSzerepkor(e.target.value as 'ADMIN' | 'FELHASZNALO')}>
              <option value="FELHASZNALO">Felhasználó</option>
              <option value="ADMIN">Admin</option>
            </select>
          </Field>
          <Toggle label="Aktív" checked={aktiv} onChange={setAktiv} />
          <Field label="Hozzárendelt lerakatok">
            <div className="checkbox-grid">
              {locations.data?.map((l) => (
                <label key={l.id} className="checkbox-grid__item">
                  <input type="checkbox" checked={selectedLocations.has(l.id)} onChange={() => toggleLocation(l.id)} />
                  {l.nev}
                </label>
              ))}
            </div>
          </Field>
          {formError && <Notice kind="error">{formError}</Notice>}
          <div className="modal__actions">
            <button type="button" className="link" onClick={cancelEdit}>Mégse</button>
            <button disabled={busy}>Mentés</button>
          </div>
        </form>
      </Modal>

      {status && <div className="toolbar"><Notice kind={status.kind}>{status.text}</Notice></div>}
      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Név</th><th>E-mail</th><th>Szerepkör</th><th>Aktív</th><th></th></tr></thead>
          <tbody>
            {list.data?.map((u) => (
              <tr key={u.id}>
                <td>{u.nev}</td>
                <td>{u.email}</td>
                <td>{u.szerepkor === 'ADMIN' ? 'Admin' : 'Felhasználó'}</td>
                <td>{u.aktiv ? 'igen' : 'nem'}</td>
                <td>
                  <div className="row-actions">
                    <button type="button" className="link" onClick={() => startEdit(u)}>Szerkesztés</button>
                    {u.id !== session?.user.id && (
                      <button type="button" className="link danger" disabled={busy} onClick={() => remove(u)}>Törlés</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
