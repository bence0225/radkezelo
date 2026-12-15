-- Negatív készlet tiltása.
-- Egyszer futtatandó egy már élő projekten: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.) Többször is futtatható.
--
-- Eddig a kivét csak figyelmeztetett, ha több ment ki, mint ami a tételből volt, és a készlet
-- negatívba mehetett. Mostantól az adatbázis elutasítja azt a csökkentő mozgást (kivét,
-- javítás), ami után a tétel (termék + lerakat + LOT + lejárat) készlete negatív lenne —
-- így a szabály a felület megkerülésével sem játszható ki.
--
-- A már meglévő negatív tételeket ez nem érinti: bevételezéssel (vagy pozitív javítással)
-- továbbra is fel lehet tölteni őket, csak tovább csökkenteni nem lehet.

create or replace function public.apply_movement_to_stock() returns trigger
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
