import { describe, expect, it } from 'vitest'
import { itemDone, itemMissing, orderedText, orderState } from '../orders'
import type { OrderItem } from '../types'

const item = (mennyiseg: number, beerkezett: number) => ({ mennyiseg, beerkezett })

describe('rendelés-tétel', () => {
  it('kész, ha legalább a rendelt mennyiség megjött', () => {
    expect(itemDone(item(10, 10))).toBe(true)
    expect(itemDone(item(10, 12))).toBe(true)   // túlteljesült
    expect(itemDone(item(10, 9))).toBe(false)
  })
  it('hiány sosem negatív', () => {
    expect(itemMissing(item(10, 4))).toBe(6)
    expect(itemMissing(item(10, 12))).toBe(0)
  })
})

describe('rendelés állapota', () => {
  it('nyitott → részben → teljesült; a lezárás mindent felülír', () => {
    expect(orderState({ lezarva: null }, [item(10, 0), item(5, 0)])).toBe('nyitott')
    expect(orderState({ lezarva: null }, [item(10, 3), item(5, 0)])).toBe('reszben')
    expect(orderState({ lezarva: null }, [item(10, 10), item(5, 5)])).toBe('teljesult')
    expect(orderState({ lezarva: '2026-12-16T10:00:00Z' }, [item(10, 3)])).toBe('lezarva')
  })
  it('tétel nélküli rendelés nyitott', () => {
    expect(orderState({ lezarva: null }, [])).toBe('nyitott')
    expect(orderState({ lezarva: null }, null)).toBe('nyitott')
  })
})

describe('rendelt mennyiség szövege', () => {
  const base = { id: 1, rendeles_id: 1, product_id: 1, beerkezett: 0 } as unknown as OrderItem
  it('csomagolásban rendelve a csomagolás és az alapegység is látszik', () => {
    const t = { ...base, mennyiseg: 9600, csomagolas_nev: 'raklap', csomagolas_db: 2 } as OrderItem
    expect(orderedText(t, 'db').replace(/\s/g, ' ')).toBe('2 raklap (9600 db)') // a magyar formátum 4 jegyűt nem tagol
  })
  it('alapegységben rendelve csak a mennyiség', () => {
    const t = { ...base, mennyiseg: 50, csomagolas_nev: null, csomagolas_db: null } as OrderItem
    expect(orderedText(t, 'ml')).toBe('50 ml')
  })
})
