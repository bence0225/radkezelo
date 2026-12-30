import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { useQuery } from '../../lib/useQuery'
import { useAuth } from '../../auth/AuthProvider'
import type { Location, Profile } from '../../lib/types'
import { Field, Loading, Modal, Notice, Toggle } from '../../components/ui'
import { deleteStatus, type Status } from './shared'

// Felhasználók — szerepkör és lerakat-hozzárendelés szerkesztése.
// Új bejelentkezés létrehozása innen NEM lehetséges (ahhoz service_role kulcsot
// használó szerver-oldali funkció kellene, amit szándékosan nem teszünk a
// böngészőbe) — az első lépés mindig a Supabase Dashboard → Authentication.

export function UsersAdmin() {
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
