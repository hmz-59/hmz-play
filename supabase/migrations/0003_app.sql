-- Compléments pour brancher l'appli : ville du chauffeur, courses notées à la main (plateformes),
-- dernière position pendant l'approche (effacée en fin de course).
alter table company_members add column city text;

create table quick_rides (
  id        bigint generated always as identity primary key,
  driver_id uuid not null references profiles on delete cascade,
  amount    numeric(8,2) not null check (amount > 0 and amount < 5000),
  source    text not null default 'phone',          -- phone | car
  at        timestamptz not null default now()
);
create index on quick_rides (driver_id, at);
alter table quick_rides enable row level security;
create policy "courses rapides: chauffeur" on quick_rides for all using (driver_id = auth.uid()) with check (driver_id = auth.uid());

create table live_positions (
  booking_id uuid primary key references bookings on delete cascade,
  lat float8 not null, lon float8 not null,
  at  timestamptz not null default now()
);
alter table live_positions enable row level security;
create policy "position: chauffeur écrit" on live_positions for all
  using (exists(select 1 from bookings b where b.id = booking_id and b.driver_id = auth.uid()))
  with check (exists(select 1 from bookings b where b.id = booking_id and b.driver_id = auth.uid()));
create policy "position: client lit" on live_positions for select
  using (exists(select 1 from bookings b where b.id = booking_id and b.client_id = auth.uid() and b.status = 'enroute'));

-- la position disparaît dès que le chauffeur n'est plus en approche
create function clear_position() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'enroute' then delete from live_positions where booking_id = new.id; end if;
  return new;
end $$;
create trigger booking_clear_position after update of status on bookings for each row execute function clear_position();

-- client sans compte (QR / NFC) : e-mail pour lui envoyer sa note ; trajet hebdo signalé
alter table bookings add column guest_email text, add column weekly boolean not null default false;
-- note libre sur un devis / une facture
alter table documents add column note text;
