-- Messagerie de course : chauffeur ↔ client (client invité compris, via le lien secret de sa réservation).
-- Le numéro perso du chauffeur reste privé. Messages automatiques à chaque étape de la course.
create table booking_messages (
  id          bigint generated always as identity primary key,
  booking_id  uuid not null references bookings on delete cascade,
  sender      text not null check (sender in ('driver','client','system')),
  body        text not null check (char_length(body) between 1 and 1000),
  quick       boolean not null default false,
  created_at  timestamptz not null default now(),
  read_at     timestamptz                          -- lu par le destinataire
);
create index on booking_messages (booking_id, created_at);
alter table booking_messages enable row level security;
create policy "messages course: chauffeur" on booking_messages for select
  using (exists(select 1 from bookings b where b.id = booking_id and (b.driver_id = auth.uid() or b.client_id = auth.uid())));
grant select on booking_messages to authenticated;
grant all on booking_messages to service_role;

create function booking_system_message() returns trigger language plpgsql security definer set search_path = public as $$
declare txt text;
begin
  if new.status is distinct from old.status then
    txt := case new.status
      when 'accepted' then 'Course confirmée' || coalesce(' : ' || trim_scale(coalesce(new.price_final, new.price_estimate))::text || ' €, à régler à bord.', '.')
      when 'refused'  then 'Le chauffeur n''est pas disponible pour cet horaire.'
      when 'enroute'  then 'Votre chauffeur est en route.'
      when 'arrived'  then 'Votre chauffeur est arrivé.'
      when 'done'     then 'Course terminée. Merci et à bientôt !'
      when 'cancelled' then 'Réservation annulée.'
      else null end;
    if txt is not null then insert into booking_messages (booking_id, sender, body) values (new.id, 'system', txt); end if;
  end if;
  return new;
end $$;
create trigger booking_messages_status after update of status on bookings for each row execute function booking_system_message();
alter publication supabase_realtime add table booking_messages;
