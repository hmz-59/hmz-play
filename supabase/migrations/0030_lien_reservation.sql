-- La plupart des établissements ont déjà leur moteur de réservation : le concierge y envoie le client au lieu de prendre la réservation.
alter table partners add column if not exists booking_url text;
alter table concierge_stats add column if not exists booking_links int not null default 0;

-- un client envoyé vers la réservation en direct sur le site de l'établissement
create or replace function concierge_link(p uuid) returns void
language sql security definer set search_path = public as $$
  insert into concierge_stats (partner_id, month, booking_links)
  values (p, to_char(now() at time zone 'Europe/Paris', 'YYYY-MM'), 1)
  on conflict (partner_id, month) do update set booking_links = concierge_stats.booking_links + 1;
$$;
revoke all on function concierge_link(uuid) from public, anon, authenticated;
