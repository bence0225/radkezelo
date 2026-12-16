-- Lejárat-riasztás és selejtezés.
-- Egyszer futtatandó egy már élő projekten: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza, az ütemezést lásd a fájl végén.)
--
-- * Kategóriánként beállítható, hány nappal a lejárat előtt jöjjön figyelmeztetés (alapból 30).
-- * Minden reggel egy ütemezett feladat (pg_cron) végignézi a készletet, és "Hamarosan lejár" /
--   "Lejárt" értesítést küld (csengő + e-mail) — tételenként és típusonként csak egyszer.
-- * Új mozgástípus: SELEJT (selejtezés). Az indok kötelező, a negatív készlet tilalma rá is érvényes.

-- 1) Figyelmeztetési idő kategóriánként
alter table public.kategoriak
  add column lejarat_figyelmeztetes_nap integer not null default 30 check (lejarat_figyelmeztetes_nap >= 0);

-- 2) Új mozgástípus: selejtezés
alter table public.stock_movements drop constraint stock_movements_tipus_check;
alter table public.stock_movements add constraint stock_movements_tipus_check
  check (tipus in ('BEVET', 'KIVET', 'JAVITAS', 'SELEJT'));

-- 3) Új értesítéstípusok + melyik tételről szól (LOT, lejárat)
alter table public.ertesitesek drop constraint ertesitesek_tipus_check;
alter table public.ertesitesek add constraint ertesitesek_tipus_check
  check (tipus in ('ALACSONY', 'ELFOGYOTT', 'NEGATIV', 'LEJAR', 'LEJART'));
alter table public.ertesitesek
  add column lot     text,
  add column lejarat date;

-- 4) Mozgás-ellenőrzés: selejtezésnél kötelező az indok, és csak csökkenthet
create or replace function public.check_movement_requirements() returns trigger
language plpgsql set search_path = public as $$
declare k public.kategoriak;
begin
  if new.tipus = 'BEVET' then
    select c.* into k from public.kategoriak c
      join public.products p on p.kategoria_id = c.id where p.id = new.product_id;
    if k.lot_kotelezo and coalesce(btrim(new.lot), '') = '' then
      raise exception 'Ennél a kategóriánál (%) a LOT megadása kötelező', k.nev;
    end if;
    if k.lejarat_kotelezo and new.lejarat is null then
      raise exception 'Ennél a kategóriánál (%) a lejárat megadása kötelező', k.nev;
    end if;
  end if;
  if new.tipus = 'KIVET' and new.felhasznalasi_hely_id is null then
    raise exception 'Kivételnél a felhasználási hely megadása kötelező';
  end if;
  if new.tipus = 'SELEJT' then
    if new.mennyiseg >= 0 then
      raise exception 'Selejtezés csak csökkentheti a készletet';
    end if;
    if coalesce(btrim(new.megjegyzes), '') = '' then
      raise exception 'Selejtezésnél az indok megadása kötelező';
    end if;
  end if;
  return new;
end $$;

-- 5) Napi lejárat-ellenőrzés. Visszaadja, hány értesítés jött létre.
--    Címzettek: az aktív Adminok és a lerakathoz rendelt aktív Felhasználók (mint a többi értesítésnél).
create or replace function public.check_expiry() returns integer
language plpgsql security definer set search_path = public as $$
declare
  ma       date := (now() at time zone 'Europe/Budapest')::date;
  r        record;
  napok    integer;
  v_tipus  text;
  v_uzenet text;
  db       integer;
  osszes   integer := 0;
begin
  for r in
    select s.product_id, s.location_id, s.lot, s.lejarat, s.mennyiseg,
           p.nev, p.mertekegyseg, l.nev as hely
    from public.stock s
    join public.products p   on p.id = s.product_id
    join public.kategoriak k on k.id = p.kategoria_id
    join public.locations l  on l.id = s.location_id
    where s.mennyiseg > 0 and s.lejarat is not null and p.aktiv and l.aktiv
      and s.lejarat <= ma + k.lejarat_figyelmeztetes_nap
  loop
    napok := r.lejarat - ma;
    if napok < 0 then
      v_tipus := 'LEJART';
      v_uzenet := format('%s (%s): lejárt (lejárat: %s, LOT: %s), még %s %s van belőle — selejtezni kell.',
        r.nev, r.hely, to_char(r.lejarat, 'YYYY-MM-DD'), coalesce(r.lot, '—'), trim_scale(r.mennyiseg), r.mertekegyseg);
    else
      v_tipus := 'LEJAR';
      v_uzenet := format('%s (%s): %s lejár (lejárat: %s, LOT: %s), készleten: %s %s.',
        r.nev, r.hely,
        case napok when 0 then 'ma' when 1 then 'holnap' else napok || ' nap múlva' end,
        to_char(r.lejarat, 'YYYY-MM-DD'), coalesce(r.lot, '—'), trim_scale(r.mennyiseg), r.mertekegyseg);
    end if;

    insert into public.ertesitesek (user_id, tipus, product_id, location_id, mennyiseg, uzenet, lot, lejarat)
    select u.id, v_tipus, r.product_id, r.location_id, r.mennyiseg, v_uzenet, r.lot, r.lejarat
    from public.users u
    where u.aktiv
      and (u.szerepkor = 'ADMIN'
           or exists (select 1 from public.user_locations ul where ul.user_id = u.id and ul.location_id = r.location_id))
      -- tételenként és típusonként csak egyszer szólunk
      and not exists (
        select 1 from public.ertesitesek e
        where e.user_id = u.id and e.tipus = v_tipus and e.product_id = r.product_id
          and e.location_id = r.location_id and e.lot is not distinct from r.lot and e.lejarat = r.lejarat);
    get diagnostics db = row_count;
    osszes := osszes + db;
  end loop;
  return osszes;
end $$;

-- Csak az ütemező (és a Dashboard) futtathatja, a böngészőből nem hívható
revoke execute on function public.check_expiry() from public, anon, authenticated;

-- 6) Ütemezés: minden nap 05:00 UTC-kor (magyar idő szerint 6–7 óra).
--    Ha az alábbi sor hibát ad, a pg_cron bővítményt a Dashboard → Database → Extensions
--    oldalon kell bekapcsolni, majd a fájl innentől újrafuttatható.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('lejarat-ellenorzes', '0 5 * * *', 'select public.check_expiry()');

-- 7) Első futtatás most, hogy ne kelljen holnap reggelig várni (az eredmény: létrehozott értesítések száma)
select public.check_expiry() as letrehozott_ertesitesek;
