-- Audit sécurité (11 déc. 2026) : fermer les accès directs à la base qui ne passent pas par l'appli.

-- 1. Fonctions : plus aucune exécution par défaut pour les visiteurs anonymes ni pour « public ».
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function launch_seats_left() to anon, authenticated;

-- Fonctions réservées au serveur : retirées aussi aux comptes connectés.
do $$
declare f text;
begin
  foreach f in array array[
    'security_cleanup()', 'advance_offers()', 'offer_network(uuid)', 'rides_received(uuid)', 'partner_rides_sent(uuid[])',
    'duplicate_of(uuid)', 'phone_taken(text)', 'identity_conflict(uuid, uuid, text, text, text, text)', 'link_device(text, uuid)',
    'touch_session(uuid, text, text)', 'rate_hit(text, int, int)', 'apply_referral(uuid, text)', 'ride_receipt(uuid)',
    'inactive_accounts()', 'anonymize_account(uuid)', 'purge_old_guests()', 'purge_old_requests()', 'guide_hit(uuid[], boolean)',
    'concierge_link(uuid)', 'concierge_direct(uuid, numeric)', 'concierge_add(uuid, int, int, int, numeric, int, int)',
    'bill_partner_month_for(uuid, uuid, date)']
  loop
    begin
      execute format('revoke all on function public.%s from public, anon, authenticated', f);
      execute format('grant execute on function public.%s to service_role', f);
    exception when undefined_function then null;
    end;
  end loop;
end $$;

-- 2. Numérotation des documents : un compte ne peut faire avancer que la numérotation de SA société
--    (sinon trous dans la numérotation légale des factures d'un autre chauffeur).
create or replace function next_doc_number(c uuid, t doc_type) returns text language plpgsql security definer set search_path = public as $$
declare y int := extract(year from now() at time zone 'Europe/Paris'); n int;
  prefix text := case t when 'bon' then 'BC' when 'devis' then 'D' when 'note' then 'N' when 'facture' then 'F' else 'AV' end;
begin
  -- appel direct par un utilisateur : seulement sa société ; les automatismes internes (déclencheurs) restent autorisés
  if auth.uid() is not null and pg_trigger_depth() = 0 and not is_member(c) then raise exception 'Accès refusé'; end if;
  insert into sequences (company_id, type, year, last) values (c, t, y, 1)
  on conflict (company_id, type, year) do update set last = sequences.last + 1
  returning last into n;
  return format('%s-%s-%s', prefix, y, lpad(n::text, 4, '0'));
end $$;

-- 3. Identité vendeur (SIRET, téléphone, carte pro) : seulement pour sa propre société.
create or replace function seller_snapshot(c uuid, d uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', co.kind, 'name', co.name, 'legal_status', co.legal_status, 'siret', co.siret, 'address', co.address,
    'vat_regime', co.vat_regime, 'vat_number', co.vat_number, 'evtc', co.evtc_number,
    'ads', co.ads_number, 'ads_commune', co.ads_commune, 'claim_address', co.claim_address,
    'driver', p.first_name || ' ' || p.last_name, 'phone', p.phone, 'email', p.email, 'pro_card', m.pro_card,
    'vehicle', (select v.brand || ' ' || v.model || ' · ' || v.plate from vehicles v where v.driver_id = d limit 1),
    'plate', (select v.plate from vehicles v where v.driver_id = d limit 1))
  from companies co join company_members m on m.company_id = co.id and m.user_id = d join profiles p on p.id = d
  where co.id = c and (auth.uid() is null or pg_trigger_depth() > 0 or (auth.uid() = d and is_member(c))) $$;

-- 4. Tarifs : plus lisibles par n'importe qui (coût au km, objectif horaire, remises = données privées).
--    Les pages publiques les lisent côté serveur ; chaque chauffeur ne lit que les siens.
drop policy if exists "tarifs: lecture" on rates;
drop policy if exists "forfaits: lecture" on fixed_fares;
revoke select on public.rates, public.fixed_fares from anon;

-- 5. Code de liaison de la voiture : 128 bits au lieu de 32 (impossible à deviner).
alter table devices alter column link_code set default upper(encode(gen_random_bytes(16), 'hex'));
update devices set link_code = upper(encode(gen_random_bytes(16), 'hex')) where length(link_code) < 32;

-- 6. Identité, vérification, abonnement, sécurité : modifiables UNIQUEMENT par le serveur de l'appli
--    (qui contrôle chaque changement : re-vérification, doublons, alertes). Un utilisateur qui
--    s'adresserait directement à la base avec sa propre session ne peut plus rien y écrire.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'companies', 'company_members', 'vehicles', 'driver_verification', 'driver_documents',
    'subscriptions', 'billing_settings', 'partners', 'partner_members', 'fraud_events', 'device_links', 'driver_sessions',
    'security_events', 'rate_limits', 'app_secrets', 'devices', 'car_pairings']
  loop
    begin
      execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    exception when undefined_table then null;
    end;
  end loop;
end $$;

-- Contrôle : fonctions « security definer » encore exécutables par anon (doit être vide sauf launch_seats_left).
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute');
