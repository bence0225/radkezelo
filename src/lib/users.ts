import { supabase } from './supabase'
import type { Profile } from './types'

/** Kollégák neve a naplóhoz / leltárhoz. Biztonsági okból csak azonosító és név jön (e-mail nem). */
export function userNames() {
  return supabase.rpc('user_names').then(({ data, error }) => ({ data: (data ?? []) as Pick<Profile, 'id' | 'nev'>[], error }))
}
