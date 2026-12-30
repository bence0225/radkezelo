import { supabase } from './supabase'
import type { Profile } from './types'
import { useQuery } from './useQuery'

/** Kollégák neve a naplóhoz / leltárhoz. Biztonsági okból csak azonosító és név jön (e-mail nem). */
export function userNames() {
  return supabase.rpc('user_names').then(({ data, error }) => ({ data: (data ?? []) as Pick<Profile, 'id' | 'nev'>[], error }))
}

/** Névkereső függvény: azonosítóból név ("—", ha nincs). */
export function useUserNames(): (id: string | null | undefined) => string {
  const users = useQuery(userNames, [])
  return (id) => (id ? users.data?.find((u) => u.id === id)?.nev ?? '—' : '—')
}
