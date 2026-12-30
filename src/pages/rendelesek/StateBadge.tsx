import { ORDER_STATE_LABEL, type OrderState } from '../../lib/orders'

export function StateBadge({ state }: { state: OrderState }) {
  return <span className={`badge badge--${state}`}>{ORDER_STATE_LABEL[state]}</span>
}
