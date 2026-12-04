-- Offres d'hôtel en cascade : 5 min par chauffeur, dans l'ordre choisi par l'hôtel.
-- Appelée à chaque chargement (chauffeur ou hôtel) : pas besoin de tâche planifiée.
create function advance_offers() returns void language plpgsql security definer set search_path = public as $$
declare r record; nxt record;
begin
  update booking_offers set status = 'expired' where status = 'offered' and expires_at < now();
  for r in select distinct o.booking_id from booking_offers o join bookings b on b.id = o.booking_id
            where b.status = 'pending' and b.driver_id is null
              and not exists(select 1 from booking_offers x where x.booking_id = o.booking_id and x.status in ('offered','accepted')) loop
    select * into nxt from booking_offers where booking_id = r.booking_id and status = 'waiting' order by position limit 1;
    if found then
      update booking_offers set status = 'offered', offered_at = now(), expires_at = now() + interval '5 minutes'
       where booking_id = nxt.booking_id and driver_id = nxt.driver_id;
    else
      update bookings set status = 'refused' where id = r.booking_id;   -- aucun chauffeur de la liste n'est dispo
    end if;
  end loop;
end $$;
grant execute on function advance_offers() to authenticated, service_role;

-- le serveur (clé service, sans utilisateur) agit pour le compte du chauffeur après vérification : on le laisse passer
create or replace function protect_partner_driver() returns trigger language plpgsql as $$
begin
  if auth.uid() is not null and auth.uid() is distinct from new.driver_id and new.status <> 'pending'
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'Seul le chauffeur peut accepter';
  end if;
  return new;
end $$;
