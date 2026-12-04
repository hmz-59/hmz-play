-- Taxi ou VTC : pas les mêmes règles.
--  * taxi : tarif préfectoral (taximètre), n° d'autorisation de stationnement (ADS) et commune de rattachement,
--    adresse de réclamation et immatriculation sur la note ;
--  * VTC : prix libre fixé à la réservation, n° au registre VTC.
-- Les deux : justificatif de réservation préalable (bon), note dès 25 € avec heures de début et de fin.
alter table companies add column ads_number text, add column ads_commune text, add column claim_address text;
alter table bookings add column arrived_at timestamptz;

create or replace function seller_snapshot(c uuid, d uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', co.kind, 'name', co.name, 'legal_status', co.legal_status, 'siret', co.siret, 'address', co.address,
    'vat_regime', co.vat_regime, 'vat_number', co.vat_number, 'evtc', co.evtc_number,
    'ads', co.ads_number, 'ads_commune', co.ads_commune, 'claim_address', co.claim_address,
    'driver', p.first_name || ' ' || p.last_name, 'phone', p.phone, 'email', p.email, 'pro_card', m.pro_card,
    'vehicle', (select v.brand || ' ' || v.model || ' · ' || v.plate from vehicles v where v.driver_id = d limit 1),
    'plate', (select v.plate from vehicles v where v.driver_id = d limit 1))
  from companies co join company_members m on m.company_id = co.id and m.user_id = d join profiles p on p.id = d
  where co.id = c $$;

create or replace function on_booking_change() returns trigger language plpgsql security definer set search_path = public as $$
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

  -- heure de début réelle de la course (client à bord), pour la note
  if new.status = 'arrived' and old.status <> 'arrived' then new.arrived_at := now(); end if;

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
        values (doc, format('Transport de personnes le %s, de %s à %s : %s → %s',
          to_char(coalesce(new.arrived_at, new.pickup_at) at time zone 'Europe/Paris', 'DD/MM/YYYY'),
          to_char(coalesce(new.arrived_at, new.pickup_at) at time zone 'Europe/Paris', 'HH24:MI'),
          to_char(now() at time zone 'Europe/Paris', 'HH24:MI'), new.from_address, new.to_address), amount);
        insert into notifications (user_id, channel, kind, payload)
        select new.client_id, 'email', 'note_ready', jsonb_build_object('document_id', doc) where new.client_id is not null;
      end if;
    end if;
  end if;
  return new;
end $$;
