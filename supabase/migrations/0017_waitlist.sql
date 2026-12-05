-- Liste d'attente du Pack voiture (boîtier CarPlay, tablette client).
create table if not exists waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  product text not null check (product in ('boitier','tablette','pack')),
  name text not null,
  email text not null,
  phone text,
  city text,
  car text,
  has_carplay text check (has_carplay in ('oui','non','sais_pas')),
  kind text check (kind in ('vtc','taxi','autre')),
  ip text
);
create unique index if not exists waitlist_once on waitlist (lower(email), product);
alter table waitlist enable row level security;
select count(*) from waitlist;
