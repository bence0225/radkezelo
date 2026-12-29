-- Biztonsági megerősítés (2026-12 biztonsági átvizsgálás).
-- Egyszer futtatandó: Supabase Dashboard → SQL Editor → beillesztés → Run.
-- (Új projektnél a frissített schema.sql már eleve tartalmazza.)
--
--  1. Új fiók alapból INAKTÍV: ha valaki a nyilvános anon kulccsal regisztrálna, semmihez nem fér hozzá,
--     amíg egy Admin nem aktiválja (Törzsadatok → Felhasználók). A meglévő fiókok nem változnak.
--  2. Inaktív / nem aktivált fiók semmit nem lát (termékek, kategóriák, helyek, átruházások sem).
--  3. A kollégák e-mail-címét csak az Admin látja; a nevekhez a user_names() függvény ad hozzáférést.
--  4. Mozgásnál az időpontot mindig a szerver adja (nincs visszadátumozás), és a Javítás csak egy
--     létező, még nem javított mozgás pontos ellentéte lehet (nem lehet vele "kamu" bevételezést csinálni).
--  5. Bejelentkezés nélkül (anon) semmilyen tábla / függvény nem érhető el, a később létrehozottak sem.


create or replace function public.handle_new_auth_user() returns trigger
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

create or replace function public.check_movement_requirements() returns trigger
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

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and aktiv);
$$;

create or replace function public.user_names() returns table (id uuid, nev text)
language sql stable security definer set search_path = public as $$
  select u.id, u.nev from public.users u where public.is_active();
$$;

-- Olvasási szabályok: csak aktív felhasználó; a users táblából mindenki csak a saját sorát látja
drop policy if exists users_read on public.users;
create policy users_read on public.users for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists kategoriak_read on public.kategoriak;
create policy kategoriak_read on public.kategoriak for select to authenticated using (public.is_active());
drop policy if exists felhasznalasi_helyek_read on public.felhasznalasi_helyek;
create policy felhasznalasi_helyek_read on public.felhasznalasi_helyek for select to authenticated using (public.is_active());
drop policy if exists rendelesi_helyek_read on public.rendelesi_helyek;
create policy rendelesi_helyek_read on public.rendelesi_helyek for select to authenticated using (public.is_active());
drop policy if exists products_read on public.products;
create policy products_read on public.products for select to authenticated using (public.is_active());
drop policy if exists termek_csomagolasok_read on public.termek_csomagolasok;
create policy termek_csomagolasok_read on public.termek_csomagolasok for select to authenticated using (public.is_active());
drop policy if exists atruhazasok_read on public.atruhazasok;
create policy atruhazasok_read on public.atruhazasok for select to authenticated using (public.is_active());

create or replace function public.hely_egyenleg(hely bigint)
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

create or replace function public.atruhazas(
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

create or replace function public.leltar_torles(lid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from public.leltarak
  where id = lid and allapot = 'FOLYAMATBAN' and (public.is_admin() or (letrehozta = auth.uid() and public.is_active()));
  if not found then
    raise exception 'Csak a saját, még folyamatban lévő leltár törölhető';
  end if;
end $$;

-- Bejelentkezés nélkül semmi (a később létrehozott objektumokra is)
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
revoke execute on function public.check_expiry() from authenticated;  -- csak a napi pg_cron futtatja
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

notify pgrst, 'reload schema';
