-- Leltár / audit: a lerakat készletének megszámolása, eltérések, Admin-jóváhagyás.
-- Egyszer futtatandó egy már élő projekten: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.)
--
-- Folyamat: FOLYAMATBAN (számolás) → BEKULDVE (jóváhagyásra vár) → JOVAHAGYVA.
--   * Indításkor pillanatkép készül a könyv szerinti készletről, tételenként (termék+LOT+lejárat).
--   * A számolt mennyiséget a lerakathoz hozzáférő felhasználók írják be.
--   * Jóváhagyáskor (csak Admin) minden eltérésre egy LELTAR korrekciós mozgás kerül a naplóba,
--     így a készlet a számolt értékre áll. Az Admin vissza is küldheti javításra.
-- Minden állapotváltás ellenőrzött függvényen keresztül történik (a táblák közvetlenül nem írhatók,
-- kivéve a számolt mennyiséget), és LELTAR mozgást csak a jóváhagyás hozhat létre.

create table public.leltarak (
  id          bigint generated always as identity primary key,
  location_id bigint not null references public.locations (id),
  allapot     text not null default 'FOLYAMATBAN' check (allapot in ('FOLYAMATBAN', 'BEKULDVE', 'JOVAHAGYVA')),
  megjegyzes  text,
  letrehozta  uuid references public.users (id) on delete set null,
  letrehozva  timestamptz not null default now(),
  bekuldte    uuid references public.users (id) on delete set null,
  bekuldve    timestamptz,
  jovahagyta  uuid references public.users (id) on delete set null,
  jovahagyva  timestamptz
);

create table public.leltar_tetelek (
  id            bigint generated always as identity primary key,
  leltar_id     bigint not null references public.leltarak (id) on delete cascade,
  product_id    bigint not null references public.products (id) on delete cascade,
  lot           text,
  lejarat       date,
  konyv_szerint numeric(12, 3) not null,          -- pillanatkép az indításkor (alapegységben)
  szamolt       numeric(12, 3) check (szamolt >= 0),  -- amit ténylegesen megszámoltak
  unique nulls not distinct (leltar_id, product_id, lot, lejarat)
);

-- RLS rögtön a táblák után (lásd schema.sql: a Studio RLS-asszisztense miatt)
alter table public.leltarak       enable row level security;
alter table public.leltar_tetelek enable row level security;

create index on public.leltarak (location_id);

-- Olvasni az láthatja, aki a lerakathoz hozzáfér. Írni csak a számolt mennyiséget lehet,
-- és csak amíg a leltár folyamatban van; minden mást a lenti függvények végeznek.
create policy leltarak_read on public.leltarak for select to authenticated using (public.has_location(location_id));
create policy leltar_tetelek_read on public.leltar_tetelek for select to authenticated
  using (exists (select 1 from public.leltarak l where l.id = leltar_id and public.has_location(l.location_id)));
create policy leltar_tetelek_count on public.leltar_tetelek for update to authenticated
  using (exists (select 1 from public.leltarak l where l.id = leltar_id and l.allapot = 'FOLYAMATBAN' and public.has_location(l.location_id)))
  with check (exists (select 1 from public.leltarak l where l.id = leltar_id and l.allapot = 'FOLYAMATBAN' and public.has_location(l.location_id)));

revoke all on public.leltarak, public.leltar_tetelek from anon, authenticated;
grant select on public.leltarak, public.leltar_tetelek to authenticated;
grant update (szamolt) on public.leltar_tetelek to authenticated;

-- Új mozgástípus: leltár-korrekció
alter table public.stock_movements drop constraint stock_movements_tipus_check;
alter table public.stock_movements add constraint stock_movements_tipus_check
  check (tipus in ('BEVET', 'KIVET', 'JAVITAS', 'SELEJT', 'LELTAR'));

-- Mozgás-ellenőrzés: LELTAR mozgást csak a leltár jóváhagyása hozhat létre. A többi változatlan.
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
  if new.tipus = 'LELTAR' and current_setting('app.leltar_jovahagyas', true) is distinct from 'on' then
    raise exception 'Leltár-korrekció csak a leltár jóváhagyásával jöhet létre';
  end if;
  if new.rendeles_tetel_id is not null then
    if new.tipus not in ('BEVET', 'JAVITAS') then
      raise exception 'Rendeléshez csak bevételezés (vagy annak javítása) kapcsolható';
    end if;
    if not exists (
      select 1 from public.rendeles_tetelek t join public.rendelesek r on r.id = t.rendeles_id
      where t.id = new.rendeles_tetel_id and t.product_id = new.product_id and r.location_id = new.location_id
    ) then
      raise exception 'A bevételezés nem egyezik a rendelés tételével (termék vagy lerakat)';
    end if;
    if new.tipus = 'BEVET' and exists (
      select 1 from public.rendeles_tetelek t join public.rendelesek r on r.id = t.rendeles_id
      where t.id = new.rendeles_tetel_id and r.lezarva is not null
    ) then
      raise exception 'Lezárt rendelésre nem lehet bevételezni — előbb nyisd újra';
    end if;
  end if;
  return new;
