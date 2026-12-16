// Lejárat-állapot a Készlet és a Kivét/Selejtezés képernyőhöz. Ugyanaz a szabály, mint a napi
// adatbázis-ellenőrzésé (check_expiry): a kategória figyelmeztetési ideje, alapból 30 nap.

export type ExpiryState = 'lejart' | 'hamarosan' | null

const pad = (n: number) => String(n).padStart(2, '0')

/** A mai nap ÉÉÉÉ-HH-NN alakban, helyi (magyar) idő szerint — nem UTC. */
export function todayLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Hány nap van a lejáratig (negatív: már lejárt). */
export function daysUntil(lejarat: string, today = todayLocal()): number {
  return Math.round((Date.parse(lejarat) - Date.parse(today)) / 864e5)
}

export function expiryState(lejarat: string | null | undefined, figyelmeztetesNap: number | null | undefined): ExpiryState {
  if (!lejarat) return null
  const d = daysUntil(lejarat)
  if (d < 0) return 'lejart'
  if (d <= (figyelmeztetesNap ?? 30)) return 'hamarosan'
  return null
}

/** Rövid felirat: "lejárt", "ma lejár", "holnap", "12 nap". */
export function expiryLabel(lejarat: string): string {
  const d = daysUntil(lejarat)
  if (d < 0) return 'lejárt'
  if (d === 0) return 'ma lejár'
  if (d === 1) return 'holnap lejár'
  return `${d} nap`
}
