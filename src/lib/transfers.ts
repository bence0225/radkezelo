import { supabase } from './supabase'
import type { PlaceBalance } from './types'

/** Egy felhasználási hely tételenkénti összesítője: raktárból kapott, átvett, átadott, egyenleg. */
export function placeBalance(hely: number) {
  return supabase.rpc('hely_egyenleg', { hely }).then(({ data, error }) => ({ data: (data ?? []) as PlaceBalance[], error }))
}
