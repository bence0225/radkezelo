import type { Product } from './types'

// Ékezet- és kisbetű-független összehasonlításhoz: "Fecskendő" ~ "fecskendo"
export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

// Minden beírt szónak szerepelnie kell a szövegben, tetszőleges sorrendben
// ("tu 21g" megtalálja a "Tű 21G x 1,5"-öt)
export function matches(text: string, query: string): boolean {
  const t = normalize(text)
  return normalize(query).split(/\s+/).filter(Boolean).every((w) => t.includes(w))
}

export interface SearchOption {
  value: string
  label: string
  /** Halványan a név alatt jelenik meg, és rá is lehet keresni (pl. cikkszám). */
  hint?: string
}

// Terméklista a kereshető legördülőhöz: név szerint, a cikkszámra is lehet keresni
export function productOptions(products: Pick<Product, 'id' | 'nev' | 'cikkszam'>[] | null | undefined): SearchOption[] {
  return (products ?? []).map((p) => ({
    value: String(p.id),
    label: p.nev,
    hint: p.cikkszam ? `Cikkszám: ${p.cikkszam}` : undefined,
  }))
}
