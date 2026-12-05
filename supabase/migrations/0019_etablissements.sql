-- Établissements : tous les types, QR client, paiement par course, réseau de secours, avis.

-- 1. Tous les types d'établissements
alter table partners drop constraint if exists partners_kind_check;
alter table partners add constraint partners_kind_check
  check (kind in ('hotel','restaurant','bar','sante','entreprise','evenement','conciergerie','autre'));

-- 2. QR / NFC de l'établissement : le client réserve seul, la réception est prévenue
alter table partners add column if not exists public_code text unique
  default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
update partners set public_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) where public_code is null;
alter table partners add column if not exists qr_enabled boolean not null default true;
alter table partners add column if not exists network_fallback boolean not null default true;
alter table partners add column if not exists default_pay text not null default 'driver'
  check (default_pay in ('driver','room','account'));

-- 3. Qui paie la course : le client au chauffeur, sur la note (chambre / table), ou le compte de l'établissement
alter table bookings add column if not exists pay_mode text not null default 'driver'
  check (pay_mode in ('driver','room','account'));
alter table bookings add column if not exists booked_via text;          -- 'desk' (accueil) ou 'guest' (QR client)
alter table bookings add column if not exists network boolean not null default false;  -- passée au réseau de secours

-- 4. Le chauffeur choisit de recevoir (ou non) les courses du réseau
alter table profiles add column if not exists network_ok boolean not null default true;

-- 5. Avis client après la course (une seule fois, via le lien de suivi)
create table if not exists booking_reviews (
  booking_id uuid primary key references bookings on delete cascade,
  rating     int not null check (rating between 1 and 5),
  comment    text,
  created_at timestamptz not null default now()
);
alter table booking_reviews enable row level security;   -- lu et écrit uniquement par le serveur

-- Propose une course aux chauffeurs vérifiés du réseau (8 au maximum, ordre aléatoire)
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
   limit 8;
  get diagnostics k = row_count;
  update bookings set network = true where id = b;
  return k;
end $$;
revoke all on function offer_network(uuid) from public, anon, authenticated;
grant execute on function offer_network(uuid) to service_role;

-- 6. Cascade : la liste de l'établissement d'abord (5 min chacun),
--    puis, si personne, les chauffeurs vérifiés du réseau (3 min, 8 au maximum, un par un)
create or replace function advance_offers() returns void language plpgsql security definer set search_path = public as $$
declare r record; nd uuid; fb boolean; net boolean; pk timestamptz;
begin
  update booking_offers set status = 'expired' where status = 'offered' and expires_at < now();
  for r in select distinct o.booking_id from booking_offers o join bookings bk on bk.id = o.booking_id
            where bk.status = 'pending' and bk.driver_id is null
              and not exists(select 1 from booking_offers x where x.booking_id = o.booking_id and x.status in ('offered','accepted')) loop
    nd := null;
    select driver_id into nd from booking_offers where booking_id = r.booking_id and status = 'waiting' order by position limit 1;
    if nd is null then
      select coalesce(p.network_fallback, false), bk.network, bk.pickup_at into fb, net, pk
        from bookings bk left join partners p on p.id = bk.partner_id where bk.id = r.booking_id;
      if fb and not net and pk > now() - interval '30 minutes' then
        perform offer_network(r.booking_id);
        select driver_id into nd from booking_offers where booking_id = r.booking_id and status = 'waiting' order by position limit 1;
      end if;
    end if;
    if nd is not null then
      update booking_offers set status = 'offered', offered_at = now(),
             expires_at = now() + case when (select network from bookings where id = r.booking_id) then interval '3 minutes' else interval '5 minutes' end
       where booking_id = r.booking_id and driver_id = nd;
    else
      update bookings set status = 'refused' where id = r.booking_id;   -- personne de dispo, même dans le réseau
    end if;
  end loop;
end $$;
grant execute on function advance_offers() to authenticated, service_role;
