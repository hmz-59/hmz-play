-- Le concierge prend aussi les demandes de réservation de chambre : réservations directes, sans commission de plateforme.
alter table guest_requests drop constraint if exists guest_requests_kind_check;
alter table guest_requests add constraint guest_requests_kind_check check (kind in ('demande', 'service', 'question', 'reservation'));
alter table guest_requests add column if not exists checkin date;
alter table guest_requests add column if not exists checkout date;
alter table guest_requests add column if not exists guests int;
alter table guest_requests add column if not exists amount numeric(10,2);   -- montant confirmé par l'établissement
alter table concierge_stats add column if not exists direct_bookings int not null default 0;
alter table concierge_stats add column if not exists direct_sales numeric(10,2) not null default 0;

create or replace function concierge_direct(p uuid, eur numeric) returns void
language sql security definer set search_path = public as $$
  insert into concierge_stats (partner_id, month, direct_bookings, direct_sales)
  values (p, to_char(now() at time zone 'Europe/Paris', 'YYYY-MM'), 1, eur)
  on conflict (partner_id, month) do update set
    direct_bookings = concierge_stats.direct_bookings + 1, direct_sales = concierge_stats.direct_sales + excluded.direct_sales;
$$;
revoke all on function concierge_direct(uuid, numeric) from public, anon, authenticated;
