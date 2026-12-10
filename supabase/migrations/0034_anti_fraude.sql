-- Anti-fraude renforcé : un seul appareil connecté, une identité = un compte, un appareil = un compte chauffeur.

-- 0. Témoin d'appareil
create table if not exists device_links (
  device_id text not null,
  user_id uuid not null references auth.users on delete cascade,
  first_seen timestamptz not null default now(),
  primary key (device_id, user_id)
);
alter table device_links enable row level security; -- aucune règle : seul le serveur y accède


-- 1. Un seul appareil connecté à la fois (l'écran de la voiture, relié par son code, n'est pas concerné)
create or replace function touch_session(u uuid, s text, agent text) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  insert into driver_sessions (user_id, session_id, ua) values (u, s, left(coalesce(agent, ''), 200))
  on conflict (user_id, session_id) do update set last_seen = now()
    where driver_sessions.last_seen < now() - interval '1 minute';
  update driver_sessions set revoked = true
   where user_id = u and not revoked
     and session_id <> (select session_id from driver_sessions where user_id = u and not revoked order by first_seen desc limit 1);
  select not revoked into ok from driver_sessions where user_id = u and session_id = s;
  return coalesce(ok, false);
end $$;

-- 2. Identité déjà utilisée par un autre compte (SIRET, registre VTC, carte pro, téléphone)
create or replace function norm_digits(t text) returns text language sql immutable as $$ select nullif(regexp_replace(coalesce(t, ''), '\D', '', 'g'), '') $$;
create or replace function norm_code(t text) returns text language sql immutable as $$ select nullif(upper(regexp_replace(coalesce(t, ''), '[^A-Za-z0-9]', '', 'g')), '') $$;
create or replace function norm_phone(t text) returns text language sql immutable as $$
  select case when length(public.norm_digits(t)) >= 9 then right(public.norm_digits(t), 9) end $$;

create or replace function identity_conflict(u uuid, c uuid, siret text, evtc text, card text, phone text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when norm_digits(siret) is not null and exists (select 1 from companies o where o.id <> c and norm_digits(o.siret) = norm_digits(siret)) then 'siret'
    when norm_code(evtc) is not null and exists (select 1 from companies o where o.id <> c and norm_code(o.evtc_number) = norm_code(evtc)) then 'evtc'
    when norm_code(card) is not null and exists (select 1 from company_members m where m.user_id <> u and norm_code(m.pro_card) = norm_code(card)) then 'card'
    when norm_phone(phone) is not null and exists (select 1 from profiles p where p.id <> u and norm_phone(p.phone) = norm_phone(phone)) then 'phone'
  end;
$$;
revoke all on function identity_conflict(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function identity_conflict(uuid, uuid, text, text, text, text) to service_role;

create or replace function phone_taken(phone text) returns boolean language sql stable security definer set search_path = public as $$
  select norm_phone(phone) is not null and exists (select 1 from profiles p where norm_phone(p.phone) = norm_phone(phone));
$$;
revoke all on function phone_taken(text) from public, anon, authenticated;
grant execute on function phone_taken(text) to service_role;

-- 3. Comptes en double : on ajoute la même carte bancaire ou le même IBAN
create or replace function duplicate_of(c uuid) returns uuid language sql stable security definer set search_path = public as $$
  with me as (
    select co.id, co.created_at, norm_digits(co.siret) as siret, norm_code(co.evtc_number) as evtc,
      (select norm_code(m.pro_card) from company_members m where m.company_id = co.id and m.role = 'owner' limit 1) as card,
      (select norm_phone(p.phone) from company_members m join profiles p on p.id = m.user_id where m.company_id = co.id and m.role = 'owner' limit 1) as phone,
      (select s.pm_fingerprint from subscriptions s where s.company_id = co.id) as fp,
      (select array_agg(distinct dl.device_id) from company_members m join device_links dl on dl.user_id = m.user_id where m.company_id = co.id) as devs
    from companies co where co.id = c
  )
  select o.id from me, companies o
   left join company_members om on om.company_id = o.id and om.role = 'owner'
   left join profiles op on op.id = om.user_id
   left join subscriptions os on os.company_id = o.id
   where o.id <> me.id and o.created_at < me.created_at
     and ((me.siret is not null and norm_digits(o.siret) = me.siret)
       or (me.evtc is not null and norm_code(o.evtc_number) = me.evtc)
       or (me.card is not null and norm_code(om.pro_card) = me.card)
       or (me.phone is not null and norm_phone(op.phone) = me.phone)
       or (me.fp is not null and os.pm_fingerprint = me.fp)
       or (me.devs is not null and exists (select 1 from device_links dl where dl.user_id = om.user_id and dl.device_id = any(me.devs))))
   order by o.created_at limit 1;
$$;

-- 4. Un appareil = un seul compte chauffeur : renvoie l'autre compte chauffeur déjà lié à cet appareil (les comptes admin ne comptent pas)
create or replace function link_device(dev text, u uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  if exists (select 1 from profiles where id = u and role = 'admin') then return null; end if;
  select dl.user_id into other from device_links dl join profiles p on p.id = dl.user_id
   where dl.device_id = dev and dl.user_id <> u and p.role <> 'admin' limit 1;
  if other is null then
    insert into device_links (device_id, user_id) values (dev, u) on conflict do nothing;
  end if;
  return other;
end $$;
revoke all on function link_device(text, uuid) from public, anon, authenticated;
grant execute on function link_device(text, uuid) to service_role;
