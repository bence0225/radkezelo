-- Alacsony készlet értesítés már a minimum ELÉRÉSEKOR (nem csak alá esésnél) — ugyanaz a határ,
-- mint a Készlet képernyő piros jelölése. Pl. minimum 10: a 10 db-nál már jön értesítés.
-- Egyszer futtatandó egy már élő projekten: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.) Többször is futtatható.

create or replace function public.notify_low_stock() returns trigger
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
