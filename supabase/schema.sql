-- Raktárkezelő v0.7 — teljes séma (7 tábla + trigger + RLS)
-- Futtatás: Supabase Dashboard → SQL Editor → New query → beillesztés → Run.
-- Egyszer kell lefuttatni egy üres projekten (Postgres 15+ szükséges, a Supabase alapból ilyen).
--
-- Ha a Run mégis "unterminated dollar-quoted string" hibát ad: a Studio SQL Editor
-- RLS-asszisztense told bele sorokat a szkriptbe, és ez töri el. Ilyenkor a legbiztosabb
-- megoldás a Supabase CLI-vel futtatni, ami nem nyúl a szöveghez:
--   supabase db execute -f supabase/schema.sql --linked
-- vagy psql-lel a Dashboard → Project Settings → Database → Connection string alapján:
--   psql "<connection string>" -f supabase/schema.sql

-- ============================================================
-- 1. Táblák
-- ============================================================

-- Profil-tábla a Supabase beépített auth.users-éhez kapcsolva
create table public.users (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  nev        text not null,
  szerepkor  text not null default 'FELHASZNALO' check (szerepkor in ('ADMIN', 'FELHASZNALO')),
  aktiv      boolean not null default true
);

create table public.locations (
  id    bigint generated always as identity primary key,
  nev   text not null,
  aktiv boolean not null default true
);

create table public.user_locations (
  user_id     uuid   not null references public.users (id) on delete cascade,
  location_id bigint not null references public.locations (id) on delete cascade,
  primary key (user_id, location_id)
);

create table public.kategoriak (
  id               bigint generated always as identity primary key,
  nev              text not null unique,
  lot_kotelezo     boolean not null default false,
  lejarat_kotelezo boolean not null default false,
  -- ennyi nappal a lejárat előtt jön "Hamarosan lejár" értesítés (check_expiry)
  lejarat_figyelmeztetes_nap integer not null default 30 check (lejarat_figyelmeztetes_nap >= 0),
  aktiv            boolean not null default true
);

-- Felhasználási helyek: ahol a kivett anyagot ténylegesen felhasználják (pl. CT, MR, átvilágító)
create table public.felhasznalasi_helyek (
  id    bigint generated always as identity primary key,
  nev   text not null unique,
  aktiv boolean not null default true
);

-- Rendelési helyek: honnan rendeltük (beszállító, webshop, központi raktár …)
create table public.rendelesi_helyek (
  id    bigint generated always as identity primary key,
  nev   text not null unique,
  aktiv boolean not null default true
);

create table public.products (
  id            bigint generated always as identity primary key,
  nev           text not null,
  cikkszam      text,                       -- EOS azonosító, csak szabad szöveg
  mertekegyseg  text not null,              -- pl. db, ml
  kategoria_id  bigint not null references public.kategoriak (id),
  min_mennyiseg numeric(12, 3),
  aktiv         boolean not null default true
);

-- Csomagolási szintek (karton, raklap …): a "mennyiseg" mindig a termék alapegységében értendő
-- (raklap = 4 800 db). A készlet alapegységben számol, a csomagolás csak átváltás.
create table public.termek_csomagolasok (
  id              bigint generated always as identity primary key,
  product_id      bigint not null references public.products (id) on delete cascade,
  nev             text not null,
  mennyiseg       numeric(12, 3) not null check (mennyiseg > 0),
  alapertelmezett boolean not null default false,   -- "szokásos beérkezés" (a Bevételezés ezt ajánlja)
  unique (product_id, nev)
);

-- Termékenként legfeljebb egy alapértelmezett csomagolás
create unique index termek_csomagolasok_egy_alapertelmezett
  on public.termek_csomagolasok (product_id) where alapertelmezett;

