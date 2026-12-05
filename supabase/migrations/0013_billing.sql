-- Abonnement : mois offert, prix de lancement (100 places), parrainage, paiement Stripe.

alter table subscriptions
  add column if not exists founder boolean not null default false,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists free_months int not null default 0,
  add column if not exists referral_code text,
  add column if not exists referred_by uuid references companies on delete set null,
  add column if not exists referral_rewarded boolean not null default false,
  add column if not exists stripe_customer text,
  add column if not exists stripe_subscription text,
  add column if not exists current_period_end timestamptz;

create unique index if not exists subscriptions_referral_code on subscriptions (referral_code);

-- réglages : nombre de places au prix de lancement, prix en centimes
create table if not exists billing_settings (
  id int primary key default 1 check (id = 1),
  launch_seats int not null default 100,
  launch_price_cents int not null default 1900,
  price_cents int not null default 3000
);
insert into billing_settings (id) values (1) on conflict do nothing;
alter table billing_settings enable row level security;

-- à la création d'un abonnement : code parrain, fin du mois offert, place au prix de lancement s'il en reste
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
  if new.trial_ends_at is null then new.trial_ends_at := now() + interval '30 days'; end if;
  perform pg_advisory_xact_lock(424242);
  select count(*) into taken from subscriptions where founder;
  if taken < s.launch_seats then
    new.founder := true; new.price_cents := s.launch_price_cents;
  else
    new.founder := false; new.price_cents := s.price_cents;
  end if;
  return new;
end $$;

drop trigger if exists subscription_defaults on subscriptions;
create trigger subscription_defaults before insert on subscriptions for each row execute function subscription_defaults();

-- abonnements existants : code, fin d'essai, et places de lancement dans l'ordre d'arrivée
update subscriptions set referral_code = upper(substr(md5(company_id::text || random()::text), 1, 6)) where referral_code is null;
update subscriptions set trial_ends_at = greatest(started_at, now()) + interval '30 days' where trial_ends_at is null;
with ranked as (select company_id, row_number() over (order by started_at) n from subscriptions)
update subscriptions s set founder = true, price_cents = (select launch_price_cents from billing_settings)
from ranked r where r.company_id = s.company_id and r.n <= (select launch_seats from billing_settings) and not s.founder;

-- places restantes au prix de lancement, lisible par tout le monde (site)
create or replace function launch_seats_left() returns int language sql stable security definer set search_path = public as $$
  select greatest(0, (select launch_seats from billing_settings) - (select count(*)::int from subscriptions where founder));
$$;
grant execute on function launch_seats_left() to anon, authenticated;

-- rattache un filleul à son parrain (une seule fois, pas soi-même)
create or replace function apply_referral(cid uuid, code text) returns boolean language plpgsql security definer set search_path = public as $$
declare parent uuid;
begin
  select company_id into parent from subscriptions where referral_code = upper(trim(code));
  if parent is null or parent = cid then return false; end if;
  update subscriptions set referred_by = parent where company_id = cid and referred_by is null;
  return found;
end $$;
revoke all on function apply_referral(uuid, text) from public, anon, authenticated;
grant execute on function apply_referral(uuid, text) to service_role;
