import type { AuditState } from '../../lib/types'

const STATE_LABEL: Record<AuditState, string> = {
  FOLYAMATBAN: 'Számolás folyamatban',
  BEKULDVE: 'Jóváhagyásra vár',
  JOVAHAGYVA: 'Jóváhagyva',
}

export function AuditStateBadge({ state }: { state: AuditState }) {
  return <span className={`badge badge--audit-${state.toLowerCase()}`}>{STATE_LABEL[state]}</span>
}