-- Rendelések: mit rendeltünk, és mi érkezett meg belőle (a beérkeztetés rendeléshez kötött BEVET).
create table public.rendelesek (
  id          bigint generated always as identity primary key,
  azonosito   text not null unique,                        -- rendelésszám
  location_id bigint not null references public.locations (id),  -- ide érkezik
  rendelesi_hely_id bigint references public.rendelesi_helyek (id), -- honnan rendeltük (opcionális)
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

create table public.stock (
  id          bigint generated always as identity primary key,
  product_id  bigint not null references public.products (id),
  location_id bigint not null references public.locations (id),
  lot         text,
  lejarat     date,
  mennyiseg   numeric(12, 3) not null default 0,
  -- egy termék+lerakat+LOT+lejárat kombináció csak egyszer; a NULL-ok is egyenlőnek számítanak
  unique nulls not distinct (product_id, location_id, lot, lejarat)
);

create table public.stock_movements (
  id                 bigint generated always as identity primary key,
  tipus              text not null check (tipus in ('BEVET', 'KIVET', 'JAVITAS', 'SELEJT', 'LELTAR')),
  product_id         bigint not null references public.products (id),
  location_id        bigint not null references public.locations (id),
  lot                text,
  lejarat            date,
  mennyiseg          numeric(12, 3) not null,     -- előjeles: bevét +, kivét −
  felhasznalo_id     uuid not null references public.users (id),
  idopont            timestamptz not null default now(),
  egysegar           numeric(12, 2),
  megjegyzes         text,
  javitott_mozgas_id bigint references public.stock_movements (id),
  felhasznalasi_hely_id bigint references public.felhasznalasi_helyek (id),  -- KIVET-nél: hová ment
  -- Miben rögzítették ("2 raklap") és az akkori átváltás — szöveges pillanatkép, hogy a csomagolás
  -- későbbi módosítása a naplót ne írja át. Alapegységben rögzített mozgásnál mindhárom üres.
  csomagolas_nev      text,
  csomagolas_db       numeric(12, 3),
  csomagolas_tartalom numeric(12, 3),
  constraint stock_movements_csomagolas_check check (
    (csomagolas_nev is null and csomagolas_db is null and csomagolas_tartalom is null)
    or (csomagolas_nev is not null and csomagolas_db > 0 and csomagolas_tartalom > 0
        and abs(mennyiseg) = round(csomagolas_db * csomagolas_tartalom, 3))
  ),
  rendeles_tetel_id   bigint references public.rendeles_tetelek (id)   -- rendelésből beérkeztetett BEVET
);

create index on public.stock_movements (product_id);
create index on public.stock_movements (location_id);
create index on public.stock_movements (idopont desc);
create index on public.stock (location_id);
create index on public.stock_movements (felhasznalasi_hely_id);
create index on public.stock_movements (rendeles_tetel_id);
create index on public.rendelesek (location_id);
create index on public.rendelesek (rendelesi_hely_id);
create index on public.rendeles_tetelek (product_id);

-- RLS-t rögtön a táblák után kapcsoljuk be (mielőtt bármilyen $$-idézéses függvény jönne) —
-- a Studio SQL Editor a Run gombnál automatikusan RLS-bekapcsoló sorokat told a szkript
-- végére, ha RLS nélküli táblát lát, és ezt egy dollár-idézésre nem tekintő, naiv
-- szövegkereséssel teszi, ami PL/pgSQL függvénytörzsek közepébe tudja szúrni a beillesztést
-- és eltöri a $$ párosítást. Így elkerüljük, hogy egyáltalán beavatkozzon.
alter table public.users           enable row level security;
alter table public.locations       enable row level security;
alter table public.user_locations  enable row level security;
alter table public.kategoriak      enable row level security;
alter table public.felhasznalasi_helyek enable row level security;
alter table public.rendelesi_helyek enable row level security;
alter table public.products        enable row level security;
alter table public.termek_csomagolasok enable row level security;
alter table public.stock           enable row level security;
alter table public.stock_movements enable row level security;
alter table public.rendelesek       enable row level security;
alter table public.rendeles_tetelek enable row level security;

-- ============================================================
-- 1b. Auth-szinkron trigger
-- ============================================================

-- A Dashboard → Authentication → Add user csak az auth.users táblába tesz sort —
-- a mi profil-táblánkba (public.users) semmi nem szinkronizálja automatikusan.
-- Enélkül egy újonnan felvett bejelentkezés sosem jelenne meg a Felhasználók fülön.
create function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, email, nev, szerepkor, aktiv)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    'FELHASZNALO',
    false   -- biztonság: új fiók csak akkor fér hozzá bármihez, ha egy Admin aktiválja
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ============================================================
-- 2. Trigger: mozgás beszúrásakor frissül a stock
-- ============================================================

