-- Sécurité : prix de lancement 19 €, limitation des tentatives (anti-robots, anti-force brute), journal des refus.
update billing_settings set launch_price_cents = 1900, price_cents = 3900 where id = 1;
update subscriptions set price_cents = 1900 where founder and stripe_subscription is null;

create table if not exists rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 0
);
alter table rate_limits enable row level security;

-- true = autorisé, false = trop de tentatives dans la fenêtre
create or replace function rate_hit(k text, max_hits int, window_seconds int) returns boolean
language plpgsql security definer set search_path = public as $$
declare r rate_limits;
begin
  insert into rate_limits as t (key, window_start, hits) values (k, now(), 1)
  on conflict (key) do update set
    hits = case when t.window_start < now() - make_interval(secs => window_seconds) then 1 else t.hits + 1 end,
    window_start = case when t.window_start < now() - make_interval(secs => window_seconds) then now() else t.window_start end
  returning * into r;
  return r.hits <= max_hits;
end $$;
revoke all on function rate_hit(text, int, int) from public, anon, authenticated;
grant execute on function rate_hit(text, int, int) to service_role;

create table if not exists security_events (
  id bigserial primary key,
  at timestamptz not null default now(),
  kind text not null,
  ip text,
  detail text
);
alter table security_events enable row level security;
create index if not exists security_events_at on security_events (at desc);

-- ménage : vieux compteurs et vieux événements
create or replace function security_cleanup() returns void language sql security definer set search_path = public as $$
  delete from rate_limits where window_start < now() - interval '1 day';
  delete from security_events where at < now() - interval '90 days';
$$;
select cron.schedule('hmz-security-cleanup', '17 3 * * *', 'select public.security_cleanup()');

select launch_price_cents, price_cents from billing_settings;
