import { useState, type KeyboardEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { Audit, AuditItem, AuditState, Profile } from '../lib/types'
import { Field, Loading, Notice } from '../components/ui'
import { PackBreakdown } from '../components/QuantityField'
import { fmtNum, round3 } from '../lib/packaging'
import { matches } from '../lib/search'

type Status = { kind: 'ok' | 'warn' | 'error'; text: string }

const STATE_LABEL: Record<AuditState, string> = {
  FOLYAMATBAN: 'Számolás folyamatban',
  BEKULDVE: 'Jóváhagyásra vár',
  JOVAHAGYVA: 'Jóváhagyva',
}

const fmtTime = (iso: string) => new Date(iso).toLocaleString('hu-HU', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function StateBadge({ state }: { state: AuditState }) {
  return <span className={`badge badge--audit-${state.toLowerCase()}`}>{STATE_LABEL[state]}</span>
}

function useUserNames() {
  const users = useQuery(() => supabase.from(T.users).select('id, nev').returns<Pick<Profile, 'id' | 'nev'>[]>(), [])
  return (id: string | null) => (id ? users.data?.find((u) => u.id === id)?.nev ?? '—' : '—')
}

// ---------------------------------------------------------------------------
// Lista + új leltár indítása
// ---------------------------------------------------------------------------

export default function Leltar() {
  const { locations } = useAuth()
  const userName = useUserNames()
  const [openId, setOpenId] = useState<number | null>(null)
  const [startLoc, setStartLoc] = useState('')
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  const list = useQuery(
    () => supabase.from(T.audits).select('*, locations(nev), leltar_tetelek(konyv_szerint, szamolt)')
      .order('letrehozva', { ascending: false }).limit(100).returns<Audit[]>(),
    [],
  )

  if (openId != null) {
    return <AuditDetail id={openId} onBack={(msg) => { setOpenId(null); setStatus(msg ?? null); list.reload() }} />
  }

  async function start() {
    const loc = locations.find((l) => String(l.id) === startLoc)
    if (!loc || !window.confirm(`Leltár indítása: ${loc.nev}.\n\nA rendszer most rögzíti a könyv szerinti készletet; ehhez képest számoljátok meg a tételeket.`)) return
    setBusy(true)
    const { data, error } = await supabase.rpc('leltar_inditas', { loc: loc.id })
    setBusy(false)
    if (error) setStatus({ kind: 'error', text: error.message })
    else setOpenId(data as number)
  }

  return (
    <div>
      <p className="msg muted">
        A leltár a lerakat tényleges készletét veti össze a nyilvántartással. Indításkor a rendszer rögzíti a könyv
        szerinti készletet, ehhez képest kell tételenként beírni a számolt mennyiséget. Beküldés után egy Admin hagyja
        jóvá — ekkor a készlet a számolt értékekre áll, az eltérések a naplóba kerülnek.
      </p>
      <div className="filters">
        <Field label="Új leltár lerakata">
          <select value={startLoc} onChange={(e) => setStartLoc(e.target.value)}>
            <option value="">— válassz —</option>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.nev}</option>)}
          </select>
        </Field>
        <button type="button" disabled={!startLoc || busy} onClick={start}>Leltár indítása</button>
      </div>
      {status && <Notice kind={status.kind}>{status.text}</Notice>}

      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Lerakat</th><th>Indítva</th><th>Állapot</th><th>Megszámolva</th><th>Eltérés</th><th></th></tr></thead>
          <tbody>
            {(list.data ?? []).map((a) => {
              const items = a.leltar_tetelek ?? []
              const counted = items.filter((t) => t.szamolt != null)
              const diff = counted.filter((t) => t.szamolt !== t.konyv_szerint).length
              return (
                <tr key={a.id} className="row-click" onClick={() => setOpenId(a.id)}>
                  <td><strong>{a.locations?.nev}</strong></td>
                  <td>{fmtTime(a.letrehozva)} · {userName(a.letrehozta)}</td>
                  <td><StateBadge state={a.allapot} /></td>
                  <td>{counted.length} / {items.length} tétel</td>
                  <td>{counted.length ? (diff ? <span className="warn">{diff} tételnél</span> : <span className="ok">nincs</span>) : '—'}</td>
                  <td><button type="button" className="link" onClick={(e) => { e.stopPropagation(); setOpenId(a.id) }}>Megnyitás</button></td>
                </tr>
              )
            })}
            {!list.loading && !list.data?.length && <tr><td colSpan={6} className="muted">Még nem volt leltár.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Egy leltár: számolás, beküldés, jóváhagyás
// ---------------------------------------------------------------------------

function AuditDetail({ id, onBack }: { id: number; onBack: (msg?: Status) => void }) {
  const { isAdmin, session } = useAuth()
  const userName = useUserNames()
  const audit = useQuery(() => supabase.from(T.audits).select('*, locations(nev)').eq('id', id).returns<Audit[]>(), [id])
  const items = useQuery(
    () => supabase.from(T.auditItems).select('*, products(nev, mertekegyseg, cikkszam, termek_csomagolasok(nev, mennyiseg))')
      .eq('leltar_id', id).returns<AuditItem[]>(),
    [id],
  )
  const a = audit.data?.[0]
  // Mozgások a leltár indítása óta ezen a lerakaton — ezek torzíthatják az eltérést
  const since = useQuery(
    () => a && a.allapot !== 'JOVAHAGYVA'
      ? supabase.from(T.movements).select('id', { count: 'exact', head: true })
          .eq('location_id', a.location_id).gt('idopont', a.letrehozva).neq('tipus', 'LELTAR')
          .then((r) => ({ data: r.count ?? 0, error: r.error }))
      : Promise.resolve({ data: 0, error: null }),
    [a?.id, a?.allapot],
  )

  // Beírt (még nem feltétlenül mentett) értékek és mentési állapot soronként
  const [vals, setVals] = useState<Record<number, string>>({})
  const [saving, setSaving] = useState<Record<number, 'saving' | 'saved' | 'error'>>({})
  const [kereses, setKereses] = useState('')
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  const editable = a?.allapot === 'FOLYAMATBAN'
  const all = [...(items.data ?? [])].sort((x, y) => (x.products?.nev ?? '').localeCompare(y.products?.nev ?? '', 'hu'))
  const shown = kereses ? all.filter((t) => matches(`${t.products?.nev ?? ''} ${t.products?.cikkszam ?? ''} ${t.lot ?? ''}`, kereses)) : all

  // A sor aktuális számolt értéke: a beírt, ha van, különben a mentett
  const counted = (t: AuditItem): number | null => {
    const v = vals[t.id]
    if (v === undefined) return t.szamolt
    return v === '' ? null : Number(v)
  }
  const done = all.filter((t) => counted(t) != null)
  const diffs = done.map((t) => ({ t, d: round3(counted(t)! - t.konyv_szerint) })).filter((x) => x.d !== 0)
  const pending = Object.values(saving).some((s) => s === 'saving' || s === 'error')

  async function save(t: AuditItem) {
    const v = vals[t.id]
    if (v === undefined) return
    const next = v === '' ? null : Number(v)
    if (next != null && (!Number.isFinite(next) || next < 0)) {
      setSaving((s) => ({ ...s, [t.id]: 'error' }))
      setStatus({ kind: 'error', text: 'A számolt mennyiség nem lehet negatív.' })
      return
    }
    if (next === t.szamolt) { setSaving((s) => ({ ...s, [t.id]: 'saved' })); return }
    setSaving((s) => ({ ...s, [t.id]: 'saving' }))
    const { data, error } = await supabase.from(T.auditItems).update({ szamolt: next }).eq('id', t.id).select('id')
    if (error || !data?.length) {
      setSaving((s) => ({ ...s, [t.id]: 'error' }))
      setStatus({ kind: 'error', text: error?.message ?? 'A mentés nem sikerült (a leltár már nem szerkeszthető?).' })
    } else {
      t.szamolt = next // a helyi példányt is frissítjük, így nem kell az egészet újratölteni
      setSaving((s) => ({ ...s, [t.id]: 'saved' }))
    }
  }

  // Enter: mentés és ugrás a következő sorra (gyors számoláshoz)
  function onKey(e: KeyboardEvent<HTMLInputElement>, idx: number) {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const next = document.querySelector<HTMLInputElement>(`[data-count-idx="${idx + 1}"]`)
    if (next) next.focus()
    else e.currentTarget.blur()
  }

  async function call(fn: string, okText: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true)
    setStatus(null)
    const { data, error } = await supabase.rpc(fn, { lid: id })
    setBusy(false)
    if (error) { setStatus({ kind: 'error', text: error.message }); return }
    if (fn === 'leltar_torles') { onBack({ kind: 'ok', text: okText }); return }
    setStatus({ kind: 'ok', text: fn === 'leltar_jovahagyas' ? `${okText} ${data ? `${data} korrekció került a naplóba.` : 'Nem volt eltérés.'}` : okText })
    audit.reload()
    items.reload()
  }

  const hiany = diffs.filter((x) => x.d < 0)
  const tobblet = diffs.filter((x) => x.d > 0)

  return (
    <div>
      <button type="button" className="link back-link" onClick={() => onBack()}>← Vissza a leltárakhoz</button>
      <Loading loading={audit.loading || items.loading} error={audit.error || items.error} />
      {a && (
        <>
          <div className="order-head">
            <h3>Leltár: {a.locations?.nev}</h3>
            <StateBadge state={a.allapot} />
          </div>
          <dl className="order-meta">
            <div><dt>Indította</dt><dd>{userName(a.letrehozta)} · {fmtTime(a.letrehozva)}</dd></div>
            {a.bekuldve && <div><dt>Beküldte</dt><dd>{userName(a.bekuldte)} · {fmtTime(a.bekuldve)}</dd></div>}
            {a.jovahagyva && <div><dt>Jóváhagyta</dt><dd>{userName(a.jovahagyta)} · {fmtTime(a.jovahagyva)}</dd></div>}
            <div><dt>Megszámolva</dt><dd>{done.length} / {all.length} tétel</dd></div>
            <div><dt>Eltérés</dt><dd>
              {diffs.length ? <>{hiany.length ? <span className="error">{hiany.length} hiány</span> : null}{hiany.length && tobblet.length ? ', ' : ''}{tobblet.length ? <span className="warn">{tobblet.length} többlet</span> : null}</> : done.length ? <span className="ok">nincs</span> : '—'}
            </dd></div>
          </dl>

          {!!since.data && (
            <Notice kind="warn">
              A leltár indítása óta {since.data} mozgás történt ezen a lerakaton (bevételezés, kivét…). A könyv szerinti
              érték az indításkori állapot, ezért ezek eltérésként jelenhetnek meg — számolás közben érdemes szüneteltetni a mozgásokat.
            </Notice>
          )}
          {status && <Notice kind={status.kind}>{status.text}</Notice>}

          <div className="toolbar">
            <input type="search" className="search-input" aria-label="Tétel keresése" value={kereses}
              onChange={(e) => setKereses(e.target.value)} placeholder="Keresés név, cikkszám vagy LOT szerint…" />
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Termék</th><th>LOT</th><th>Lejárat</th><th className="num">Könyv szerint</th><th className="num">Számolt</th><th className="num">Eltérés</th></tr>
              </thead>
              <tbody>
                {shown.map((t, idx) => {
                  const base = t.products?.mertekegyseg ?? ''
                  const c = counted(t)
                  const d = c == null ? null : round3(c - t.konyv_szerint)
                  return (
                    <tr key={t.id} className={d == null ? undefined : d < 0 ? 'audit-row--hiany' : d > 0 ? 'audit-row--tobblet' : undefined}>
                      <td className="wrap">{t.products?.nev}</td>
                      <td>{t.lot ?? '—'}</td>
                      <td>{t.lejarat ?? '—'}</td>
                      <td className="num">
                        {fmtNum(t.konyv_szerint)} {base}
                        <PackBreakdown qty={t.konyv_szerint} base={base} packs={t.products?.termek_csomagolasok} />
                      </td>
                      <td className="num">
                        {editable ? (
                          <span className="count-cell">
                            <input
                              type="number" min="0" step="any" inputMode="decimal" aria-label={`Számolt: ${t.products?.nev ?? ''}`}
                              data-count-idx={idx}
                              value={vals[t.id] ?? (t.szamolt != null ? String(t.szamolt) : '')}
                              onChange={(e) => { setVals((v) => ({ ...v, [t.id]: e.target.value })); setSaving((s) => ({ ...s, [t.id]: 'saving' })) }}
                              onBlur={() => { if (saving[t.id] === 'saving' && vals[t.id] !== undefined) save(t) }}
                              onKeyDown={(e) => onKey(e, idx)}
                            />
                            <button type="button" className="link count-cell__same" title="A könyv szerinti mennyiség átvétele"
                              onClick={() => { const v = String(t.konyv_szerint); setVals((x) => ({ ...x, [t.id]: v })); setSaving((s) => ({ ...s, [t.id]: 'saving' })); void saveValue(t, v) }}>
                              = könyv
                            </button>
                            <span className={`count-cell__state count-cell__state--${saving[t.id] ?? 'none'}`} aria-live="polite">
                              {saving[t.id] === 'saved' ? '✓' : saving[t.id] === 'error' ? '!' : ''}
                            </span>
                          </span>
                        ) : c == null ? '—' : `${fmtNum(c)} ${base}`}
                      </td>
                      <td className="num">
                        {d == null ? '—' : d === 0 ? <span className="ok">✓</span> : <strong>{d > 0 ? '+' : ''}{fmtNum(d)} {base}</strong>}
                      </td>
                    </tr>
                  )
                })}
                {!items.loading && !all.length && <tr><td colSpan={6} className="muted">A lerakaton az indításkor nem volt készlet.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="order-actions">
            {a.allapot === 'FOLYAMATBAN' && (
              <>
                <button type="button" disabled={busy || pending || done.length < all.length}
                  title={done.length < all.length ? 'Előbb minden tételt meg kell számolni' : undefined}
                  onClick={() => call('leltar_bekuldes', 'Leltár beküldve jóváhagyásra.', 'Beküldöd a leltárt jóváhagyásra? Utána a számolt értékek már nem módosíthatók (csak ha az Admin visszaküldi).')}>
                  Beküldés jóváhagyásra
                </button>
                {(isAdmin || a.letrehozta === session?.user.id) && (
                  <button type="button" className="link danger" disabled={busy}
                    onClick={() => call('leltar_torles', 'Leltár törölve.', 'Biztosan törlöd ezt a leltárt? A beírt számolások elvesznek.')}>
                    Leltár törlése
                  </button>
                )}
              </>
            )}
            {a.allapot === 'BEKULDVE' && (isAdmin ? (
              <>
                <button type="button" disabled={busy}
                  onClick={() => call('leltar_jovahagyas', 'Leltár jóváhagyva.',
                    `Jóváhagyod a leltárt?\n\n${diffs.length ? `${diffs.length} tételnél eltérés van (${hiany.length} hiány, ${tobblet.length} többlet). A készlet a számolt értékekre áll, az eltérések LELTAR korrekcióként a naplóba kerülnek.` : 'Nincs eltérés, a készlet nem változik.'}`)}>
                  Jóváhagyás
                </button>
                <button type="button" className="link" disabled={busy}
                  onClick={() => call('leltar_visszakuldes', 'Leltár visszaküldve javításra.')}>
                  Visszaküldés javításra
                </button>
              </>
            ) : <Notice kind="warn">A leltár beküldve, egy Admin jóváhagyására vár.</Notice>)}
          </div>
        </>
      )}
    </div>
  )

  // "= könyv" gomb: azonnal menti a könyv szerinti értéket
  async function saveValue(t: AuditItem, v: string) {
    setSaving((s) => ({ ...s, [t.id]: 'saving' }))
    const next = Number(v)
    const { data, error } = await supabase.from(T.auditItems).update({ szamolt: next }).eq('id', t.id).select('id')
    if (error || !data?.length) {
      setSaving((s) => ({ ...s, [t.id]: 'error' }))
      setStatus({ kind: 'error', text: error?.message ?? 'A mentés nem sikerült.' })
    } else {
      t.szamolt = next
      setSaving((s) => ({ ...s, [t.id]: 'saved' }))
    }
  }
}
