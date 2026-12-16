-- Rendelések: mit rendeltünk (azonosítóval), és mi érkezett meg belőle.
-- Egyszer futtatandó egy már élő projekten: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.)
--
-- A beérkeztetés egy szokásos bevételezés (BEVET mozgás), ami a rendelés tételére hivatkozik.
-- A "beérkezett" mennyiséget egy trigger tartja karban a mozgásokból (egy javítás le is vonja),
-- így a "hiányzik" és a rendelés állapota mindig a naplóból következik.
-- Rendelést az Admin vesz fel / zár le; beérkeztetni bárki tud, aki a lerakathoz hozzáfér.

create table public.rendelesek (
  id          bigint generated always as identity primary key,
  azonosito   text not null unique,                        -- rendelésszám
  location_id bigint not null references public.locations (id),  -- ide érkezik
  rendelve    date not null default current_date,
  megjegyzes  text,
  letrehozta  uuid default auth.uid() references public.users (id) on delete set null,
  letrehozva  timestamptz not null default now(),
  lezarva     timestamptz                                  -- lezárva: a hiányzó rész már nem érkezik
);

create table public.rendeles_tetelek (
  id                  bigint generated always as identity primary key,
  rendeles_id         bigint not null references public.rendelesek (id) on delete cascade,
  product_id          bigint not null references public.products (id) on delete cascade,
  mennyiseg           numeric(12, 3) not null check (mennyiseg > 0),  -- alapegységben (db)
  -- miben rendeltük ("2 raklap") — pillanatkép, mint a mozgásoknál
  csomagolas_nev      text,
  csomagolas_db       numeric(12, 3),
  csomagolas_tartalom numeric(12, 3),
  beerkezett          numeric(12, 3) not null default 0,   -- a trigger tartja karban
  unique (rendeles_id, product_id)
);

-- RLS rögtön a táblák után (lásd schema.sql: a Studio RLS-asszisztense miatt)
alter table public.rendelesek       enable row level security;
alter table public.rendeles_tetelek enable row level security;

create index on public.rendelesek (location_id);
create index on public.rendeles_tetelek (product_id);

-- Olvasni az láthatja, aki a lerakathoz hozzáfér; módosítani csak Admin
create policy rendelesek_read  on public.rendelesek for select to authenticated using (public.has_location(location_id));
create policy rendelesek_admin on public.rendelesek for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy rendeles_tetelek_read on public.rendeles_tetelek for select to authenticated
  using (exists (select 1 from public.rendelesek r where r.id = rendeles_id and public.has_location(r.location_id)));
create policy rendeles_tetelek_admin on public.rendeles_tetelek for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.rendelesek, public.rendeles_tetelek from anon;
grant select, insert, update, delete on public.rendelesek, public.rendeles_tetelek to authenticated;

-- A bevételezés hivatkozhat a rendelés tételére
alter table public.stock_movements
  add column rendeles_tetel_id bigint references public.rendeles_tetelek (id);
create index on public.stock_movements (rendeles_tetel_id);

-- Mozgás-ellenőrzés: a rendeléshez kötött bevételezés terméke és lerakata egyezzen a rendelésével,
-- és lezárt rendelésre ne lehessen bevételezni. A függvény többi része változatlan.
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

-- A "beérkezett" mennyiség karbantartása (a felhasználók a tételt nem írhatják, ezért security definer)
create function public.apply_movement_to_order() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rendeles_tetel_id is not null then
    update public.rendeles_tetelek set beerkezett = beerkezett + new.mennyiseg where id = new.rendeles_tetel_id;
  end if;
  return new;
end $$;

create trigger movement_updates_order after insert on public.stock_movements
  for each row execute function public.apply_movement_to_order();
