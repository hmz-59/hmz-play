-- Étape 1 : envoi à tous les chauffeurs de l'établissement en même temps, relais réseau,
-- abonnement payant seulement après 10 courses reçues, chauffeurs gratuits à vie, branding.

-- 1. Le premier qui accepte prend la course (verrou : deux acceptations simultanées ne passent pas)
create or replace function on_offer_accepted() returns trigger language plpgsql security definer set search_path = public as $$
declare st booking_status;
begin
  if new.status = 'accepted' and old.status = 'offered' then
    select status into st from bookings where id = new.booking_id for update;
    if st is distinct from 'pending' or exists(select 1 from bookings where id = new.booking_id and driver_id is not null) then
      raise exception 'Course déjà prise';
    end if;
    update booking_offers set status = 'expired' where booking_id = new.booking_id and driver_id <> new.driver_id and status in ('waiting','offered');
    update bookings set driver_id = new.driver_id,
           company_id = (select company_id from company_members where user_id = new.driver_id and active limit 1),
           status = 'accepted'
     where id = new.booking_id;
  end if;
  return new;
end $$;

-- 2. Réseau : jusqu'à 20 chauffeurs vérifiés, proposés tous en même temps
create or replace function offer_network(b uuid) returns int language plpgsql security definer set search_path = public as $$
declare n int; k int;
begin
  select coalesce(max(position), 0) into n from booking_offers where booking_id = b;
  insert into booking_offers (booking_id, driver_id, position, status)
  select b, v.driver_id, n + row_number() over (order by random()), 'waiting'
    from driver_verification v
    join profiles pr on pr.id = v.driver_id and pr.network_ok
   where v.status = 'verified'
     and exists(select 1 from company_members cm where cm.user_id = v.driver_id and cm.active)
     and not exists(select 1 from booking_offers x where x.booking_id = b and x.driver_id = v.driver_id)
   limit 20;
  get diagnostics k = row_count;
  update bookings set network = true where id = b;
  return k;
end $$;
revoke all on function offer_network(uuid) from public, anon, authenticated;
grant execute on function offer_network(uuid) to service_role;

-- 3. Envoi simultané : tous les chauffeurs de l'établissement reçoivent la course en même temps.
--    Personne en 2 min (15 min si la course est dans plus de 2 h) : relais aux chauffeurs du réseau (3 min / 15 min).
create or replace function advance_offers() returns void language plpgsql security definer set search_path = public as $$
declare r record; fb boolean; net boolean; pk timestamptz; k int; far boolean;
begin
  update booking_offers set status = 'expired' where status = 'offered' and expires_at < now();
  for r in select distinct o.booking_id from booking_offers o join bookings bk on bk.id = o.booking_id
            where bk.status = 'pending' and bk.driver_id is null
              and not exists(select 1 from booking_offers x where x.booking_id = o.booking_id and x.status in ('offered','accepted')) loop
    select coalesce(p.network_fallback, false), bk.network, bk.pickup_at into fb, net, pk
      from bookings bk left join partners p on p.id = bk.partner_id where bk.id = r.booking_id;
    far := pk > now() + interval '2 hours';
    if not exists(select 1 from booking_offers where booking_id = r.booking_id and status = 'waiting')
       and fb and not net and pk > now() - interval '30 minutes' then
      perform offer_network(r.booking_id);
      net := true;
    end if;
    update booking_offers set status = 'offered', offered_at = now(),
           expires_at = now() + case when far then interval '15 minutes' when net then interval '3 minutes' else interval '2 minutes' end
     where booking_id = r.booking_id and status = 'waiting';
    get diagnostics k = row_count;
    if k = 0 then
      update bookings set status = 'refused' where id = r.booking_id;   -- personne de dispo, même dans le réseau
    end if;
  end loop;
end $$;
grant execute on function advance_offers() to authenticated, service_role;

-- 4. Abonnement : gratuit jusqu'à 10 courses reçues par l'app ; certains chauffeurs gratuits à vie
alter table billing_settings add column if not exists free_rides int not null default 10;
alter table subscriptions add column if not exists free_forever boolean not null default false;

-- courses reçues par l'app (tout sauf les courses saisies par le chauffeur lui-même), effectuées
create or replace function rides_received(c uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from bookings where company_id = c and status = 'done' and source <> 'driver';
$$;
revoke all on function rides_received(uuid) from public, anon, authenticated;
grant execute on function rides_received(uuid) to service_role;

-- 5. Classement : courses envoyées par chaque établissement sur 30 jours (guide et concierge)
create or replace function partner_rides_sent(ids uuid[]) returns table(partner_id uuid, sent int) language sql stable security definer set search_path = public as $$
  select b.partner_id, count(*)::int from bookings b
   where b.partner_id = any(ids) and b.created_at > now() - interval '30 days' and b.status not in ('cancelled')
   group by b.partner_id;
$$;
revoke all on function partner_rides_sent(uuid[]) from public, anon, authenticated;
grant execute on function partner_rides_sent(uuid[]) to service_role;

-- 6. Branding de l'établissement
alter table partners add column if not exists brand_color text check (brand_color ~ '^#[0-9a-fA-F]{6}$');
alter table partners add column if not exists logo_url text;
alter table partners add column if not exists cover_url text;
alter table partners add column if not exists tagline text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/png','image/jpeg','image/webp'];
