-- Comptes chauffeurs : pas de partage de compte (2 appareils connectés au maximum, la connexion la plus récente gagne).
create table if not exists driver_sessions (
  user_id uuid not null references auth.users on delete cascade,
  session_id text not null,
  ua text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  revoked boolean not null default false,
  primary key (user_id, session_id)
);
alter table driver_sessions enable row level security; -- aucune règle : seul le serveur y accède

create or replace function touch_session(u uuid, s text, agent text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  insert into driver_sessions (user_id, session_id, ua) values (u, s, left(coalesce(agent, ''), 200))
  on conflict (user_id, session_id) do update set last_seen = now()
    where driver_sessions.last_seen < now() - interval '1 minute';
  -- une connexion inactive depuis 30 jours ne compte plus
  update driver_sessions set revoked = true where user_id = u and not revoked and last_seen < now() - interval '30 days';
  -- au-delà de 2 appareils, les connexions les plus anciennes sont coupées
  update driver_sessions set revoked = true
   where user_id = u and not revoked
     and session_id not in (select session_id from driver_sessions where user_id = u and not revoked order by first_seen desc limit 2);
  select not revoked into ok from driver_sessions where user_id = u and session_id = s;
  return coalesce(ok, false);
end $$;
revoke all on function touch_session(uuid, text, text) from public, anon, authenticated;
grant execute on function touch_session(uuid, text, text) to service_role;
