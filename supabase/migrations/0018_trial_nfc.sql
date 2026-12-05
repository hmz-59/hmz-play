-- Essai : 14 jours pour tous, 30 jours si invité par un hôtel ou parrainé. Carte NFC envoyée après le premier paiement.
alter table billing_settings
  add column if not exists trial_days int not null default 14,
  add column if not exists trial_days_invited int not null default 30;
alter table subscriptions
  add column if not exists nfc_status text not null default 'none' check (nfc_status in ('none','to_send','sent')),
  add column if not exists nfc_sent_at timestamptz;

-- nouvelle inscription : 14 jours d'essai par défaut
create or replace function subscription_defaults() returns trigger language plpgsql security definer set search_path = public as $$
declare s billing_settings; taken int;
begin
  select * into s from billing_settings where id = 1;
  if new.referral_code is null then
    loop
      new.referral_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
      exit when not exists (select 1 from subscriptions where referral_code = new.referral_code);
    end loop;
  end if;
  if new.trial_ends_at is null then new.trial_ends_at := now() + make_interval(days => s.trial_days); end if;
  perform pg_advisory_xact_lock(424242);
  select count(*) into taken from subscriptions where founder;
  if taken < s.launch_seats then new.founder := true; new.price_cents := s.launch_price_cents;
  else new.founder := false; new.price_cents := s.price_cents; end if;
  return new;
end $$;

-- parrainé : essai porté à 30 jours
create or replace function apply_referral(cid uuid, code text) returns boolean language plpgsql security definer set search_path = public as $$
declare parent uuid; d int;
begin
  select company_id into parent from subscriptions where referral_code = upper(trim(code));
  if parent is null or parent = cid then return false; end if;
  select trial_days_invited into d from billing_settings where id = 1;
  update subscriptions set referred_by = parent,
    trial_ends_at = case when stripe_subscription is null then greatest(trial_ends_at, started_at + make_interval(days => d)) else trial_ends_at end
   where company_id = cid and referred_by is null and stripe_subscription is null and started_at > now() - interval '30 days';
  return found;
end $$;
revoke all on function apply_referral(uuid, text) from public, anon, authenticated;
grant execute on function apply_referral(uuid, text) to service_role;

select trial_days, trial_days_invited from billing_settings;
