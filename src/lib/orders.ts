import type { Order, OrderItem } from './types'

export type OrderState = 'nyitott' | 'reszben' | 'teljesult' | 'lezarva'

export const ORDER_STATE_LABEL: Record<OrderState, string> = {
  nyitott: 'Nyitott',
  reszben: 'Részben megérkezett',
  teljesult: 'Teljesült',
  lezarva: 'Lezárva',
}

type ItemQty = Pick<OrderItem, 'mennyiseg' | 'beerkezett'>

export const itemDone = (t: ItemQty) => t.beerkezett >= t.mennyiseg
export const itemMissing = (t: ItemQty) => Math.max(0, t.mennyiseg - t.beerkezett)

// Lezárva, ha kézzel lezárták; teljesült, ha minden tétel megjött; részben, ha valami már megjött
export function orderState(o: Pick<Order, 'lezarva'>, items: ItemQty[] | null | undefined): OrderState {
  if (o.lezarva) return 'lezarva'
  const list = items ?? []
  if (list.length && list.every(itemDone)) return 'teljesult'
  if (list.some((t) => t.beerkezett > 0)) return 'reszben'
  return 'nyitott'
}
