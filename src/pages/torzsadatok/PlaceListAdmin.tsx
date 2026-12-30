import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { useQuery } from '../../lib/useQuery'
import type { UsagePlace } from '../../lib/types'
import { Field, Loading, Modal, Notice, Toggle } from '../../components/ui'
import { deleteRow, type Status } from './shared'

// Felhasználási helyek — ahol a kivett anyagot felhasználják (pl. CT, MR). Kivételnél
// választható, a Naplóban és a Riportokban szűrhető.

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

// Felhasználási helyek és rendelési helyek: ugyanaz az egyszerű név + aktív lista
interface PlaceListConfig {
  table: string
  noun: string          // "felhasználási hely" — a szövegekben
  nameHint: string      // a Név mező címkéje
  blocker: string       // miért nem törölhető, ha már hivatkoznak rá
}

export function UsagePlacesAdmin() {
  return <PlaceListAdmin cfg={{ table: T.usagePlaces, noun: 'felhasználási hely', nameHint: 'Név (pl. CT, MR, átvilágító)', blocker: 'erre a helyre már történt kivét' }} />
}

export function OrderPlacesAdmin() {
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