-- BEVET esetén a kategória szerint kötelező a LOT / lejárat (spec 4.1), KIVET-nél a
-- felhasználási hely, SELEJT-nél az indok — DB-szinten is. 0 mennyiségű mozgás nem lehet,
-- a bevét csak növelhet, a kivét csak csökkenthet, és lejárt tételből nem lehet kivenni.
create function public.check_movement_requirements() returns trigger
language plpgsql set search_path = public as $$
declare k public.kategoriak; o public.stock_movements;
begin
  -- az időpontot mindig a szerver adja (a böngészőből küldött érték nem számít: nincs visszadátumozás)
  new.idopont := now();
  -- javítás csak egy létező, még nem javított mozgás pontos ellentéte lehet
  if new.tipus = 'JAVITAS' then
    if new.javitott_mozgas_id is null then
      raise exception 'Javításnál meg kell adni, melyik mozgást javítod';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(format('javitas:%s', new.javitott_mozgas_id), 0));
    select * into o from public.stock_movements where id = new.javitott_mozgas_id;
    if o.id is null or o.tipus = 'JAVITAS' then
      raise exception 'A javított mozgás nem található, vagy maga is javítás';
    end if;
    if o.product_id <> new.product_id or o.location_id <> new.location_id
       or o.lot is distinct from new.lot or o.lejarat is distinct from new.lejarat
       or new.mennyiseg <> -o.mennyiseg
       or new.felhasznalasi_hely_id is distinct from o.felhasznalasi_hely_id
       or new.rendeles_tetel_id is distinct from o.rendeles_tetel_id then
      raise exception 'A javítás csak az eredeti mozgás pontos ellentéte lehet';
    end if;
    if exists (select 1 from public.stock_movements where javitott_mozgas_id = o.id) then
      raise exception 'Ez a mozgás már javítva van';
    end if;
  elsif new.javitott_mozgas_id is not null then
    raise exception 'Javított mozgásra csak javítás hivatkozhat';
  end if;
  if new.mennyiseg = 0 then
    raise exception 'A mennyiség nem lehet 0';
  end if;
  if new.tipus = 'BEVET' and new.mennyiseg < 0 then
    raise exception 'Bevételezés csak növelheti a készletet';
  end if;
  if new.tipus = 'KIVET' then
    if new.mennyiseg > 0 then
      raise exception 'Kivét csak csökkentheti a készletet';
    end if;
    -- a lejárat napján még kiadható, utána már csak selejtezhető (magyar idő szerint)
    if new.lejarat is not null and new.lejarat < (now() at time zone 'Europe/Budapest')::date then
      raise exception 'Lejárt tételt (lejárat: %) nem lehet kivenni — selejtezni kell', new.lejarat;
    end if;
  end if;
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

create trigger movement_requirements before insert on public.stock_movements
  for each row execute function public.check_movement_requirements();

-- SECURITY DEFINER: a felhasználók nem írhatnak közvetlenül a stock táblába, csak ez a trigger.
-- Negatív készlet nem megengedett: a csökkentő mozgást (kivét, javítás) elutasítja, ha utána
-- a tétel készlete negatív lenne. Egy (régi) negatív tétel feltöltése továbbra is lehetséges.
create function public.apply_movement_to_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  uj      numeric;
  termek  text;
  egyseg  text;
