-- Liaison rapide voiture ↔ téléphone : la voiture affiche un code à 6 chiffres (et un QR code),
-- le chauffeur le valide sur son téléphone connecté, la voiture reçoit sa clé et reste reliée.
create table car_pairings (
  code       text primary key,
  secret     text not null unique,
  driver_id  uuid references profiles on delete cascade,
  link_code  text,
  created_at timestamptz not null default now()
);
alter table car_pairings enable row level security;   -- serveur uniquement
grant all on car_pairings to service_role;
