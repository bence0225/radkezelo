// Supabase Edge Function: e-mail az új értesítésekről.
//
// Egy Database Webhook hívja meg minden új `ertesitesek` sornál (INSERT), és a Resend
// szolgáltatással elküldi az értesítést a címzett bejelentkezési e-mail-címére.
//
// Beállítás (Supabase Dashboard):
//   1. Edge Functions → Deploy a new function → Via Editor, név: ertesites-email,
//      tartalom: ez a fájl. A függvény beállításainál a "Verify JWT" legyen KIKAPCSOLVA —
//      a hívót a lenti titkos fejléc azonosítja.
//   2. Edge Functions → Secrets:
//        RESEND_API_KEY   – a Resend API-kulcsa (resend.com → API Keys)
//        ERTESITES_FROM   – feladó, pl. "Raktárkezelő <raktar@sajatdomain.hu>"
//                           (a domaint a Resendben hitelesíteni kell)
//        WEBHOOK_SECRET   – egy hosszú (legalább 32 karakteres), véletlen szöveg
//        APP_URL          – opcionális, az alkalmazás címe a levél aljára
//   3. Database → Webhooks → Create: tábla public.ertesitesek, esemény Insert,
//      típus Supabase Edge Functions → ertesites-email, HTTP header:
//      x-webhook-secret = ugyanaz, mint a WEBHOOK_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

const TARGY: Record<string, string> = {
  NEGATIV: 'Negatív készlet',
  ELFOGYOTT: 'Elfogyott a készlet',
  ALACSONY: 'Alacsony készlet',
  LEJART: 'Lejárt termék — selejtezni kell',
  LEJAR: 'Hamarosan lejáró termék',
}

// Időzítés-biztos összehasonlítás (a titok ne legyen kitalálható a válaszidőből)
function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 })
  const secret = Deno.env.get('WEBHOOK_SECRET')
  if (!secret || !safeEqual(req.headers.get('x-webhook-secret') ?? '', secret)) {
    return new Response('Unauthorized', { status: 401 })
  }

  let body: { type?: string; record?: { id?: number } }
  try { body = await req.json() } catch { return new Response('Bad Request', { status: 400 }) }
  if (body.type !== 'INSERT' || !Number.isInteger(body.record?.id)) return new Response('ignored')

  // A kérésben kapott adatokban nem bízunk: az értesítést az adatbázisból olvassuk vissza,
  // és csak friss (10 percnél nem régebbi) sorról küldünk levelet — így egy kiszivárgott
  // titokkal sem lehet tetszőleges szöveget tetszőleges címre küldetni, sem régit újraküldeni.
  const { data: record, error: recError } = await supabase.from('ertesitesek')
    .select('id, user_id, tipus, uzenet, letrehozva').eq('id', body.record!.id!).maybeSingle()
  if (recError) return new Response('db error', { status: 500 })
  if (!record) return new Response('ignored: not found')
  if (Date.now() - Date.parse(record.letrehozva) > 10 * 60_000) return new Response('ignored: stale')

  const { data: user, error } = await supabase.from('users').select('email, nev, aktiv').eq('id', record.user_id).single()
  if (error) return new Response('db error', { status: 500 })
  if (!user.aktiv) return new Response('skipped: inactive user')

  const appUrl = Deno.env.get('APP_URL')
  const text = [
    `Kedves ${user.nev}!`,
    '',
    record.uzenet,
    '',
    appUrl ? `Részletek a Raktárkezelőben: ${appUrl}` : 'Részletek a Raktárkezelőben, a csengő ikonnál.',
    '',
    '— Raktárkezelő, SZTE Radiológiai Klinika (automatikus értesítés)',
  ].join('\n')

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('ERTESITES_FROM'),
      to: user.email,
      subject: `Raktárkezelő: ${TARGY[record.tipus] ?? 'Értesítés'}`,
      text,
    }),
  })
  if (!res.ok) { console.error('Resend hiba', res.status, await res.text()); return new Response('mail error', { status: 502 }) }
  return new Response('ok')
})
