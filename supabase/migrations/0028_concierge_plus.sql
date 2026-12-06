-- Concierge : questions sans réponse (pour compléter la fiche), réponse de la réception renvoyée au client.
alter table guest_requests drop constraint if exists guest_requests_kind_check;
alter table guest_requests add constraint guest_requests_kind_check check (kind in ('demande', 'service', 'question'));
alter table guest_requests add column if not exists reply text;              -- réponse de la réception, en français
alter table guest_requests add column if not exists reply_translated text;   -- la même, dans la langue du client
alter table guest_requests add column if not exists guest_token text;        -- session du client (pour lui renvoyer la réponse)
create index if not exists guest_requests_token on guest_requests (guest_token) where guest_token is not null;

-- Enquête auprès des établissements (questionnaire en ligne)
create table if not exists survey_answers (
  id bigint generated always as identity primary key,
  source text,                 -- code de la campagne ou de l'établissement contacté
  name text, kind text, city text, rooms text, contact text,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table survey_answers enable row level security;
