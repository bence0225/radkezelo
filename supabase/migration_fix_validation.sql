-- Kritikus javítások (tesztforgatókönyv 3.7, 5.6):
--   * 0 mennyiségű mozgás nem rögzíthető (eddig a 0 db bevételezést elfogadta és értesítést is küldött;
--     csomagolásban nyers „stock_movements_csomagolas_check” hibát adott)
--   * a bevét csak növelhet, a kivét csak csökkentheti a készletet
--   * lejárt tételből nem lehet kivenni (eddig a felületen át lehetett csempészni, az adatbázis nem állította meg)
-- Egyszer futtatandó: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.) A többi ellenőrzés változatlan.

create or replace function public.check_movement_requirements() returns trigger
language plpgsql set search_path = public as $$
declare k public.kategoriak;
begin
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
