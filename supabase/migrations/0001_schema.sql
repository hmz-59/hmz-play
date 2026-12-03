-- =====================================================================
-- HMZ Pro · schéma Supabase (Postgres)
-- Chauffeurs VTC/taxi (seuls ou en flotte), clients, hôtels/entreprises.
-- Principes :
--   * chacun ne voit que ses données (RLS partout) ;
--   * aucun paiement en ligne : on enregistre prix et mode de paiement ;
--   * bon de commande à l'acceptation, note/facture à la fin de course ;
--   * documents numérotés sans trou, jamais modifiés une fois émis (avoir).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- types ----------
create type user_role       as enum ('driver', 'client', 'partner', 'admin');
create type member_role     as enum ('owner', 'driver');
create type company_kind    as enum ('vtc', 'taxi');
create type legal_status    as enum ('micro', 'societe');
create type vat_regime      as enum ('franchise', 'assujetti');
create type booking_status  as enum ('pending', 'accepted', 'enroute', 'arrived', 'done', 'refused', 'cancelled', 'no_show');
create type booking_source  as enum ('qr', 'nfc', 'link', 'client_app', 'partner', 'driver');
create type payment_method  as enum ('cash', 'card', 'transfer', 'other');
create type doc_type        as enum ('bon', 'devis', 'note', 'facture', 'avoir');
create type doc_status      as enum ('draft', 'issued', 'sent', 'accepted', 'refused', 'paid', 'cancelled');
create type link_status     as enum ('pending', 'accepted', 'refused');
create type conv_kind       as enum ('client_driver', 'driver_driver', 'partner_driver');
create type msg_kind        as enum ('text', 'image', 'location', 'quick', 'system');

-- ---------- 1. comptes ----------
create table profiles (
  id          uuid primary key references auth.users on delete cascade,
  role        user_role not null default 'client',
  first_name  text not null default '',
  last_name   text not null default '',
  phone       text,
  email       text,
  lang        text not null default 'fr' check (lang in ('fr','en')),
  avatar_path text,
  created_at  timestamptz not null default now()
);

-- une entreprise = un chauffeur seul OU une flotte (patron + chauffeurs)
create table companies (
  id            uuid primary key default gen_random_uuid(),
  kind          company_kind not null default 'vtc',
  name          text not null,
  legal_status  legal_status not null default 'micro',
  siret         text,
  address       text,
  vat_regime    vat_regime not null default 'franchise',
  vat_number    text,
  evtc_number   text,               -- registre VTC
  insurance     text,
  created_at    timestamptz not null default now()
);

