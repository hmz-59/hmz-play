-- Notifications (web push), réglages d'alertes du chauffeur, journal anti-doublon, tâche toutes les 5 min.
create table push_subscriptions (
  id         bigint generated always as identity primary key,
  user_id    uuid references profiles on delete cascade,     -- chauffeur / hôtel connecté
  booking_id uuid references bookings on delete cascade,     -- ou client sans compte, pour sa course
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table push_subscriptions enable row level security;   -- accès serveur uniquement

create table app_secrets (key text primary key, value text not null);
alter table app_secrets enable row level security;           -- aucune règle : serveur uniquement

create table alert_log (
  driver_id uuid not null references profiles on delete cascade,
  key       text not null,
  sent_at   timestamptz not null default now(),
  primary key (driver_id, key)
);
alter table alert_log enable row level security;

-- réglages d'alertes et de rappels (téléphone + écran voiture)
alter table company_members add column alerts jsonb not null default
  '{"trains":true,"flights":true,"shows":true,"matches":true,"reminders":true,"offsets":[60,30,10],"reminderOffsets":[60,15],"push":true}';
alter table booking_offers add column notified boolean not null default false;

grant all on push_subscriptions, app_secrets, alert_log to service_role;

-- clé de la tâche planifiée
insert into app_secrets (key, value) values ('tick', encode(gen_random_bytes(24), 'hex')) on conflict do nothing;
