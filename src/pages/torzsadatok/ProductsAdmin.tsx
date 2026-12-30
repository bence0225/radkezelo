import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { useQuery } from '../../lib/useQuery'
import type { Category, Product } from '../../lib/types'
import { Field, Loading, Modal, Notice, Toggle } from '../../components/ui'
import { matches } from '../../lib/search'
import { fmtNum } from '../../lib/packaging'
import { deleteStatus, type Status } from './shared'
import { usePackagingEditor } from './usePackagingEditor'
import { PackagingEditor } from './PackagingEditor'


export function ProductsAdmin() {
  const list = useQuery(() => supabase.from(T.products).select('*, kategoriak(*), termek_csomagolasok(*)').order('nev').returns<Product[]>(), [])
  const categories = useQuery(() => supabase.from(T.categories).select('*').eq('aktiv', true).order('nev').returns<Category[]>(), [])

  const [editingId, setEditingId] = useState<number | null>(null)
  const [nev, setNev] = useState('')
  const [cikkszam, setCikkszam] = useState('')
  const [mertekegyseg, setMertekegyseg] = useState('')
  const [kategoriaId, setKategoriaId] = useState('')
  const [minMennyiseg, setMinMennyiseg] = useState('')
  const [aktiv, setAktiv] = useState(true)
  const packs = usePackagingEditor()
  const [kereses, setKereses] = useState('')
  const shown = (list.data ?? []).filter(
    (p) => !kereses || matches(`${p.nev} ${p.cikkszam ?? ''} ${p.kategoriak?.nev ?? ''}`, kereses),
  )
  const [open, setOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  const base = mertekegyseg.trim() || 'alapegység'

  function startNew() {
    setEditingId(null); setNev(''); setCikkszam(''); setMertekegyseg(''); setKategoriaId(''); setMinMennyiseg(''); setAktiv(true)
    packs.reset()
    setFormError(null); setStatus(null); setOpen(true)
  }
  function startEdit(p: Product) {
    setEditingId(p.id); setNev(p.nev); setCikkszam(p.cikkszam ?? ''); setMertekegyseg(p.mertekegyseg)
    setKategoriaId(String(p.kategoria_id)); setMinMennyiseg(p.min_mennyiseg != null ? String(p.min_mennyiseg) : ''); setAktiv(p.aktiv)
    packs.load(p.termek_csomagolasok)
    setFormError(null); setStatus(null); setOpen(true)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const packErr = packs.validate(mertekegyseg)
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
    const packSaveError = await packs.save(pid)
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

          <PackagingEditor ed={packs} base={base} />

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
