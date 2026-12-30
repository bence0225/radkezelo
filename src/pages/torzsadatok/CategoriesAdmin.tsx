import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { useQuery } from '../../lib/useQuery'
import type { Category } from '../../lib/types'
import { Field, Loading, Modal, Notice, Toggle } from '../../components/ui'
import { deleteRow, type Status } from './shared'

// Kategóriák

export function CategoriesAdmin() {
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
