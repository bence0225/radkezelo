import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { daysUntil, expiryLabel, expiryState, todayLocal } from '../expiry'

describe('lejárat', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 16, 10, 0)) // 2026. dec. 16., helyi idő
  })
  afterEach(() => { vi.useRealTimers() })

  it('a mai nap helyi idő szerint', () => {
    expect(todayLocal()).toBe('2026-12-16')
  })

  it('napok a lejáratig', () => {
    expect(daysUntil('2026-12-16')).toBe(0)
    expect(daysUntil('2026-12-17')).toBe(1)
    expect(daysUntil('2026-12-15')).toBe(-1)
  })

  it('állapot: lejárt / hamarosan / rendben', () => {
    expect(expiryState('2026-12-15', 30)).toBe('lejart')
    expect(expiryState('2026-12-16', 30)).toBe('hamarosan')   // a lejárat napján még nem lejárt
    expect(expiryState('2027-01-15', 30)).toBe('hamarosan')   // pont a figyelmeztetési időn belül
    expect(expiryState('2027-01-16', 30)).toBeNull()
    expect(expiryState(null, 30)).toBeNull()                  // lejárat nélkül nincs jelölés
  })

  it('alapból 30 nap a figyelmeztetési idő', () => {
    expect(expiryState('2027-01-15', null)).toBe('hamarosan')
    expect(expiryState('2027-01-16', undefined)).toBeNull()
  })

  it('felirat', () => {
    expect(expiryLabel('2026-12-15')).toBe('lejárt')
    expect(expiryLabel('2026-12-16')).toBe('ma lejár')
    expect(expiryLabel('2026-12-17')).toBe('holnap lejár')
    expect(expiryLabel('2026-12-28')).toBe('12 nap')
  })
})
