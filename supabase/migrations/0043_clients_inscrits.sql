-- clients inscrits via la page de réservation d'un chauffeur (tuto terminé), même sans réservation
create table if not exists client_signups (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  phone text not null,
  source text,
  created_at timestamptz not null default now(),
  unique (driver_id, phone)
);
alter table client_signups enable row level security;
drop policy if exists client_signups_own on client_signups;
create policy client_signups_own on client_signups for select using (driver_id = auth.uid());
