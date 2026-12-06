-- Concierge IA de l'établissement : fiche, services à vendre, demandes des clients, chiffres du mois.
alter table partners add column if not exists concierge_on boolean not null default true;
alter table partners add column if not exists concierge_info text;          -- fiche validée par l'établissement
alter table partners add column if not exists concierge_services jsonb not null default '[]'::jsonb; -- [{name, price, desc}]
alter table partners add column if not exists website text;
alter table partners add column if not exists google_review_url text;

create table if not exists guest_requests (
  id bigint generated always as identity primary key,
  partner_id uuid not null references partners on delete cascade,
  kind text not null default 'demande' check (kind in ('demande', 'service')),
  body text not null check (char_length(body) between 1 and 1000),   -- en français, pour la réception
  original text,                                                     -- ce que le client a écrit
  lang text,
  room text, guest_name text, contact text,
  service_name text, price numeric(8,2),
  status text not null default 'new' check (status in ('new', 'done')),
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists guest_requests_partner on guest_requests (partner_id, created_at desc);
alter table guest_requests enable row level security;

create table if not exists concierge_stats (
  partner_id uuid not null references partners on delete cascade,
  month text not null,
  questions int not null default 0,
  requests int not null default 0,
  services int not null default 0,
  sales numeric(10,2) not null default 0,
  transfers int not null default 0,
  reviews int not null default 0,
  primary key (partner_id, month)
);
alter table concierge_stats enable row level security;

create or replace function concierge_add(p uuid, q int, r int, s int, eur numeric, t int, rv int) returns void
language sql security definer set search_path = public as $$
  insert into concierge_stats (partner_id, month, questions, requests, services, sales, transfers, reviews)
  values (p, to_char(now() at time zone 'Europe/Paris', 'YYYY-MM'), q, r, s, eur, t, rv)
  on conflict (partner_id, month) do update set
    questions = concierge_stats.questions + excluded.questions, requests = concierge_stats.requests + excluded.requests,
    services = concierge_stats.services + excluded.services, sales = concierge_stats.sales + excluded.sales,
    transfers = concierge_stats.transfers + excluded.transfers, reviews = concierge_stats.reviews + excluded.reviews;
$$;
revoke all on function concierge_add(uuid, int, int, int, numeric, int, int) from public, anon, authenticated;

-- ménage : demandes traitées de plus de 6 mois
create or replace function purge_old_requests() returns void language sql security definer set search_path = public as $$
  delete from guest_requests where created_at < now() - interval '6 months';
$$;
revoke all on function purge_old_requests() from public, anon, authenticated;
