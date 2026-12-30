import { describe, expect, it } from 'vitest'
import { breakdown, defaultUnit, packagingFields, round3, unitsOf } from '../packaging'
import { packBases, type PackRow } from '../../pages/torzsadatok/usePackagingEditor'

// A magyar számformátum nem törő szóközt használ ("5 230"): összehasonlításhoz sima szóközre cseréljük
const sp = (s: string | null) => s?.replace(/\s/g, ' ') ?? null

const packs = [
  { nev: 'karton', mennyiseg: 100 },
  { nev: 'raklap', mennyiseg: 4800 },
]

describe('round3', () => {
  it('3 tizedesre kerekít (lebegőpontos hiba nélkül)', () => {
    expect(round3(1.1 * 3)).toBe(3.3)
    expect(round3(0.1 + 0.2)).toBe(0.3)
    expect(round3(2.0005)).toBe(2.001)
  })
})

describe('unitsOf', () => {
  it('alapegység elöl, utána a csomagolások növekvő tartalom szerint', () => {
    expect(unitsOf('db', [packs[1], packs[0]]).map((u) => u.nev)).toEqual(['db', 'karton', 'raklap'])
  })
  it('csomagolás nélkül csak az alapegység', () => {
    expect(unitsOf('ml', null)).toEqual([{ nev: 'ml', tartalom: 1, csomagolas: false }])
  })
})

describe('defaultUnit', () => {
  it('a "szokásos beérkezés" csomagolás, különben az alapegység', () => {
    expect(defaultUnit('db', [{ nev: 'karton', alapertelmezett: true }])).toBe('karton')
    expect(defaultUnit('db', [{ nev: 'karton', alapertelmezett: false }])).toBe('db')
    expect(defaultUnit('db', undefined)).toBe('db')
  })
})

describe('breakdown', () => {
  it('a legnagyobb csomagolástól bont', () => {
    expect(sp(breakdown(5230, 'db', packs))).toBe('1 raklap + 4 karton + 30 db')
  })
  it('pontosan kijövő mennyiségnél nincs maradék', () => {
    expect(sp(breakdown(9600, 'db', packs))).toBe('2 raklap')
  })
  it('null, ha egy csomagolásba sem fér bele, vagy nincs csomagolás / készlet', () => {
    expect(breakdown(30, 'db', packs)).toBeNull()
    expect(breakdown(500, 'db', [])).toBeNull()
    expect(breakdown(0, 'db', packs)).toBeNull()
  })
  it('tört mennyiséget is helyesen bont', () => {
    expect(sp(breakdown(125.5, 'ml', [{ nev: 'doboz', mennyiseg: 50 }]))).toBe('2 doboz + 25,5 ml')
  })
})

describe('packagingFields', () => {
  it('csomagolásnál kitölti a mezőket, alapegységnél mind null', () => {
    expect(packagingFields({ nev: 'karton', tartalom: 100, csomagolas: true }, 3))
      .toEqual({ csomagolas_nev: 'karton', csomagolas_db: 3, csomagolas_tartalom: 100 })
    expect(packagingFields({ nev: 'db', tartalom: 1, csomagolas: false }, 3))
      .toEqual({ csomagolas_nev: null, csomagolas_db: null, csomagolas_tartalom: null })
  })
})

describe('packBases (csomagolás-szerkesztő)', () => {
  it('a kisebb szinthez képest megadott tartalmat alapegységre számolja', () => {
    const rows: PackRow[] = [
      { key: 1, nev: 'karton', tartalom: '100', ref: 0 },   // karton = 100 db
      { key: 2, nev: 'raklap', tartalom: '48', ref: 1 },    // raklap = 48 karton
    ]
    const b = packBases(rows)
    expect(b.get(1)).toBe(100)
    expect(b.get(2)).toBe(4800)
  })
  it('érvénytelen tartalomnál NaN (a mentés ezt elutasítja)', () => {
    expect(packBases([{ key: 1, nev: 'x', tartalom: 'abc', ref: 0 }]).get(1)).toBeNaN()
  })
})
