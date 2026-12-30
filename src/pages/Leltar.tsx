import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { Audit } from '../lib/types'
import { Field, Loading, Notice, type Status } from '../components/ui'
import { fmtDateTime } from '../lib/format'
import { useUserNames } from '../lib/users'
import { AuditStateBadge } from './leltar/AuditStateBadge'
import { AuditDetail } from './leltar/AuditDetail'

// Lista + új leltár indítása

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
                  <td>{fmtDateTime(a.letrehozva)} · {userName(a.letrehozta)}</td>
                  <td><AuditStateBadge state={a.allapot} /></td>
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
