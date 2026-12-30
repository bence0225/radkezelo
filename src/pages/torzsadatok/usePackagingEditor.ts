import { useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { T } from '../../lib/tables'
import { round3 } from '../../lib/packaging'
import type { Packaging } from '../../lib/types'

// Egy csomagolási szint szerkesztés közben. A tartalom megadható egy kisebb szinthez képest is
// ("raklap = 48 karton"); mentéskor alapegységre számoljuk át (raklap = 4 800 db).
export interface PackRow {
  key: number          // helyi azonosító a sorhoz (a hivatkozásokhoz)
  id?: number          // már mentett szintnél az adatbázis-azonosító
  nev: string
  tartalom: string
  ref: number          // 0 = alapegység, különben egy korábbi sor key-e
}

/** Sorról sorra: tartalom × a hivatkozott szint alapegységben mért tartalma. */
export function packBases(rows: PackRow[]): Map<number, number> {
  const m = new Map<number, number>([[0, 1]])
  for (const r of rows) m.set(r.key, round3(Number(r.tartalom) * (m.get(r.ref) ?? NaN)))
  return m
}

/** Egy termék csomagolási szintjeinek szerkesztése: állapot, ellenőrzés, mentés. */
export function usePackagingEditor() {
  const [packs, setPacks] = useState<PackRow[]>([])
  const [packsOrig, setPacksOrig] = useState<number[]>([]) // a szerkesztés előtt mentett szintek id-i
  const [defaultKey, setDefaultKey] = useState(0)        // "szokásos beérkezés": 0 = alapegység
  const nextKey = useRef(1)
  const bases = packBases(packs)

  function reset() {
    setPacks([]); setPacksOrig([]); setDefaultKey(0)
  }

  function load(packagings: Packaging[] | null | undefined) {
    const saved = [...(packagings ?? [])].sort((a, b) => a.mennyiseg - b.mennyiseg)
    const rows = saved.map((c) => ({ key: nextKey.current++, id: c.id, nev: c.nev, tartalom: String(c.mennyiseg), ref: 0 }))
    setPacks(rows); setPacksOrig(saved.map((c) => c.id))
    setDefaultKey(rows[saved.findIndex((c) => c.alapertelmezett)]?.key ?? 0)
  }

  function add() {
    setPacks((prev) => [...prev, { key: nextKey.current++, nev: '', tartalom: '', ref: prev.length ? prev[prev.length - 1].key : 0 }])
  }
  function update(key: number, patch: Partial<PackRow>) {
    setPacks((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  }
  function remove(key: number) {
    // A rá hivatkozó szintek ne vesszenek el: átszámoljuk őket alapegységre
    setPacks((prev) => prev.filter((r) => r.key !== key).map((r) =>
      r.ref === key ? { ...r, ref: 0, tartalom: String(bases.get(r.key) ?? '') } : r))
    if (defaultKey === key) setDefaultKey(0)
  }

  /** Hibaüzenet, ha a szintek nem menthetők (null: rendben). */
  function validate(mertekegyseg: string): string | null {
    const names = new Set<string>()
    for (const r of packs) {
      const n = r.nev.trim().toLowerCase()
      if (n === mertekegyseg.trim().toLowerCase()) return `A csomagolás neve nem lehet ugyanaz, mint a mértékegység („${r.nev.trim()}”).`
      if (names.has(n)) return `Két csomagolási szintnek ugyanaz a neve: „${r.nev.trim()}”.`
      names.add(n)
      const b = bases.get(r.key)
      if (!b || !Number.isFinite(b) || b <= 0) return `A(z) „${r.nev.trim()}” tartalma nem érvényes.`
    }
    return null
  }

  /** A szintek mentése egy már elmentett termékhez. Hibaüzenetet ad vissza (null: siker). */
  async function save(pid: number): Promise<string | null> {
    const keep = new Set(packs.flatMap((r) => (r.id ? [r.id] : [])))
    const removed = packsOrig.filter((id) => !keep.has(id))
    if (removed.length) {
      const { error } = await supabase.from(T.packagings).delete().in('id', removed)
      if (error) return error.message
    }
    // Előbb mindet levesszük alapértelmezettről (termékenként csak egy lehet), a végén beállítjuk
    const { error: resetError } = await supabase.from(T.packagings).update({ alapertelmezett: false }).eq('product_id', pid)
    if (resetError) return resetError.message
    for (const r of packs.filter((x) => x.id)) {
      const { error } = await supabase.from(T.packagings).update({ nev: r.nev.trim(), mennyiseg: bases.get(r.key) }).eq('id', r.id!)
      if (error) return error.message
    }
    const fresh = packs.filter((x) => !x.id).map((r) => ({ product_id: pid, nev: r.nev.trim(), mennyiseg: bases.get(r.key) }))
    if (fresh.length) {
      const { error } = await supabase.from(T.packagings).insert(fresh)
      if (error) return error.message
    }
    const def = packs.find((r) => r.key === defaultKey)
    if (def) {
      const { error } = await supabase.from(T.packagings).update({ alapertelmezett: true }).eq('product_id', pid).eq('nev', def.nev.trim())
      if (error) return error.message
    }
    return null
  }

  return { packs, bases, defaultKey, setDefaultKey, reset, load, add, update, remove, validate, save }
}

export type PackagingEditorState = ReturnType<typeof usePackagingEditor>
