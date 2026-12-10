-- Détection de fraude : chaque tentative ou anomalie est enregistrée, notée et visible dans l'admin.
create table if not exists fraud_events (
  id bigint generated always as identity primary key,
  kind text not null,
  severity int not null default 1 check (severity between 1 and 3), -- 1 à surveiller, 2 suspect, 3 grave
  user_id uuid references auth.users on delete set null,
  booking_id uuid references bookings on delete set null,
  detail text,
  at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users on delete set null
);
create index if not exists fraud_events_open on fraud_events (resolved_at, at desc);
create index if not exists fraud_events_user on fraud_events (user_id);
-- même alerte pas répétée pendant 24 h
create unique index if not exists fraud_events_once on fraud_events (kind, coalesce(user_id::text, ''), coalesce(booking_id::text, ''), coalesce(detail, ''), (date_trunc('day', at at time zone 'UTC')));
alter table fraud_events enable row level security; -- aucune règle : seul le serveur y accède

-- compte suspendu par l'admin (plus d'accès à l'appli, page de réservation fermée)
alter table company_members add column if not exists suspended_at timestamptz;
alter table company_members add column if not exists suspended_reason text;
