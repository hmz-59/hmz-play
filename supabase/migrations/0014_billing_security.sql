-- Prix : 24 € pour les 100 premiers (à vie), 39 € ensuite.
update billing_settings set launch_price_cents = 2400, price_cents = 3900 where id = 1;
update subscriptions set price_cents = 2400 where founder and stripe_subscription is null;
update subscriptions set price_cents = 3900 where not founder and stripe_subscription is null;

-- Sécurité du parrainage : empreinte du moyen de paiement, parrainage refusé si c'est la même personne.
alter table subscriptions
  add column if not exists pm_fingerprint text,
  add column if not exists referral_blocked text;

-- Un code ne s'enregistre qu'avant le premier paiement et dans les 30 jours suivant l'inscription.
create or replace function apply_referral(cid uuid, code text) returns boolean language plpgsql security definer set search_path = public as $$
declare parent uuid;
begin
  select company_id into parent from subscriptions where referral_code = upper(trim(code));
  if parent is null or parent = cid then return false; end if;
  update subscriptions set referred_by = parent
   where company_id = cid and referred_by is null and stripe_subscription is null and started_at > now() - interval '30 days';
  return found;
end $$;
revoke all on function apply_referral(uuid, text) from public, anon, authenticated;
grant execute on function apply_referral(uuid, text) to service_role;

select launch_price_cents, price_cents from billing_settings;
