import { breakdown, fmtNum, round3, type Unit } from '../lib/packaging'
import type { Packaging } from '../lib/types'
import { Field } from './ui'

interface Props {
  base: string | undefined
  units: Unit[]
  qty: string
  onQty: (v: string) => void
  unit: Unit | undefined
  onUnit: (nev: string) => void
}

// Mennyiség + egység (db / karton / raklap …) egy sorban, alatta az átváltás: "= 9 600 db".
// Ha a terméknek nincs csomagolása, csak a szám mező látszik, mint eddig.
export function QuantityField({ base, units, qty, onQty, unit, onUnit }: Props) {
  const total = unit && qty ? round3(Number(qty) * unit.tartalom) : 0
  return (
    <Field label={`Mennyiség${base && units.length <= 1 ? ` (${base})` : ''}`}>
      <div className="qty">
        <input type="number" min="0" step="any" value={qty} onChange={(e) => onQty(e.target.value)} required />
        {units.length > 1 && unit && (
          <select value={unit.nev} onChange={(e) => onUnit(e.target.value)} aria-label="Egység">
            {units.map((u) => (
              <option key={u.nev} value={u.nev}>
                {u.csomagolas ? `${u.nev} (${fmtNum(u.tartalom)} ${base})` : u.nev}
              </option>
            ))}
          </select>
        )}
      </div>
      {unit?.csomagolas && !!total && <small className="qty__hint">= {fmtNum(total)} {base}</small>}
    </Field>
  )
}

// Alapegységű mennyiség csomagolásban, halványan a szám alatt: "1 raklap + 4 karton + 30 db".
// Ha a terméknek nincs csomagolása (vagy egybe sem fér bele), nem jelenik meg semmi.
export function PackBreakdown({ qty, base, packs }: { qty: number; base: string | undefined; packs: Pick<Packaging, 'nev' | 'mennyiseg'>[] | null | undefined }) {
  const b = breakdown(qty, base ?? '', packs)
  return b ? <span className="qty-breakdown">{b}</span> : null
}
