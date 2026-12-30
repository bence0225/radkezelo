import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { useQuery } from '../../lib/useQuery'
import { useAuth } from '../../auth/AuthProvider'
import type { Location } from '../../lib/types'
import { Field, Loading, Modal, Notice, Toggle } from '../../components/ui'
import { deleteRow, type Status } from './shared'

// Lerakatok

export function LocationsAdmin() {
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
