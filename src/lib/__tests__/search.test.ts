import { describe, expect, it } from 'vitest'
import { matches, normalize, productOptions } from '../search'

describe('keresés', () => {
  it('ékezet- és kisbetű-független', () => {
    expect(normalize('Fecskendő ÜŰ')).toBe('fecskendo uu')
    expect(matches('Kesztyű nitril M', 'kesztyu')).toBe(true)
    expect(matches('BD MDS Emerald fecskendő 2ml', 'EMERALD')).toBe(true)
  })
  it('minden szónak szerepelnie kell, tetszőleges sorrendben', () => {
    expect(matches('Tű 21G x 1,5', 'tu 21g')).toBe(true)
    expect(matches('Tű 21G x 1,5', '21g tu')).toBe(true)
    expect(matches('Tű 21G x 1,5', 'tu 23g')).toBe(false)
  })
  it('üres keresés mindenre illeszkedik', () => {
    expect(matches('bármi', '')).toBe(true)
    expect(matches('bármi', '   ')).toBe(true)
  })
  it('terméklista a legördülőhöz, cikkszám a hintben', () => {
    expect(productOptions([{ id: 7, nev: 'Kesztyű', cikkszam: '123' }, { id: 8, nev: 'Tű', cikkszam: null }])).toEqual([
      { value: '7', label: 'Kesztyű', hint: 'Cikkszám: 123' },
      { value: '8', label: 'Tű', hint: undefined },
    ])
  })
})
