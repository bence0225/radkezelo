-- Rendelési helyek (honnan rendeltük: beszállító, webshop, központi raktár …)
-- Törzsadat, az Admin veszi fel a Törzsadatok → Rendelési helyek fülön; a rendelésnél kiválasztható.
-- Egyszer futtatandó: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.)

create table public.rendelesi_helyek (
  id    bigint generated always as identity primary key,
  nev   text not null unique,
  aktiv boolean not null default true
);
-- RLS rögtön a tábla után (lásd schema.sql: a Studio RLS-asszisztense miatt)
alter table public.rendelesi_helyek enable row level security;

create policy rendelesi_helyek_read  on public.rendelesi_helyek for select to authenticated using (true);
create policy rendelesi_helyek_admin on public.rendelesi_helyek for all    to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.rendelesi_helyek from anon;
grant select, insert, update, delete on public.rendelesi_helyek to authenticated;

-- A rendelésnél opcionális (a régi rendeléseknél üres marad)
alter table public.rendelesek add column rendelesi_hely_id bigint references public.rendelesi_helyek (id);
create index on public.rendelesek (rendelesi_hely_id);

notify pgrst, 'reload schema';
