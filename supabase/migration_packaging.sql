-- Csomagolás-kezelés (darab / karton / raklap …), több szinttel.
-- Egyszer futtatandó egy már élő projekten: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.)
--
-- A készlet továbbra is a termék alapegységében (products.mertekegyseg, pl. db) számol —
-- a csomagolás csak átváltás: "1 raklap = 4 800 db". Így a készlet-trigger, az értesítések és
-- a FIFO változatlanul működnek, és raklapos bevételezés után is lehet darabra kivenni.

-- 1) Termékenkénti csomagolási szintek. A "mennyiseg" mindig alapegységben értendő
--    (raklap = 4 800, nem "48 karton"), így a szintek egymástól függetlenül is helyesek.
create table public.termek_csomagolasok (
  id              bigint generated always as identity primary key,
  product_id      bigint not null references public.products (id) on delete cascade,
  nev             text not null,
  mennyiseg       numeric(12, 3) not null check (mennyiseg > 0),
  alapertelmezett boolean not null default false,   -- "szokásos beérkezés" (a Bevételezés ezt ajánlja)
  unique (product_id, nev)
);

-- RLS rögtön a tábla után (lásd schema.sql: a Studio RLS-asszisztense miatt)
alter table public.termek_csomagolasok enable row level security;

-- Termékenként legfeljebb egy alapértelmezett csomagolás
create unique index termek_csomagolasok_egy_alapertelmezett
  on public.termek_csomagolasok (product_id) where alapertelmezett;

create policy termek_csomagolasok_read  on public.termek_csomagolasok for select to authenticated using (true);
create policy termek_csomagolasok_admin on public.termek_csomagolasok for all    to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.termek_csomagolasok from anon;
grant select, insert, update, delete on public.termek_csomagolasok to authenticated;

-- 2) A mozgás megőrzi, miben rögzítették ("2 raklap") és az akkori átváltást. Szöveges
--    pillanatkép, nem hivatkozás: ha a csomagolást később átírják vagy törlik, a napló nem változik.
--    A régi soroknál mindhárom üres. Az ellenőrzés biztosítja, hogy a darabszám és a csomagolás
--    mindig összhangban legyen (pl. 2 raklap × 4 800 = 9 600 db).
alter table public.stock_movements
  add column csomagolas_nev      text,
  add column csomagolas_db       numeric(12, 3),
  add column csomagolas_tartalom numeric(12, 3),
  add constraint stock_movements_csomagolas_check check (
    (csomagolas_nev is null and csomagolas_db is null and csomagolas_tartalom is null)
    or (csomagolas_nev is not null and csomagolas_db > 0 and csomagolas_tartalom > 0
        and abs(mennyiseg) = round(csomagolas_db * csomagolas_tartalom, 3))
  );
