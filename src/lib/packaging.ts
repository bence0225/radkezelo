import type { Movement, Packaging } from './types'

type Pack = Pick<Packaging, 'nev' | 'mennyiseg'>

/** Egy választható egység: az alapegység (tartalom = 1) vagy egy csomagolás. */
export interface Unit {
  nev: string
  tartalom: number
  csomagolas: boolean
}

// 3 tizedesre kerekítés (ugyanaz a pontosság, mint az adatbázisban), hogy pl. 1,1 × 3 ne
// legyen 3,3000000000000003
export const round3 = (x: number) => Math.round(x * 1000) / 1000

export const fmtNum = (x: number) => x.toLocaleString('hu-HU', { maximumFractionDigits: 3 })

/** Alapegység + csomagolások, növekvő tartalom szerint (db, karton, raklap). */
export function unitsOf(base: string, packs: Pack[] | null | undefined): Unit[] {
  const sorted = [...(packs ?? [])].sort((a, b) => a.mennyiseg - b.mennyiseg)
  return [{ nev: base, tartalom: 1, csomagolas: false }, ...sorted.map((p) => ({ nev: p.nev, tartalom: p.mennyiseg, csomagolas: true }))]
}

/** Az alapértelmezett ("szokásos beérkezés") csomagolás neve, vagy az alapegység. */
export function defaultUnit(base: string, packs: Pick<Packaging, 'nev' | 'alapertelmezett'>[] | null | undefined): string {
  return packs?.find((p) => p.alapertelmezett)?.nev ?? base
}

/**
 * Alapegységű mennyiség felbontása csomagolásokra, a legnagyobbtól kezdve:
 * 5 230 db → "1 raklap + 4 karton + 30 db". Ha egyetlen csomagolásba sem fér bele, null.
 */
export function breakdown(qty: number, base: string, packs: Pack[] | null | undefined): string | null {
  if (!packs?.length || qty <= 0) return null
  let rest = qty
  const parts: string[] = []
  for (const p of [...packs].sort((a, b) => b.mennyiseg - a.mennyiseg)) {
    const n = Math.floor(round3(rest / p.mennyiseg))
    if (n > 0) {
      parts.push(`${fmtNum(n)} ${p.nev}`)
      rest = round3(rest - n * p.mennyiseg)
    }
  }
  if (!parts.length) return null
  if (rest > 0) parts.push(`${fmtNum(rest)} ${base}`)
  return parts.join(' + ')
}

/** A mozgás csomagolás-mezői a beszúráshoz (alapegységnél mindhárom null). */
export function packagingFields(unit: Unit, qty: number): Pick<Movement, 'csomagolas_nev' | 'csomagolas_db' | 'csomagolas_tartalom'> {
  return unit.csomagolas
    ? { csomagolas_nev: unit.nev, csomagolas_db: qty, csomagolas_tartalom: unit.tartalom }
    : { csomagolas_nev: null, csomagolas_db: null, csomagolas_tartalom: null }
}
