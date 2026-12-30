import type { Status } from '../../components/ui'
import { supabase } from '../../lib/supabase'

export type { Status }

// Törlés csak akkor sikerül, ha semmi nem hivatkozik a sorra (FK, 23503-as hiba). A napló
// visszakereshetősége miatt pl. mozgással rendelkező termék nem törölhető — ilyenkor az
// "Aktív" kikapcsolása a megoldás, ezt jelezzük is a felhasználónak.
export function deleteStatus(error: { code?: string; message: string } | null, blocker: string): Status {
  if (!error) return { kind: 'ok', text: 'Törölve.' }
  if (error.code === '23503') return { kind: 'error', text: `Nem törölhető: ${blocker}. Helyette állítsd inaktívra.` }
  return { kind: 'error', text: error.message }
}

export async function deleteRow(table: string, id: number, blocker: string): Promise<Status> {
  // .select() nélkül egy RLS által csendben elnyelt törlés is "sikeresnek" látszana
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id')
  if (!error && !data?.length) return { kind: 'error', text: 'A törlés nem történt meg (nincs jogosultság, vagy már nem létezik).' }
  return deleteStatus(error, blocker)
}
