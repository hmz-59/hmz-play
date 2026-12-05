-- Vérification des chauffeurs : pièces justificatives stockées en privé, validées par l'admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('driver-docs', 'driver-docs', false, 8388608, array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- bucket privé sans règle d'accès : seul le serveur (clé secrète) lit et écrit les pièces

create table if not exists driver_documents (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references profiles on delete cascade,
  kind text not null,
  path text not null,
  mime text not null,
  size int not null,
  sha256 text not null,
  expires_on date,
  status text not null default 'pending' check (status in ('pending','ok','rejected')),
  reason text,
  uploaded_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references profiles on delete set null,
  unique (driver_id, kind)
);
alter table driver_documents enable row level security;
create policy "documents: le chauffeur voit les siens" on driver_documents for select using (driver_id = auth.uid());

create table if not exists driver_verification (
  driver_id uuid primary key references profiles on delete cascade,
  status text not null default 'none' check (status in ('none','pending','verified','rejected')),
  note text,
  verified_at timestamptz,
  verified_by uuid references profiles on delete set null,
  updated_at timestamptz not null default now()
);
alter table driver_verification enable row level security;
create policy "vérification: le chauffeur voit la sienne" on driver_verification for select using (driver_id = auth.uid());

-- Stripe : chaque événement n'est traité qu'une fois (protection contre les messages rejoués)
create table if not exists stripe_events (id text primary key, type text, at timestamptz not null default now());
alter table stripe_events enable row level security;

select count(*) as buckets from storage.buckets where id = 'driver-docs';