begin
  insert into public.stock (product_id, location_id, lot, lejarat, mennyiseg)
  values (new.product_id, new.location_id, new.lot, new.lejarat, new.mennyiseg)
  on conflict (product_id, location_id, lot, lejarat)
  do update set mennyiseg = public.stock.mennyiseg + excluded.mennyiseg
  returning mennyiseg into uj;

  if new.mennyiseg < 0 and uj < 0 then
    select nev, mertekegyseg into termek, egyseg from public.products where id = new.product_id;
    -- a kivétel az egész beszúrást visszavonja (a stock módosítását is)
    raise exception 'Nincs elég készlet: %, ebből a tételből csak % % van (LOT: %, lejárat: %).',
      termek, trim_scale(greatest(uj - new.mennyiseg, 0)), egyseg,
      coalesce(new.lot, '—'), coalesce(to_char(new.lejarat, 'YYYY-MM-DD'), '—');
  end if;
  return new;
end $$;

create trigger movement_updates_stock after insert on public.stock_movements
  for each row execute function public.apply_movement_to_stock();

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

-- A napló csak bővíthető: update/delete senkinek (a service role-nak sem) — csak új, javító sor
-- Kivétel: az admin_delete_product függvény a saját tranzakciójában engedélyezi a törlést
create function public.block_movement_changes() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('app.termek_torles', true) = 'on' then
    return old;
  end if;
  raise exception 'A stock_movements tábla sorai nem módosíthatók — használd a Javítás mozgást';
end $$;

create trigger movement_immutable before update or delete on public.stock_movements
  for each row execute function public.block_movement_changes();

-- ============================================================
-- 3. RLS policy-k (a bekapcsolás már az 1. szakasz végén megtörtént)
-- ============================================================

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and szerepkor = 'ADMIN' and aktiv);
$$;

-- Admin mindenhez fér, a Felhasználó csak a hozzárendelt lerakataihoz
create function public.has_location(loc bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (
        select 1 from public.user_locations ul
        join public.users u on u.id = ul.user_id
        where ul.user_id = auth.uid() and ul.location_id = loc and u.aktiv
      );
$$;

-- Aktív felhasználó (inaktív vagy még nem aktivált fiók semmihez nem fér hozzá)
create function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and aktiv);
$$;

-- Nevek a naplóhoz / leltárhoz: csak azonosító és név (az e-mail-címek nem látszanak)
create function public.user_names() returns table (id uuid, nev text)
language sql stable security definer set search_path = public as $$
  select u.id, u.nev from public.users u where public.is_active();
$$;

-- users: mindenki csak a saját profilját látja (az Admin mindet); a neveket a user_names() adja
create policy users_read  on public.users for select to authenticated using (id = auth.uid() or public.is_admin());
create policy users_admin on public.users for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy locations_read  on public.locations for select to authenticated using (public.has_location(id));
create policy locations_admin on public.locations for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy user_locations_read  on public.user_locations for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy user_locations_admin on public.user_locations for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy kategoriak_read  on public.kategoriak for select to authenticated using (public.is_active());
create policy kategoriak_admin on public.kategoriak for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy felhasznalasi_helyek_read  on public.felhasznalasi_helyek for select to authenticated using (public.is_active());
create policy felhasznalasi_helyek_admin on public.felhasznalasi_helyek for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy rendelesi_helyek_read  on public.rendelesi_helyek for select to authenticated using (public.is_active());
create policy rendelesi_helyek_admin on public.rendelesi_helyek for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy products_read  on public.products for select to authenticated using (public.is_active());
create policy products_admin on public.products for all    to authenticated using (public.is_admin()) with check (public.is_admin());

