import { useEffect } from 'react'

const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'visibilitychange'] as const
const KEY = 'utolso-aktivitas'

/**
 * Közös (klinikai) gépeken ne maradjon nyitva egy otthagyott munkamenet: ennyi perc
 * tétlenség után kijelentkeztet. Több fül esetén a legutóbbi aktivitás számít (localStorage).
 */
export function useIdleLogout(active: boolean, onIdle: () => void, minutes = 30) {
  useEffect(() => {
    if (!active) return
    const limit = minutes * 60_000
    const touch = () => { try { localStorage.setItem(KEY, String(Date.now())) } catch { /* privát mód */ } }
    const last = () => { try { return Number(localStorage.getItem(KEY)) || 0 } catch { return 0 } }
    // egy korábbi, régen abbahagyott munkamenetnél azonnal kijelentkeztet
    if (last() && Date.now() - last() > limit) { onIdle(); return }
    touch()
    EVENTS.forEach((e) => window.addEventListener(e, touch, { passive: true }))
    const timer = window.setInterval(() => { if (Date.now() - last() > limit) onIdle() }, 30_000)
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, touch))
      window.clearInterval(timer)
    }
  }, [active, onIdle, minutes])
}
