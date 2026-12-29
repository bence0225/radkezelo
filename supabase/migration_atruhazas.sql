-- Átruházás felhasználási helyek között (pl. Elektív CT → Titkárság).
-- Egyszer futtatandó: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.)
--
-- A felhasználási helyeknek nincs raktári készletük: azt tartjuk nyilván, mi került oda.
-- Egy hely egyenlege tételenként (termék + LOT + lejárat):
--     raktárból kapott (KIVET, a javításokkal együtt) + másik helyről átvett − másik helyre átadott
-- Az átruházás a raktár készletét nem érinti; mindkét hely leltárívén megjelenik
-- (az egyiknél „átadva”, a másiknál „átvéve”). A sorok nem módosíthatók és nem törölhetők
-- (mint a napló); tévedést visszairányú átruházással lehet helyrehozni.

create table public.atruhazasok (
  id                  bigint generated always as identity primary key,
  product_id          bigint not null references public.products (id) on delete cascade,
  lot                 text,
  lejarat             date,
  mennyiseg           numeric(12, 3) not null check (mennyiseg > 0),   -- alapegységben
  honnan_hely_id      bigint not null references public.felhasznalasi_helyek (id),
  hova_hely_id        bigint not null references public.felhasznalasi_helyek (id),
  felhasznalo_id      uuid not null references public.users (id),
  idopont             timestamptz not null default now(),
  megjegyzes          text,
  csomagolas_nev      text,            -- ha csomagolásban adták át (pl. "doboz")
  csomagolas_db       numeric(12, 3),
  csomagolas_tartalom numeric(12, 3),
  constraint atruhazasok_kulonbozo_hely check (honnan_hely_id <> hova_hely_id)
);
-- RLS rögtön a tábla után (lásd schema.sql: a Studio RLS-asszisztense miatt)
alter table public.atruhazasok enable row level security;

create index on public.atruhazasok (honnan_hely_id);
create index on public.atruhazasok (hova_hely_id);
create index on public.atruhazasok (product_id);
create index on public.atruhazasok (idopont desc);

-- A felhasználási helyek közösek, ezért az átruházásokat minden bejelentkezett felhasználó látja.
-- Írni csak az ellenőrzött atruhazas() függvénnyel lehet.
create policy atruhazasok_read on public.atruhazasok for select to authenticated using (true);
revoke all on public.atruhazasok from anon, authenticated;
grant select on public.atruhazasok to authenticated;

-- Egy felhasználási hely tételenkénti összesítője (a leltárívhez és az átruházás tételválasztójához).
-- security definer: a raktárból kapott mennyiséget minden lerakatból összesíti, akkor is, ha a
-- felhasználó az adott lerakat mozgásait egyébként nem láthatja (csak összeget ad vissza).
create function public.hely_egyenleg(hely bigint)
returns table (product_id bigint, lot text, lejarat date, kapott numeric, atvett numeric, atadott numeric, egyenleg numeric)
language sql stable security definer set search_path = public as $$
  select t.product_id, t.lot, t.lejarat,
         sum(t.kapott), sum(t.atvett), sum(t.atadott),
         sum(t.kapott) + sum(t.atvett) - sum(t.atadott)
  from (
    -- kivét ide (−), és annak javítása (+): előjelfordítva ez az idekerült mennyiség
    select m.product_id, m.lot, m.lejarat, -m.mennyiseg as kapott, 0::numeric as atvett, 0::numeric as atadott
    from public.stock_movements m
    where m.felhasznalasi_hely_id = hely and m.tipus in ('KIVET', 'JAVITAS')
    union all
    select a.product_id, a.lot, a.lejarat, 0, a.mennyiseg, 0 from public.atruhazasok a where a.hova_hely_id = hely
    union all
    select a.product_id, a.lot, a.lejarat, 0, 0, a.mennyiseg from public.atruhazasok a where a.honnan_hely_id = hely
  ) t
  group by t.product_id, t.lot, t.lejarat
  having sum(t.kapott) <> 0 or sum(t.atvett) <> 0 or sum(t.atadott) <> 0
$$;

-- Átruházás: legfeljebb annyi adható át, amennyi a kiinduló helyen az adott tételből nyilvántartva van
create function public.atruhazas(
  termek bigint, tetel_lot text, tetel_lejarat date, menny numeric,
  honnan bigint, hova bigint, megj text default null,
  cs_nev text default null, cs_db numeric default null, cs_tartalom numeric default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare van numeric; uj bigint;
begin
  if auth.uid() is null then
    raise exception 'Bejelentkezés szükséges';
  end if;
  if menny is null or menny <= 0 then
    raise exception 'A mennyiségnek 0-nál nagyobbnak kell lennie';
  end if;
  if honnan = hova then
    raise exception 'A kiinduló és a cél felhasználási hely nem lehet ugyanaz';
  end if;
  if not exists (select 1 from public.felhasznalasi_helyek where id = hova and aktiv) then
    raise exception 'A cél felhasználási hely nem létezik vagy inaktív';
  end if;
  if cs_nev is not null and (cs_db is null or cs_db <= 0 or cs_tartalom is null or cs_tartalom <= 0
                             or abs(menny - round(cs_db * cs_tartalom, 3)) > 0.0005) then
    raise exception 'A csomagolási adatok nem egyeznek a mennyiséggel';
  end if;

  -- egyszerre ugyanarról a helyről ugyanabból a termékből csak egy átruházás fusson
  perform pg_advisory_xact_lock(hashtextextended(format('atruhazas:%s:%s', honnan, termek), 0));

  select coalesce(sum(e.egyenleg), 0) into van
  from public.hely_egyenleg(honnan) e
  where e.product_id = termek and e.lot is not distinct from tetel_lot and e.lejarat is not distinct from tetel_lejarat;
  if menny > van then
    raise exception 'Nincs elég a kiinduló helyen: ebből a tételből csak % van nyilvántartva', trim_scale(van);
  end if;

  insert into public.atruhazasok (product_id, lot, lejarat, mennyiseg, honnan_hely_id, hova_hely_id, felhasznalo_id,
                                  megjegyzes, csomagolas_nev, csomagolas_db, csomagolas_tartalom)
  values (termek, tetel_lot, tetel_lejarat, menny, honnan, hova, auth.uid(),
          nullif(btrim(megj), ''), cs_nev, cs_db, cs_tartalom)
  returning id into uj;
  return uj;
end $$;

revoke execute on function public.hely_egyenleg(bigint),
  public.atruhazas(bigint, text, date, numeric, bigint, bigint, text, text, numeric, numeric) from public, anon;
grant execute on function public.hely_egyenleg(bigint),
  public.atruhazas(bigint, text, date, numeric, bigint, bigint, text, text, numeric, numeric) to authenticated;

notify pgrst, 'reload schema';
