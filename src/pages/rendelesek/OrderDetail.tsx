import { useState } from 'react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { useQuery } from '../../lib/useQuery'
import type { Order, OrderItem } from '../../lib/types'
import { Loading, Modal, Notice, type Status } from '../../components/ui'
import { PackBreakdown } from '../../components/QuantityField'
import { fmtNum } from '../../lib/packaging'
import { itemDone, itemMissing, orderedText, orderState } from '../../lib/orders'
import { StateBadge } from './StateBadge'
import { ReceiveForm } from './ReceiveForm'

// Egy rendelés: tételek, beérkeztetés, lezárás

export function OrderDetail({ id, onBack }: { id: number; onBack: (msg?: Status) => void }) {
  const { isAdmin } = useAuth()
  const order = useQuery(() => supabase.from(T.orders).select('*, locations(nev), rendelesi_helyek(nev)').eq('id', id).returns<Order[]>(), [id])
  const items = useQuery(
    () => supabase.from(T.orderItems)
      .select('*, products(nev, mertekegyseg, cikkszam, termek_csomagolasok(*), kategoriak(lot_kotelezo, lejarat_kotelezo))')
      .eq('rendeles_id', id).order('id').returns<OrderItem[]>(),
    [id],
  )
  const [receiving, setReceiving] = useState<OrderItem | null>(null)
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)

  const o = order.data?.[0]
  const list = items.data ?? []
  const state = o ? orderState(o, list) : 'nyitott'
  const anyArrived = list.some((t) => t.beerkezett !== 0)

  async function setClosed(closed: boolean) {
    if (!o) return
    if (closed && !window.confirm('Lezárod a rendelést? A hiányzó tételeket a rendszer ezután nem várja, és nem lehet rájuk bevételezni (később újranyitható).')) return
    setBusy(true)
    const { error } = await supabase.from(T.orders).update({ lezarva: closed ? new Date().toISOString() : null }).eq('id', o.id)
    setStatus(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: closed ? 'Rendelés lezárva.' : 'Rendelés újranyitva.' })
    order.reload()
    setBusy(false)
  }

  async function remove() {
    if (!o || !window.confirm(`Biztosan törlöd a(z) ${o.azonosito} rendelést?`)) return
    setBusy(true)
    const { data, error } = await supabase.from(T.orders).delete().eq('id', o.id).select('id')
    setBusy(false)
    if (error) setStatus({ kind: 'error', text: error.code === '23503' ? 'Nem törölhető: már érkezett rá bevételezés. Helyette zárd le.' : error.message })
    else if (!data?.length) setStatus({ kind: 'error', text: 'A törlés nem történt meg (nincs jogosultság).' })
    else onBack({ kind: 'ok', text: `A(z) ${o.azonosito} rendelés törölve.` })
  }

  return (
    <div>
      <button type="button" className="link back-link" onClick={() => onBack()}>← Vissza a rendelésekhez</button>
      <Loading loading={order.loading || items.loading} error={order.error || items.error} />
      {o && (
        <>
          <div className="order-head">
            <h3>Rendelés: {o.azonosito}</h3>
            <StateBadge state={state} />
          </div>
          <dl className="order-meta">
            <div><dt>Honnan</dt><dd>{o.rendelesi_helyek?.nev ?? '—'}</dd></div>
            <div><dt>Lerakat</dt><dd>{o.locations?.nev}</dd></div>
            <div><dt>Rendelve</dt><dd>{o.rendelve}</dd></div>
            {o.megjegyzes && <div><dt>Megjegyzés</dt><dd>{o.megjegyzes}</dd></div>}
          </dl>

          {status && <Notice kind={status.kind}>{status.text}</Notice>}

          <div className="table-wrap">
            <table>
              <thead><tr><th>Termék</th><th className="num">Rendelve</th><th className="num">Beérkezett</th><th className="num">Hiányzik</th><th></th></tr></thead>
              <tbody>
                {list.map((t) => {
                  const base = t.products?.mertekegyseg ?? ''
                  const missing = itemMissing(t)
                  const done = itemDone(t)
                  return (
                    <tr key={t.id} className={done ? 'is-done' : undefined}>
                      <td className="wrap">{t.products?.nev}</td>
                      <td className="num">{orderedText(t, base)}</td>
                      <td className="num">
                        {fmtNum(t.beerkezett)} {base}
                        <PackBreakdown qty={t.beerkezett} base={base} packs={t.products?.termek_csomagolasok} />
                      </td>
                      <td className="num">
                        {done ? <span className="ok">✓ megjött</span> : <>{fmtNum(missing)} {base}<PackBreakdown qty={missing} base={base} packs={t.products?.termek_csomagolasok} /></>}
                      </td>
                      <td>
                        {!o.lezarva && (
                          <button type="button" className={done ? 'link' : undefined} onClick={() => { setStatus(null); setReceiving(t) }}>
                            Beérkeztetés
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {isAdmin && (
            <div className="order-actions">
              {o.lezarva
                ? <button type="button" className="link" disabled={busy} onClick={() => setClosed(false)}>Rendelés újranyitása</button>
                : state !== 'teljesult' && <button type="button" className="link" disabled={busy} onClick={() => setClosed(true)}>Rendelés lezárása (a hiányzó rész nem érkezik meg)</button>}
              {!anyArrived && <button type="button" className="link danger" disabled={busy} onClick={remove}>Rendelés törlése</button>}
            </div>
          )}

          <Modal open={receiving != null} title={`Beérkeztetés: ${receiving?.products?.nev ?? ''}`} onClose={() => setReceiving(null)}>
            {receiving && (
              <ReceiveForm
                key={receiving.id}
                item={receiving}
                order={o}
                onCancel={() => setReceiving(null)}
                onDone={(text) => { setReceiving(null); setStatus({ kind: 'ok', text }); items.reload() }}
              />
            )}
          </Modal>
        </>
      )}
    </div>
  )
}

// Egy tétel beérkeztetése = rendeléshez kötött bevételezés (ugyanazok a szabályok: LOT/lejárat a