create policy termek_csomagolasok_read  on public.termek_csomagolasok for select to authenticated using (public.is_active());
create policy termek_csomagolasok_admin on public.termek_csomagolasok for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- Rendelések: olvasni az láthatja, aki a lerakathoz hozzáfér; módosítani csak Admin
create policy rendelesek_read  on public.rendelesek for select to authenticated using (public.has_location(location_id));
create policy rendelesek_admin on public.rendelesek for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy rendeles_tetelek_read on public.rendeles_tetelek for select to authenticated
  using (exists (select 1 from public.rendelesek r where r.id = rendeles_id and public.has_location(r.location_id)));
create policy rendeles_tetelek_admin on public.rendeles_tetelek for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- stock: csak olvasható (a triggerek írják)
create policy stock_read on public.stock for select to authenticated using (public.has_location(location_id));

-- stock_movements: olvasás + beszúrás a saját lerakatra, saját névre; update/delete policy nincs
create policy movements_read on public.stock_movements for select to authenticated
  using (public.has_location(location_id));
create policy movements_insert on public.stock_movements for insert to authenticated
  with check (
    public.has_location(location_id)
    and felhasznalo_id = auth.uid()
    and exists (select 1 from public.users where id = auth.uid() and aktiv)
  );

-- Felhasználó törlése (Törzsadatok → Felhasználók): az auth.users-hez a böngésző nem fér
-- hozzá, ezért ez a függvény végzi, Admin-ellenőrzéssel. Kaszkádolva viszi a profilt és a
-- lerakat-hozzárendelést; mozgással rendelkező felhasználónál az FK megakadályozza (23503).
create function public.admin_delete_user(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Felhasználót csak Admin törölhet';
  end if;
  if uid = auth.uid() then
    raise exception 'Saját magadat nem törölheted';
  end if;
  delete from auth.users where id = uid;
end $$;

revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- Termék végleges törlése (Törzsadatok → Termékek): készletsorokkal és napló-mozgásokkal együtt
create function public.admin_delete_product(pid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Terméket csak Admin törölhet';
  end if;
  if not exists (select 1 from public.products where id = pid) then
    raise exception 'A termék nem létezik (talán már törölték)';
  end if;

  -- csak erre a tranzakcióra engedi a napló-sorok törlését
  perform set_config('app.termek_torles', 'on', true);

  delete from public.stock_movements where product_id = pid;
  delete from public.stock where product_id = pid;
  delete from public.products where id = pid;  -- az értesítések kaszkádolva törlődnek

  perform set_config('app.termek_torles', 'off', true);
end $$;

revoke execute on function public.admin_delete_product(bigint) from public, anon;
grant execute on function public.admin_delete_product(bigint) to authenticated;

-- Jogosultságok (bejelentkezés nélkül semmi; a többit az RLS szűri)
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.stock from authenticated;
revoke update, delete on public.stock_movements from authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ============================================================
-- 3b. Értesítések (alacsony / elfogyott / negatív készlet) — csengő + e-mail
-- ============================================================

create table public.ertesitesek (
  id            bigint generated always as identity primary key,
  user_id       uuid   not null references public.users (id) on delete cascade,
  tipus         text   not null check (tipus in ('ALACSONY', 'ELFOGYOTT', 'NEGATIV', 'LEJAR', 'LEJART')),
  product_id    bigint not null references public.products (id) on delete cascade,
  location_id   bigint not null references public.locations (id) on delete cascade,
  mennyiseg     numeric(12, 3) not null,   -- termék+lerakat összkészlete az esemény után
  min_mennyiseg numeric(12, 3),
  uzenet        text   not null,
  letrehozva    timestamptz not null default now(),
  olvasva       timestamptz,
  lot           text,                      -- lejárat-értesítésnél: melyik tétel
  lejarat       date
);

-- RLS rögtön a tábla után (lásd schema.sql: a Studio RLS-asszisztense miatt)
alter table public.ertesitesek enable row level security;

create index on public.ertesitesek (user_id, letrehozva desc);

-- Mindenki csak a saját értesítéseit látja, és csak az "olvasva" mezőt állíthatja.
-- Beszúrni csak a lenti trigger tud (security definer).
create policy ertesitesek_read   on public.ertesitesek for select to authenticated using (user_id = auth.uid());
create policy ertesitesek_update on public.ertesitesek for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.ertesitesek from anon, authenticated;
grant select on public.ertesitesek to authenticated;
grant update (olvasva) on public.ertesitesek to authenticated;

-- Mozgás után megnézzük a termék összkészletét az adott lerakaton. A minimum elérésénél és
-- az elfogyásnál csak a határ ÁTLÉPÉSEKOR szólunk (egy már alacsony készletnél nem jön minden
-- további kivétnél újabb értesítés). A negatív készlet viszont hiba a nyilvántartásban, ezért
-- ott minden olyan mozgásnál szólunk, ami után a készlet negatív, és ami csökkentette.
-- Bevételezés után is szólunk, ha a készlet még mindig a minimum alatt van (kevés volt a rendelés).
-- Címzettek: az aktív Adminok és a lerakathoz rendelt aktív Felhasználók.
create function public.notify_low_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p          public.products;
  hely       text;
  utana      numeric;
  elotte     numeric;
  v_tipus    text;
  v_uzenet   text;
begin
  select * into p from public.products where id = new.product_id;
  select nev into hely from public.locations where id = new.location_id;
  select coalesce(sum(mennyiseg), 0) into utana from public.stock
    where product_id = new.product_id and location_id = new.location_id;
  elotte := utana - new.mennyiseg;

  if utana < 0 and new.mennyiseg < 0 then
    v_tipus := 'NEGATIV';
    v_uzenet := format(
      case when elotte < 0 then '%s (%s): tovább csökkent a negatív készlet, jelenleg %s %s.'
           else '%s (%s): a készlet negatívba ment, jelenleg %s %s.' end,
      p.nev, hely, trim_scale(utana), p.mertekegyseg);
  elsif new.tipus = 'BEVET' and p.min_mennyiseg is not null and utana <= p.min_mennyiseg then
    -- a beérkezett rendelés sem volt elég: a készlet bevételezés után is legfeljebb a minimumon van
    v_tipus := 'ALACSONY';
    v_uzenet := case when utana < p.min_mennyiseg
      then format('%s (%s): bevételezés után is a minimum alatt van, %s %s (minimum: %s, hiányzik: %s).',
        p.nev, hely, trim_scale(utana), p.mertekegyseg, trim_scale(p.min_mennyiseg), trim_scale(p.min_mennyiseg - utana))
      else format('%s (%s): bevételezés után is csak a minimumon áll, %s %s.',
        p.nev, hely, trim_scale(utana), p.mertekegyseg)
    end;
  elsif utana = 0 and elotte > 0 then
    v_tipus := 'ELFOGYOTT';
    v_uzenet := format('%s (%s): elfogyott a készlet.', p.nev, hely);
  elsif p.min_mennyiseg is not null and utana > 0 and utana <= p.min_mennyiseg and elotte > p.min_mennyiseg then
    -- a minimum ELÉRÉSEKOR szólunk (ugyanaz a határ, mint a Készlet képernyő piros jelölése)
    v_tipus := 'ALACSONY';
    v_uzenet := format('%s (%s): majdnem kifogyott, %s %s maradt (minimum: %s).',
      p.nev, hely, trim_scale(utana), p.mertekegyseg, trim_scale(p.min_mennyiseg));
  else
    return new;
  end if;

  insert into public.ertesitesek (user_id, tipus, product_id, location_id, mennyiseg, min_mennyiseg, uzenet)
  select u.id, v_tipus, new.product_id, new.location_id, utana, p.min_mennyiseg, v_uzenet
  from public.users u
  where u.aktiv
    and (u.szerepkor = 'ADMIN'
         or exists (select 1 from public.user_locations ul where ul.user_id = u.id and ul.location_id = new.location_id));
  return new;
end $$;

-- A triggerek névsorrendben futnak: a név szándékosan a "movement_updates_stock" UTÁN
-- következik, hogy a stock tábla már a frissített mennyiséget mutassa.
create trigger movement_updates_stock_notify after insert on public.stock_movements
  for each row execute function public.notify_low_stock();

-- Élő frissítés a csengőhöz (Supabase Realtime; az RLS itt is érvényes)
alter publication supabase_realtime add table public.ertesitesek;

-- Napi lejárat-ellenőrzés (lejárat-riasztás). Visszaadja, hány értesítés jött létre.
--    Címzettek: az aktív Adminok és a lerakathoz rendelt aktív Felhasználók (mint a többi értesítésnél).
create function public.check_expiry() returns integer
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

-- ============================================================
-- 3c. Leltár / audit: FOLYAMATBAN → BEKULDVE → JOVAHAGYVA (jóváhagyáskor LELTAR korrekciók)
-- ============================================================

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
  where id = lid and allapot = 'FOLYAMATBAN' and (public.is_admin() or (letrehozta = auth.uid() and public.is_active()));
  if not found then
    raise exception 'Csak a saját, még folyamatban lévő leltár törölhető';
  end if;
end $$;

revoke execute on function public.leltar_inditas(bigint, text), public.leltar_bekuldes(bigint),
  public.leltar_jovahagyas(bigint), public.leltar_visszakuldes(bigint), public.leltar_torles(bigint) from public, anon;
grant execute on function public.leltar_inditas(bigint, text), public.leltar_bekuldes(bigint),
  public.leltar_jovahagyas(bigint), public.leltar_visszakuldes(bigint), public.leltar_torles(bigint) to authenticated;

-- ============================================================
-- 3d. Átruházás felhasználási helyek között (pl. Elektív CT → Titkárság)
--   Egy hely egyenlege tételenként: raktárból kapott (KIVET + javításai) + átvett − átadott.
--   A raktár készletét nem érinti; a sorok nem módosíthatók, csak az atruhazas() függvény írhat.
-- ============================================================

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
create policy atruhazasok_read on public.atruhazasok for select to authenticated using (public.is_active());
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
  where public.is_active()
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
  if not public.is_active() then
    raise exception 'Nincs jogosultságod (a fiók nem aktív)';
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

-- ============================================================
-- 3e. Biztonsági alapbeállítások: bejelentkezés nélkül (anon) semmi nem hívható / olvasható,
--     a később létrehozott táblákra és függvényekre sem.
-- ============================================================

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.check_expiry() from authenticated;  -- csak a napi pg_cron futtatja
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ============================================================
-- 4. Induló adatok
-- ============================================================

insert into public.kategoriak (nev, lot_kotelezo, lejarat_kotelezo) values
  ('Fogyóeszköz', false, false),
  ('Gyógyszer',   true,  true);

insert into public.locations (nev) values ('Központi Raktár');

-- ============================================================
-- 5. Első Admin — LÉPÉSEK:
--   a) Dashboard → Authentication → Users → Add user (e-mail + jelszó, "Auto Confirm User" bejelölve)
--   b) Írd át lent az e-mailt és a nevet, vedd ki a kommentet, és futtasd külön:
-- ============================================================

-- (a trigger már létrehozta a profilt Felhasználóként — ezt állítjuk Adminná)
-- update public.users set nev = 'Teljes Név', szerepkor = 'ADMIN', aktiv = true
-- where email = 'te@example.com';

-- ============================================================
-- 6. Lejárat-ellenőrzés ütemezése (pg_cron) — minden nap 05:00 UTC (magyar idő szerint 6–7 óra).
--    Ha hibát ad: Dashboard → Database → Extensions → pg_cron bekapcsolása, majd újra.
-- ============================================================

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('lejarat-ellenorzes', '0 5 * * *', 'select public.check_expiry()');