end $$;

-- Leltár indítása: pillanatkép a lerakat aktuális (pozitív) készletéről. Lerakatonként egyszerre
-- csak egy nyitott (folyamatban lévő vagy jóváhagyásra váró) leltár lehet.
create function public.leltar_inditas(loc bigint, megj text default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare lid bigint;
begin
  if not public.has_location(loc) then
    raise exception 'Ehhez a lerakathoz nincs hozzáférésed';
  end if;
  if exists (select 1 from public.leltarak where location_id = loc and allapot in ('FOLYAMATBAN', 'BEKULDVE')) then
    raise exception 'Ezen a lerakaton már van egy nyitott leltár — előbb azt kell befejezni';
  end if;
  insert into public.leltarak (location_id, megjegyzes, letrehozta)
  values (loc, nullif(btrim(megj), ''), auth.uid())
  returning id into lid;
  insert into public.leltar_tetelek (leltar_id, product_id, lot, lejarat, konyv_szerint)
  select lid, s.product_id, s.lot, s.lejarat, s.mennyiseg
  from public.stock s
  where s.location_id = loc and s.mennyiseg > 0;
  return lid;
end $$;

-- Beküldés jóváhagyásra: csak ha minden tétel meg van számolva
create function public.leltar_bekuldes(lid bigint) returns void
language plpgsql security definer set search_path = public as $$
declare l public.leltarak; hianyzik integer;
begin
  select * into l from public.leltarak where id = lid for update;
  if l.id is null or not public.has_location(l.location_id) then
    raise exception 'A leltár nem található';
  end if;
  if l.allapot <> 'FOLYAMATBAN' then
    raise exception 'Csak folyamatban lévő leltár küldhető be';
  end if;
  select count(*) into hianyzik from public.leltar_tetelek where leltar_id = lid and szamolt is null;
  if hianyzik > 0 then
    raise exception 'Még % tétel nincs megszámolva', hianyzik;
  end if;
  update public.leltarak set allapot = 'BEKULDVE', bekuldte = auth.uid(), bekuldve = now() where id = lid;
end $$;

-- Jóváhagyás (Admin): minden eltérésre LELTAR korrekció, a készlet a számolt értékre áll
create function public.leltar_jovahagyas(lid bigint) returns integer
language plpgsql security definer set search_path = public as $$
declare l public.leltarak; db integer;
begin
  if not public.is_admin() then
    raise exception 'Leltárt csak Admin hagyhat jóvá';
  end if;
  select * into l from public.leltarak where id = lid for update;
  if l.id is null then
    raise exception 'A leltár nem található';
  end if;
  if l.allapot <> 'BEKULDVE' then
    raise exception 'Csak beküldött leltár hagyható jóvá';
  end if;

  perform set_config('app.leltar_jovahagyas', 'on', true);
  insert into public.stock_movements (tipus, product_id, location_id, lot, lejarat, mennyiseg, felhasznalo_id, megjegyzes)
  select 'LELTAR', t.product_id, l.location_id, t.lot, t.lejarat, t.szamolt - t.konyv_szerint, auth.uid(),
         format('Leltár #%s eltérés (könyv: %s, számolt: %s)', lid, trim_scale(t.konyv_szerint), trim_scale(t.szamolt))
  from public.leltar_tetelek t
  where t.leltar_id = lid and t.szamolt <> t.konyv_szerint;
  get diagnostics db = row_count;
  perform set_config('app.leltar_jovahagyas', 'off', true);

  update public.leltarak set allapot = 'JOVAHAGYVA', jovahagyta = auth.uid(), jovahagyva = now() where id = lid;
  return db;  -- ennyi korrekciós mozgás jött létre
end $$;

-- Visszaküldés javításra (Admin): beküldött → folyamatban
create function public.leltar_visszakuldes(lid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Leltárt csak Admin küldhet vissza';
  end if;
  update public.leltarak set allapot = 'FOLYAMATBAN', bekuldte = null, bekuldve = null
  where id = lid and allapot = 'BEKULDVE';
  if not found then
    raise exception 'Csak beküldött leltár küldhető vissza';
  end if;
end $$;

-- Folyamatban lévő leltár törlése (az indítója vagy Admin)
create function public.leltar_torles(lid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.leltarak
  where id = lid and allapot = 'FOLYAMATBAN' and (public.is_admin() or letrehozta = auth.uid());
  if not found then
    raise exception 'Csak a saját, még folyamatban lévő leltár törölhető';
  end if;
end $$;

revoke execute on function public.leltar_inditas(bigint, text), public.leltar_bekuldes(bigint),
  public.leltar_jovahagyas(bigint), public.leltar_visszakuldes(bigint), public.leltar_torles(bigint) from public, anon;
grant execute on function public.leltar_inditas(bigint, text), public.leltar_bekuldes(bigint),
  public.leltar_jovahagyas(bigint), public.leltar_visszakuldes(bigint), public.leltar_torles(bigint) to authenticated;
