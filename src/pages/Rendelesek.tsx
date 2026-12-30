import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { T } from '../lib/tables'
import { useQuery } from '../lib/useQuery'
import type { Order } from '../lib/types'
import { Field, Loading, Notice, type Status } from '../components/ui'
import { matches } from '../lib/search'
import { itemDone, orderState } from '../lib/orders'
import { StateBadge } from './rendelesek/StateBadge'
import { NewOrderModal } from './rendelesek/NewOrderModal'
import { OrderDetail } from './rendelesek/OrderDetail'

// Rendelések listája. A részletek külön fájlokban: src/pages/rendelesek/
// Lista

export default function Rendelesek() {
  const { isAdmin } = useAuth()
  const [openId, setOpenId] = useState<number | null>(null)
  const [szuro, setSzuro] = useState<'aktiv' | 'mind'>('aktiv')
  const [kereses, setKereses] = useState('')
  const [newKey, setNewKey] = useState(0) // új kulcs = friss, üres űrlap
  const [newOpen, setNewOpen] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)

  const list = useQuery(
    () => supabase.from(T.orders).select('*, locations(nev), rendelesi_helyek(nev), rendeles_tetelek(id, mennyiseg, beerkezett)')
      .order('rendelve', { ascending: false }).order('id', { ascending: false }).limit(300).returns<Order[]>(),
    [],
  )

  if (openId != null) {
    return <OrderDetail id={openId} onBack={(msg) => { setOpenId(null); setStatus(msg ?? null); list.reload() }} />
  }

  const rows = (list.data ?? [])
    .map((o) => ({ o, state: orderState(o, o.rendeles_tetelek) }))
    .filter(({ o, state }) =>
      (szuro === 'mind' || state === 'nyitott' || state === 'reszben') &&
      (!kereses || matches(`${o.azonosito} ${o.locations?.nev ?? ''} ${o.rendelesi_helyek?.nev ?? ''} ${o.megjegyzes ?? ''}`, kereses)))

  return (
    <div>
      <NewOrderModal
        key={newKey}
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onSaved={(azon) => { setNewOpen(false); setStatus({ kind: 'ok', text: `A(z) ${azon} rendelés felvéve.` }); list.reload() }}
      />

      <div className="filters">
        <Field label="Mutasd">
          <select value={szuro} onChange={(e) => setSzuro(e.target.value as 'aktiv' | 'mind')}>
            <option value="aktiv">Nyitott és részben megérkezett</option>
            <option value="mind">Mind (teljesült és lezárt is)</option>
          </select>
        </Field>
        <Field label="Keresés">
          <input type="search" className="search-input" value={kereses} onChange={(e) => setKereses(e.target.value)}
            placeholder="Azonosító, honnan, lerakat, megjegyzés…" />
        </Field>
      </div>

      <div className="toolbar">
        {status && <Notice kind={status.kind}>{status.text}</Notice>}
        {isAdmin && <button type="button" onClick={() => { setNewKey((k) => k + 1); setStatus(null); setNewOpen(true) }}>+ Új rendelés</button>}
      </div>

      <Loading loading={list.loading} error={list.error} />
      <div className="table-wrap">
        <table>
          <thead><tr><th>Azonosító</th><th>Honnan</th><th>Lerakat</th><th>Rendelve</th><th>Tételek</th><th>Állapot</th><th></th></tr></thead>
          <tbody>
            {rows.map(({ o, state }) => {
              const items = o.rendeles_tetelek ?? []
              return (
                <tr key={o.id} className="row-click" onClick={() => setOpenId(o.id)}>
                  <td><strong>{o.azonosito}</strong></td>
                  <td>{o.rendelesi_helyek?.nev ?? <span className="muted">—</span>}</td>
                  <td>{o.locations?.nev}</td>
                  <td>{o.rendelve}</td>
                  <td>{items.filter(itemDone).length} / {items.length} megérkezett</td>
                  <td><StateBadge state={state} /></td>
                  <td><button type="button" className="link" onClick={(e) => { e.stopPropagation(); setOpenId(o.id) }}>Megnyitás</button></td>
                </tr>
              )
            })}
            {!list.loading && !rows.length && (
              <tr><td colSpan={7} className="muted">
                {list.data?.length ? 'Nincs a szűrésnek megfelelő rendelés.' : 'Még nincs rendelés.'}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