create table company_members (
  company_id  uuid not null references companies on delete cascade,
  user_id     uuid not null references profiles on delete cascade,
  role        member_role not null default 'driver',
  slug        text unique,                      -- lien de réservation /r/<slug>
  pro_card    text,                             -- carte VTC ou taxi
  google_review_url text,
  wifi_name   text, wifi_code text,
  daily_goal  int not null default 250,
  active      boolean not null default true,
  joined_at   timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index on company_members (user_id);

-- abonnement HMZ (30 €/mois par chauffeur) : facturé par nous, hors app
create table subscriptions (
  company_id  uuid primary key references companies on delete cascade,
  seats       int not null default 1,
  price_cents int not null default 3000,
  status      text not null default 'trial' check (status in ('trial','active','past_due','cancelled')),
  install_paid boolean not null default false,
  started_at  timestamptz not null default now(),
  ends_at     timestamptz
);

create table vehicles (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies on delete cascade,
  driver_id   uuid references profiles on delete set null,   -- voiture attitrée
  brand text, model text, plate text, color text,
  seats int not null default 4 check (seats between 1 and 8),
  energy text
);

-- tarifs : fixés par chaque chauffeur (tarif conseillé affiché dans l'app : 1,50 €/km, 12 € mini)
create table rates (
  driver_id        uuid primary key references profiles on delete cascade,
  pickup           numeric(8,2) not null default 0,
  per_km           numeric(6,2) not null default 1.50,
  minimum          numeric(8,2) not null default 12,
  surcharges       jsonb not null default '{}',   -- {"night":{"from":"22:00","to":"06:00","pct":20},"sunday_pct":10,"luggage":2,"child_seat":5}
  waiting_free_min int not null default 5,
  waiting_per_min  numeric(6,2) not null default 0.5,
  zone_km          int,                            -- distance max d'approche
  min_notice_min   int not null default 60,        -- délai mini de réservation
  cancel_fee       numeric(8,2) not null default 0,
  notes_always     boolean not null default false  -- note client même sous 25 €
);

create table fixed_fares (
  id        uuid primary key default gen_random_uuid(),
  driver_id uuid not null references profiles on delete cascade,
  label     text not null,                          -- « Lille → Aéroport de Lesquin »
  price     numeric(8,2) not null
);

-- écrans voiture reliés par code
create table devices (
  id         uuid primary key default gen_random_uuid(),
  driver_id  uuid not null references profiles on delete cascade,
  link_code  text not null unique default upper(encode(gen_random_bytes(4),'hex')),
  name       text not null default 'Voiture',
  settings   jsonb not null default '{}',           -- alertes, délais, durée, sons, taille, côté
  last_seen  timestamptz
);

-- ---------- 2. clients et réservations ----------
create table favorites (
  client_id uuid references profiles on delete cascade,
  driver_id uuid references profiles on delete cascade,
  position  int not null default 0,                  -- ordre de préférence du client
  primary key (client_id, driver_id)
);

-- chauffeurs « collègues » (hors flotte) : demande puis acceptation
create table colleagues (
  requester_id uuid references profiles on delete cascade,
  addressee_id uuid references profiles on delete cascade,
  status       link_status not null default 'pending',
  created_at   timestamptz not null default now(),
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

-- hôtels et entreprises (gratuits)
create table partners (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null default 'hotel' check (kind in ('hotel','entreprise','autre')),
  name           text not null,
  siret          text,
  address        text,
  billing_email  text,
  monthly_billing boolean not null default true,
  created_at     timestamptz not null default now()
);

create table partner_members (
  partner_id uuid references partners on delete cascade,
  user_id    uuid references profiles on delete cascade,
  is_admin   boolean not null default false,
  primary key (partner_id, user_id)
);

-- les chauffeurs de l'hôtel, rangés dans SON ordre ; le chauffeur doit accepter
create table partner_drivers (
  partner_id uuid references partners on delete cascade,
  driver_id  uuid references profiles on delete cascade,
  position   int not null default 0,
  status     link_status not null default 'pending',
  pro_note   text,                                   -- tarif négocié, consignes
  primary key (partner_id, driver_id)
);

create table recurrences (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references profiles on delete cascade,
  driver_id  uuid not null references profiles on delete cascade,
  weekdays   int[] not null,                         -- 1 = lundi … 7 = dimanche
  pickup_time time not null,
  from_address text not null, to_address text not null,
  active     boolean not null default true
);

create table bookings (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid references companies,           -- null tant qu'aucun chauffeur n'a accepté (offre hôtel)
  driver_id     uuid references profiles,
  client_id     uuid references profiles,            -- compte client (obligatoire côté app client)
  partner_id    uuid references partners,            -- réservé par un hôtel / une entreprise
  booked_by     uuid references profiles default auth.uid(),
  source        booking_source not null,
  status        booking_status not null default 'pending',
  pickup_at     timestamptz not null,
  from_address  text not null, from_lat float8, from_lon float8,
  to_address    text not null, to_lat float8, to_lon float8,
  distance_km   numeric(7,2),
  passengers    int not null default 1 check (passengers between 1 and 8),
  luggage       int not null default 0,
  flight_number text,                                -- vol ou train
  guest_name    text, guest_phone text, room text,   -- client d'hôtel sans compte
  note          text,
  lang          text not null default 'fr',
  recurrence_id uuid references recurrences on delete set null,
  price_estimate numeric(8,2),
  price_final    numeric(8,2),
  price_detail   jsonb,                              -- {"pickup":8,"km":12.4,"per_km":1.5,"surcharges":[…],"fixed":null}
  payment_method payment_method,
  created_at    timestamptz not null default now(),
  accepted_at   timestamptz, done_at timestamptz,
  invoiced_in   uuid                                 -- facture mensuelle (client pro) qui inclut cette course
);
create index on bookings (driver_id, pickup_at);
create index on bookings (client_id, pickup_at);
create index on bookings (partner_id, pickup_at);
create index on bookings (company_id, status);

-- journal horodaté de chaque course (preuve en cas de litige ou contrôle)
create table booking_events (
  id         bigint generated always as identity primary key,
  booking_id uuid not null references bookings on delete cascade,
  type       text not null,                          -- created, accepted, refused, enroute, arrived, done, cancelled, price_changed…
  by_user    uuid references profiles default auth.uid(),
  at         timestamptz not null default now(),
  data       jsonb
);

-- offre d'un hôtel envoyée à SA liste, dans SON ordre : le 1er accepte ou passe, puis le suivant
create table booking_offers (
  booking_id uuid references bookings on delete cascade,
  driver_id  uuid references profiles on delete cascade,
  position   int not null,
  status     text not null default 'waiting' check (status in ('waiting','offered','accepted','declined','expired')),
  offered_at timestamptz, expires_at timestamptz,
  primary key (booking_id, driver_id)
);

-- suivi vol / train qui décale l'heure de prise en charge
create table tracked_trips (
  booking_id uuid primary key references bookings on delete cascade,
  kind       text not null check (kind in ('flight','train')),
  number     text not null,
  scheduled  timestamptz, estimated timestamptz,
  status     text, updated_at timestamptz not null default now()
);
-- (la position en direct du chauffeur ne va PAS en base : Realtime broadcast, canal booking:<id>)

-- ---------- 3. documents et argent ----------
create table sequences (
  company_id uuid references companies on delete cascade,
  type       doc_type,
  year       int,
  last       int not null default 0,
  primary key (company_id, type, year)
);

create table documents (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies,
  driver_id   uuid references profiles,
  type        doc_type not null,
  number      text not null,                         -- BC-2026-0001, N-2026-0001, F-…, D-…, AV-…
  status      doc_status not null default 'issued',
  issued_at   timestamptz not null default now(),
  service_date date,
  booking_id  uuid references bookings,
  partner_id  uuid references partners,
  corrects_id uuid references documents,             -- un avoir corrige une facture
  from_devis_id uuid references documents,
  seller      jsonb not null,                        -- copie figée : entreprise, SIRET, adresse, TVA, EVTC, carte pro
  buyer       jsonb not null,                        -- copie figée : nom, adresse, SIRET si pro
  vat_rate    numeric(4,2) not null default 0,
  total_ht    numeric(10,2) not null default 0,
  total_tva   numeric(10,2) not null default 0,
  total_ttc   numeric(10,2) not null default 0,
  due_days    int not null default 0,
  paid_at     timestamptz, payment_method payment_method,
  sent_at     timestamptz,
  einvoice_status text,                              -- envoi plateforme agréée (2027)
  created_at  timestamptz not null default now(),
  unique (company_id, number)
);
create index on documents (company_id, type, issued_at);

create table document_lines (
  id          bigint generated always as identity primary key,
  document_id uuid not null references documents on delete cascade,
  position    int not null default 0,
  label       text not null,
  qty         numeric(8,2) not null default 1,
  unit_price  numeric(10,2) not null
);

create table expenses (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies on delete cascade,
  driver_id   uuid references profiles,
  spent_on    date not null default current_date,
  category    text not null check (category in ('carburant','recharge','peage','parking','entretien','lavage','assurance','telephone','autre')),
  amount      numeric(10,2) not null,
  note        text,
  receipt_path text                                   -- photo du ticket (Storage)
);

-- ---------- 4. messagerie ----------
create table conversations (
  id              uuid primary key default gen_random_uuid(),
  kind            conv_kind not null,
  booking_id      uuid references bookings on delete set null,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table conversation_members (
  conversation_id uuid references conversations on delete cascade,
  user_id         uuid references profiles on delete cascade,
  last_read_at    timestamptz not null default '-infinity',
  muted           boolean not null default false,
  primary key (conversation_id, user_id)
);
create index on conversation_members (user_id);

create table messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references conversations on delete cascade,
  sender_id       uuid references profiles default auth.uid(),
  kind            msg_kind not null default 'text',
  body            text check (char_length(body) <= 2000),
  data            jsonb,                               -- photo (chemin Storage), position, réponse rapide, événement de course
  created_at      timestamptz not null default now()
);
create index on messages (conversation_id, created_at);

create table blocks (
  blocker_id uuid references profiles on delete cascade,
  blocked_id uuid references profiles on delete cascade,
  primary key (blocker_id, blocked_id)
);

create table reports (
  id         bigint generated always as identity primary key,
  reporter_id uuid references profiles default auth.uid(),
  target_id  uuid references profiles,
  message_id bigint references messages on delete set null,
  reason     text not null,
  created_at timestamptz not null default now()
);

-- ---------- 5. le reste ----------
create table notifications (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references profiles on delete cascade,
  channel    text not null check (channel in ('push','email','sms','in_app')),
  kind       text not null,                            -- new_booking, reminder_eve, note_ready, message…
  payload    jsonb,
  send_at    timestamptz not null default now(),       -- rappel la veille = programmé
  sent_at    timestamptz, read_at timestamptz
);

create table referrals (
  code        text primary key,
  referrer_id uuid not null references profiles on delete cascade,
  referee_id  uuid references profiles,
  created_at  timestamptz not null default now(),
  rewarded    boolean not null default false
);

create table audit_log (
  id        bigint generated always as identity primary key,
  actor_id  uuid default auth.uid(),
  action    text not null,
  entity    text not null,
  entity_id text,
  data      jsonb,
  at        timestamptz not null default now()
);

-- chiffre à déclarer (URSSAF) : encaissé par mois, par entreprise
create view monthly_revenue with (security_invoker = true) as
select company_id, date_trunc('month', coalesce(paid_at, issued_at))::date as month,
       sum(total_ttc) filter (where type in ('note','facture')) -
       coalesce(sum(total_ttc) filter (where type = 'avoir'), 0) as revenue
from documents
where status in ('issued','sent','paid') and type in ('note','facture','avoir')
group by 1, 2;

-- =====================================================================
-- Fonctions d'aide (security definer = elles voient tout, mais ne renvoient qu'un booléen)
-- =====================================================================
create function is_member(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from company_members where company_id = c and user_id = auth.uid() and active) $$;

create function is_owner(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from company_members where company_id = c and user_id = auth.uid() and role = 'owner' and active) $$;

create function is_partner_member(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from partner_members where partner_id = p and user_id = auth.uid()) $$;

create function company_is_empty(c uuid) returns boolean language sql stable security definer set search_path = public as
$$ select not exists(select 1 from company_members where company_id = c) $$;

create function is_partner_admin(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from partner_members where partner_id = p and user_id = auth.uid() and is_admin) $$;

create function partner_is_empty(p uuid) returns boolean language sql stable security definer set search_path = public as
$$ select not exists(select 1 from partner_members where partner_id = p) $$;

create function has_offer(b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from booking_offers where booking_id = b and driver_id = auth.uid() and status = 'offered') $$;

create function booked_by_my_partner(b uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from bookings bk join partner_members pm on pm.partner_id = bk.partner_id where bk.id = b and pm.user_id = auth.uid()) $$;

create function blocked_in(cid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from conversation_members o join blocks bl on bl.blocker_id = o.user_id and bl.blocked_id = auth.uid() where o.conversation_id = cid) $$;

create function in_conversation(cid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from conversation_members where conversation_id = cid and user_id = auth.uid()) $$;

-- numéro suivant, sans trou ni doublon (verrou de ligne via l'upsert)
create function next_doc_number(c uuid, t doc_type) returns text language plpgsql security definer set search_path = public as $$
declare y int := extract(year from now() at time zone 'Europe/Paris'); n int;
  prefix text := case t when 'bon' then 'BC' when 'devis' then 'D' when 'note' then 'N' when 'facture' then 'F' else 'AV' end;
begin
  insert into sequences (company_id, type, year, last) values (c, t, y, 1)
  on conflict (company_id, type, year) do update set last = sequences.last + 1
  returning last into n;
  return format('%s-%s-%s', prefix, y, lpad(n::text, 4, '0'));
end $$;

-- copie figée de l'entreprise et du chauffeur pour les documents
create function seller_snapshot(c uuid, d uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', co.name, 'legal_status', co.legal_status, 'siret', co.siret, 'address', co.address,
    'vat_regime', co.vat_regime, 'vat_number', co.vat_number, 'evtc', co.evtc_number,
    'driver', p.first_name || ' ' || p.last_name, 'phone', p.phone, 'email', p.email, 'pro_card', m.pro_card,
    'vehicle', (select v.brand || ' ' || v.model || ' · ' || v.plate from vehicles v where v.driver_id = d limit 1))
  from companies co join company_members m on m.company_id = co.id and m.user_id = d join profiles p on p.id = d
  where co.id = c $$;

-- qui peut écrire à qui : relation obligatoire, jamais de spam
create function can_message(other uuid) returns boolean language sql stable security definer set search_path = public as $$
  select not exists(select 1 from blocks where (blocker_id = other and blocked_id = auth.uid()) or (blocker_id = auth.uid() and blocked_id = other))
  and (
    exists(select 1 from bookings b where (b.client_id = auth.uid() and b.driver_id = other) or (b.client_id = other and b.driver_id = auth.uid()))
    or exists(select 1 from favorites f where (f.client_id = auth.uid() and f.driver_id = other) or (f.client_id = other and f.driver_id = auth.uid()))
    or exists(select 1 from company_members a join company_members b2 on a.company_id = b2.company_id where a.user_id = auth.uid() and b2.user_id = other)
    or exists(select 1 from colleagues c where c.status = 'accepted' and ((c.requester_id = auth.uid() and c.addressee_id = other) or (c.requester_id = other and c.addressee_id = auth.uid())))
    or exists(select 1 from partner_drivers pd join partner_members pm on pm.partner_id = pd.partner_id
              where pd.status = 'accepted' and ((pm.user_id = auth.uid() and pd.driver_id = other) or (pm.user_id = other and pd.driver_id = auth.uid())))
  ) $$;

-- ouvrir (ou retrouver) la conversation à deux
create function start_conversation(other uuid, k conv_kind, b uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if not can_message(other) then raise exception 'Pas de lien avec cette personne'; end if;
  select cm.conversation_id into cid from conversation_members cm
    join conversation_members o on o.conversation_id = cm.conversation_id and o.user_id = other
    join conversations c on c.id = cm.conversation_id and c.kind = k
   where cm.user_id = auth.uid() limit 1;
  if cid is null then
    insert into conversations (kind, booking_id) values (k, b) returning id into cid;
    insert into conversation_members (conversation_id, user_id) values (cid, auth.uid()), (cid, other);
  end if;
  return cid;
end $$;

-- =====================================================================
-- Triggers : documents automatiques et immuabilité
-- =====================================================================
create function on_booking_change() returns trigger language plpgsql security definer set search_path = public as $$
declare doc uuid; amount numeric; always boolean; pro boolean; buyer jsonb; k doc_type;
begin
  if new.status is distinct from old.status then
    insert into booking_events (booking_id, type, data) values (new.id, new.status::text, jsonb_build_object('price', coalesce(new.price_final, new.price_estimate)));
  end if;

  buyer := jsonb_build_object('name', coalesce(new.guest_name, (select trim(first_name || ' ' || last_name) from profiles where id = new.client_id)),
                              'phone', coalesce(new.guest_phone, (select phone from profiles where id = new.client_id)));
  if new.partner_id is not null then
    buyer := (select jsonb_build_object('name', name, 'address', address, 'siret', siret, 'guest', new.guest_name) from partners where id = new.partner_id);
  end if;

  -- bon de commande dès l'acceptation (preuve de réservation préalable)
  if new.status = 'accepted' and old.status = 'pending' then
    new.accepted_at := now();
    insert into documents (company_id, driver_id, type, number, booking_id, partner_id, seller, buyer, total_ttc, service_date)
    values (new.company_id, new.driver_id, 'bon', next_doc_number(new.company_id, 'bon'), new.id, new.partner_id,
            seller_snapshot(new.company_id, new.driver_id),
            buyer || jsonb_build_object('booked_at', new.created_at, 'pickup_at', new.pickup_at, 'from', new.from_address, 'to', new.to_address),
            coalesce(new.price_estimate, 0), (new.pickup_at at time zone 'Europe/Paris')::date);
  end if;

  -- note / facture à la fin de course, avant paiement : dès 25 €, toujours pour un pro, ou si le chauffeur le veut
  if new.status = 'done' and old.status <> 'done' then
    new.done_at := now();
    amount := coalesce(new.price_final, new.price_estimate, 0);
    pro := new.partner_id is not null;
    select notes_always into always from rates where driver_id = new.driver_id;
    if amount > 0 and (amount >= 25 or pro or coalesce(always, false)) then
      -- client pro facturé au mois : on ne crée pas de facture par course
      if not (pro and (select monthly_billing from partners where id = new.partner_id)) then
        k := case when pro then 'facture' else 'note' end;
        insert into documents (company_id, driver_id, type, number, booking_id, partner_id, seller, buyer, service_date,
                               vat_rate, total_ht, total_tva, total_ttc, payment_method, paid_at, status)
        select new.company_id, new.driver_id, k, next_doc_number(new.company_id, k), new.id, new.partner_id,
               seller_snapshot(new.company_id, new.driver_id), buyer, (new.pickup_at at time zone 'Europe/Paris')::date,
               case when co.vat_regime = 'assujetti' then 10 else 0 end,
               case when co.vat_regime = 'assujetti' then round(amount / 1.10, 2) else amount end,
               case when co.vat_regime = 'assujetti' then amount - round(amount / 1.10, 2) else 0 end,
               amount, new.payment_method, case when new.payment_method is not null then now() end,
               case when new.payment_method is not null then 'paid'::doc_status else 'issued'::doc_status end
        from companies co where co.id = new.company_id
        returning id into doc;
        insert into document_lines (document_id, label, unit_price)
        values (doc, format('Transport de personnes le %s : %s → %s', to_char(new.pickup_at at time zone 'Europe/Paris', 'DD/MM/YYYY HH24:MI'), new.from_address, new.to_address), amount);
        insert into notifications (user_id, channel, kind, payload)
        select new.client_id, 'email', 'note_ready', jsonb_build_object('document_id', doc) where new.client_id is not null;
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger booking_change before update on bookings for each row execute function on_booking_change();

-- avant insertion : le chauffeur appartient bien à l'entreprise ; une résa client vise un chauffeur précis
create function check_booking() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.driver_id is not null then
    if new.company_id is null then
      select company_id into new.company_id from company_members where user_id = new.driver_id and active limit 1;
    end if;
    if not exists(select 1 from company_members where company_id = new.company_id and user_id = new.driver_id and active) then
      raise exception 'Ce chauffeur ne fait pas partie de cette entreprise';
    end if;
  elsif new.partner_id is null then
    raise exception 'Une réservation vise un chauffeur';
  end if;
  return new;
end $$;
create trigger booking_check before insert on bookings for each row execute function check_booking();

create function on_booking_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into booking_events (booking_id, type, by_user, data) values (new.id, 'created', new.booked_by, jsonb_build_object('source', new.source));
  return new;
end $$;
create trigger booking_insert after insert on bookings for each row execute function on_booking_insert();

-- une note, une facture ou un avoir émis ne se modifie plus (sauf paiement, envoi, e-facture) et ne se supprime jamais
create function protect_documents() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.type in ('note','facture','avoir','bon') then raise exception 'Document émis : suppression interdite (faire un avoir)'; end if;
    return old;
  end if;
  if old.type in ('note','facture','avoir') and old.status <> 'draft' then
    if (new.number, new.type, new.seller, new.buyer, new.total_ttc, new.total_ht, new.vat_rate, new.issued_at)
       is distinct from (old.number, old.type, old.seller, old.buyer, old.total_ttc, old.total_ht, old.vat_rate, old.issued_at)
    then raise exception 'Document émis : modification interdite (faire un avoir)'; end if;
  end if;
  return new;
end $$;
-- facture du mois pour un hôtel / une entreprise : toutes les courses terminées pas encore facturées
create function bill_partner_month(p uuid, month date) returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c uuid; doc uuid; total numeric; vat vat_regime;
begin
  select company_id into c from company_members where user_id = me and active limit 1;
  if c is null then raise exception 'Pas de compte chauffeur'; end if;
  select coalesce(sum(coalesce(price_final, price_estimate)), 0) into total from bookings
   where partner_id = p and company_id = c and status = 'done' and invoiced_in is null
     and pickup_at >= month and pickup_at < (month + interval '1 month');
  if total = 0 then raise exception 'Aucune course à facturer ce mois-ci'; end if;
  select vat_regime into vat from companies where id = c;
  insert into documents (company_id, driver_id, type, number, partner_id, seller, buyer, service_date, vat_rate, total_ht, total_tva, total_ttc, due_days)
  select c, me, 'facture', next_doc_number(c, 'facture'), p, seller_snapshot(c, me),
         jsonb_build_object('name', name, 'address', address, 'siret', siret), (month + interval '1 month' - interval '1 day')::date,
         case when vat = 'assujetti' then 10 else 0 end,
         case when vat = 'assujetti' then round(total / 1.10, 2) else total end,
         case when vat = 'assujetti' then total - round(total / 1.10, 2) else 0 end, total, 30
  from partners where id = p returning id into doc;
  insert into document_lines (document_id, position, label, unit_price)
  select doc, row_number() over (order by pickup_at),
         format('%s · %s → %s%s', to_char(pickup_at at time zone 'Europe/Paris', 'DD/MM HH24:MI'), from_address, to_address,
                case when guest_name is not null then ' · ' || guest_name || coalesce(' (ch. ' || room || ')', '') else '' end),
         coalesce(price_final, price_estimate)
  from bookings where partner_id = p and company_id = c and status = 'done' and invoiced_in is null
     and pickup_at >= month and pickup_at < (month + interval '1 month');
  update bookings set invoiced_in = doc where partner_id = p and company_id = c and status = 'done' and invoiced_in is null
     and pickup_at >= month and pickup_at < (month + interval '1 month');
  return doc;
end $$;

create trigger documents_protect before update or delete on documents for each row execute function protect_documents();

create function protect_lines() returns trigger language plpgsql as $$
begin
  if exists(select 1 from documents d where d.id = coalesce(old.document_id, new.document_id) and d.type in ('note','facture','avoir') and d.status <> 'draft') then
    raise exception 'Document émis : lignes figées';
  end if;
  return coalesce(new, old);
end $$;
create trigger lines_protect before update or delete on document_lines for each row execute function protect_lines();

-- l'hôtel range et invite ses chauffeurs, mais seul le chauffeur peut accepter
create function protect_partner_driver() returns trigger language plpgsql as $$
begin
  if auth.uid() is distinct from new.driver_id and new.status <> 'pending'
     and (tg_op = 'INSERT' or new.status is distinct from old.status) then
    raise exception 'Seul le chauffeur peut accepter';
  end if;
  return new;
end $$;
create trigger partner_driver_protect before insert or update on partner_drivers for each row execute function protect_partner_driver();

-- offre hôtel acceptée par un chauffeur : il prend la course (le bon de commande suit)
create function on_offer_accepted() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'accepted' and old.status = 'offered' then
    if exists(select 1 from bookings where id = new.booking_id and status <> 'pending') then
      raise exception 'Course déjà prise';
    end if;
    update booking_offers set status = 'expired' where booking_id = new.booking_id and driver_id <> new.driver_id and status in ('waiting','offered');
    update bookings set driver_id = new.driver_id,
           company_id = (select company_id from company_members where user_id = new.driver_id and active limit 1),
           status = 'accepted'
     where id = new.booking_id;
  end if;
  return new;
end $$;
create trigger offer_accepted after update on booking_offers for each row execute function on_offer_accepted();
-- (le passage au chauffeur suivant quand une offre expire : tâche planifiée / Edge Function toutes les minutes)

create function on_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;
create trigger message_insert after insert on messages for each row execute function on_message();

-- profil créé automatiquement à l'inscription (code e-mail ou mot de passe)
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, phone, first_name, last_name, role)
  values (new.id, new.email, new.phone,
          coalesce(new.raw_user_meta_data->>'first_name', ''), coalesce(new.raw_user_meta_data->>'last_name', ''),
          case when new.raw_user_meta_data->>'role' in ('driver','partner') then (new.raw_user_meta_data->>'role')::user_role else 'client' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- =====================================================================
-- RLS : chacun ne voit que ce qui le concerne
-- =====================================================================
alter table profiles enable row level security;
alter table companies enable row level security;
alter table company_members enable row level security;
alter table subscriptions enable row level security;
alter table vehicles enable row level security;
alter table rates enable row level security;
alter table fixed_fares enable row level security;
alter table devices enable row level security;
alter table favorites enable row level security;
alter table colleagues enable row level security;
alter table partners enable row level security;
alter table partner_members enable row level security;
alter table partner_drivers enable row level security;
alter table recurrences enable row level security;
alter table bookings enable row level security;
alter table booking_events enable row level security;
alter table booking_offers enable row level security;
alter table tracked_trips enable row level security;
alter table sequences enable row level security;       -- aucune policy : seulement via next_doc_number
alter table documents enable row level security;
alter table document_lines enable row level security;
alter table expenses enable row level security;
alter table conversations enable row level security;
alter table conversation_members enable row level security;
alter table messages enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table notifications enable row level security;
alter table referrals enable row level security;
alter table audit_log enable row level security;       -- aucune policy : admin via service role

-- profils : soi-même ; les personnes avec qui on a un lien (nom affiché dans les messages)
create policy "profil: moi" on profiles for all using (id = auth.uid()) with check (id = auth.uid() and role <> 'admin');
create policy "profil: mes contacts" on profiles for select using (can_message(id));

-- entreprises / flottes
create policy "entreprise: membres lisent" on companies for select using (is_member(id));
create policy "entreprise: patron modifie" on companies for update using (is_owner(id));
create policy "entreprise: création" on companies for insert with check (auth.uid() is not null);
create policy "membres: même flotte" on company_members for select using (is_member(company_id) or user_id = auth.uid());
create policy "membres: patron gère" on company_members for all using (is_owner(company_id)) with check (is_owner(company_id));
create policy "membres: premier patron" on company_members for insert
  with check (user_id = auth.uid() and role = 'owner' and company_is_empty(company_id));
create policy "membres: ma fiche" on company_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "abonnement: patron lit" on subscriptions for select using (is_owner(company_id));

create policy "véhicules: flotte" on vehicles for select using (is_member(company_id));
create policy "véhicules: patron ou chauffeur attitré" on vehicles for all using (is_owner(company_id) or driver_id = auth.uid()) with check (is_member(company_id));

-- tarifs : publics en lecture (prix estimé), modifiables par le chauffeur ou son patron
create policy "tarifs: lecture" on rates for select using (true);
create policy "tarifs: chauffeur" on rates for all using (driver_id = auth.uid()) with check (driver_id = auth.uid());
create policy "forfaits: lecture" on fixed_fares for select using (true);
create policy "forfaits: chauffeur" on fixed_fares for all using (driver_id = auth.uid()) with check (driver_id = auth.uid());
create policy "écrans: chauffeur" on devices for all using (driver_id = auth.uid()) with check (driver_id = auth.uid());

-- clients
create policy "favoris: client" on favorites for all using (client_id = auth.uid()) with check (client_id = auth.uid());
create policy "favoris: chauffeur voit" on favorites for select using (driver_id = auth.uid());
create policy "collègues: concernés" on colleagues for select using (auth.uid() in (requester_id, addressee_id));
create policy "collègues: demander" on colleagues for insert with check (requester_id = auth.uid() and status = 'pending');
create policy "collègues: répondre" on colleagues for update using (addressee_id = auth.uid()) with check (addressee_id = auth.uid());
create policy "collègues: retirer" on colleagues for delete using (auth.uid() in (requester_id, addressee_id));
create policy "récurrences: client" on recurrences for all using (client_id = auth.uid()) with check (client_id = auth.uid());
create policy "récurrences: chauffeur voit" on recurrences for select using (driver_id = auth.uid());

-- hôtels / entreprises
create policy "partenaire: membres" on partners for select using (is_partner_member(id)
  or exists(select 1 from partner_drivers pd where pd.partner_id = id and pd.driver_id = auth.uid()));
create policy "partenaire: admin modifie" on partners for update using (is_partner_admin(id));
create policy "partenaire: création" on partners for insert with check (auth.uid() is not null);
create policy "partenaire: équipe" on partner_members for select using (is_partner_member(partner_id));
create policy "partenaire: admin gère l'équipe" on partner_members for all using (is_partner_admin(partner_id)) with check (is_partner_admin(partner_id));
create policy "partenaire: premier admin" on partner_members for insert with check (user_id = auth.uid() and is_admin and partner_is_empty(partner_id));
create policy "chauffeurs de l'hôtel: hôtel gère" on partner_drivers for all using (is_partner_member(partner_id)) with check (is_partner_member(partner_id));
create policy "chauffeurs de l'hôtel: chauffeur voit et répond" on partner_drivers for select using (driver_id = auth.uid());
create policy "chauffeurs de l'hôtel: chauffeur accepte" on partner_drivers for update using (driver_id = auth.uid()) with check (driver_id = auth.uid());

-- réservations : le client, le chauffeur, sa flotte, l'hôtel qui a réservé, le chauffeur à qui l'offre est faite
create policy "résa: lecture" on bookings for select using (
  client_id = auth.uid() or driver_id = auth.uid() or is_member(company_id)
  or (partner_id is not null and is_partner_member(partner_id))
  or has_offer(id));
create policy "résa: client crée" on bookings for insert with check (client_id = auth.uid() and status = 'pending' and price_final is null);
create policy "résa: hôtel crée" on bookings for insert with check (partner_id is not null and is_partner_member(partner_id) and status = 'pending');
create policy "résa: chauffeur ou flotte crée" on bookings for insert with check (is_member(company_id));
create policy "résa: chauffeur ou patron fait avancer" on bookings for update using (driver_id = auth.uid() or is_owner(company_id));
create policy "résa: client annule" on bookings for update using (client_id = auth.uid() and status in ('pending','accepted'))
  with check (status = 'cancelled');
create policy "résa: hôtel annule" on bookings for update using (partner_id is not null and is_partner_member(partner_id) and status in ('pending','accepted'))
  with check (status = 'cancelled');

create policy "journal: comme la résa" on booking_events for select using (exists(select 1 from bookings b where b.id = booking_id));
create policy "offres: hôtel et chauffeur" on booking_offers for select using (driver_id = auth.uid() or booked_by_my_partner(booking_id));
create policy "offres: hôtel crée" on booking_offers for insert with check (booked_by_my_partner(booking_id)
  and exists(select 1 from partner_drivers pd join bookings b on b.partner_id = pd.partner_id where b.id = booking_id and pd.driver_id = booking_offers.driver_id and pd.status = 'accepted'));
create policy "offres: chauffeur répond" on booking_offers for update using (driver_id = auth.uid() and status = 'offered')
  with check (status in ('accepted','declined'));
create policy "suivi vol: comme la résa" on tracked_trips for select using (exists(select 1 from bookings b where b.id = booking_id));

-- documents : la flotte ; le client et l'hôtel lisent les leurs ; seuls devis et factures « libres » se créent à la main
create policy "docs: flotte lit" on documents for select using (is_member(company_id));
create policy "docs: client lit" on documents for select using (type in ('note','facture','avoir','devis')
  and exists(select 1 from bookings b where b.id = booking_id and b.client_id = auth.uid()));
create policy "docs: hôtel lit" on documents for select using (partner_id is not null and is_partner_member(partner_id) and type <> 'bon');
create policy "docs: flotte crée devis/facture/avoir" on documents for insert with check (is_member(company_id) and type in ('devis','facture','avoir'));
create policy "docs: flotte met à jour" on documents for update using (is_member(company_id));
create policy "lignes: comme le doc" on document_lines for select using (exists(select 1 from documents d where d.id = document_id));
create policy "lignes: flotte écrit" on document_lines for insert with check (exists(select 1 from documents d where d.id = document_id and is_member(d.company_id)));
create policy "lignes: flotte modifie brouillon" on document_lines for update using (exists(select 1 from documents d where d.id = document_id and is_member(d.company_id)));

create policy "dépenses: flotte lit" on expenses for select using (is_member(company_id) and (driver_id = auth.uid() or is_owner(company_id)));
create policy "dépenses: chauffeur écrit" on expenses for all using (driver_id = auth.uid()) with check (driver_id = auth.uid() and is_member(company_id));

-- messagerie
create policy "conv: membres" on conversations for select using (in_conversation(id));
create policy "conv membres: lecture" on conversation_members for select using (in_conversation(conversation_id));
create policy "conv membres: mon état (lu, muet)" on conversation_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "messages: lire" on messages for select using (in_conversation(conversation_id));
create policy "messages: écrire" on messages for insert with check (
  sender_id = auth.uid() and kind <> 'system' and in_conversation(conversation_id) and not blocked_in(conversation_id));
create policy "blocages: moi" on blocks for all using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
create policy "signalements: créer" on reports for insert with check (reporter_id = auth.uid());

create policy "notifs: moi" on notifications for select using (user_id = auth.uid());
create policy "notifs: marquer lu" on notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "parrainage: moi" on referrals for select using (auth.uid() in (referrer_id, referee_id));
create policy "parrainage: créer mon code" on referrals for insert with check (referrer_id = auth.uid());

-- Realtime : messages, réservations et offres en direct
alter publication supabase_realtime add table messages, bookings, booking_offers, notifications;
