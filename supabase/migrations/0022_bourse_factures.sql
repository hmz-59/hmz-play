-- 1. Bourse entre collègues : une course proposée à tous mes collègues, le premier qui la prend l'a.
create table if not exists ride_swaps (
  booking_id  uuid primary key references bookings on delete cascade,
  from_driver uuid not null references profiles on delete cascade,
  taken_by    uuid references profiles on delete set null,
  created_at  timestamptz not null default now()
);
alter table ride_swaps enable row level security;   -- uniquement via le serveur

-- 2. Bon de commande : le téléphone du client y figure toujours (mention obligatoire du justificatif de réservation)
create or replace function on_booking_change() returns trigger language plpgsql security definer set search_path = public as $$
declare doc uuid; amount numeric; always boolean; pro boolean; buyer jsonb; k doc_type;
begin
  if new.status is distinct from old.status then
    insert into booking_events (booking_id, type, data) values (new.id, new.status::text, jsonb_build_object('price', coalesce(new.price_final, new.price_estimate)));
  end if;

  buyer := jsonb_build_object('name', coalesce(new.guest_name, (select trim(first_name || ' ' || last_name) from profiles where id = new.client_id)),
                              'phone', coalesce(new.guest_phone, (select phone from profiles where id = new.client_id)));
  pro := new.partner_id is not null and coalesce(new.pay_mode, 'driver') <> 'driver';   -- c'est l'établissement qui paie
  if pro then
    buyer := (select jsonb_build_object('name', name, 'address', address, 'siret', siret, 'guest', new.guest_name) from partners where id = new.partner_id);
  end if;
  -- justificatif de réservation préalable : nom ET téléphone du client obligatoires
  if new.guest_phone is not null then buyer := buyer || jsonb_build_object('phone', new.guest_phone); end if;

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
    select notes_always into always from rates where driver_id = new.driver_id;
    if amount > 0 and (amount >= 25 or pro or coalesce(always, false)) then
      -- client pro facturé au mois : on ne crée pas de facture par course
      if not (pro and (select monthly_billing from partners where id = new.partner_id)) then
        k := case when pro then 'facture' else 'note' end;
        insert into documents (company_id, driver_id, type, number, booking_id, partner_id, seller, buyer, service_date,
                               vat_rate, total_ht, total_tva, total_ttc, payment_method, paid_at, status)
        select new.company_id, new.driver_id, k, next_doc_number(new.company_id, k), new.id, case when pro then new.partner_id end,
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

-- 3. Facture du mois créée automatiquement le 1er (courses payées par l'établissement uniquement)
create or replace function bill_partner_month_for(drv uuid, p uuid, month date) returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := drv; c uuid; doc uuid; total numeric; vat vat_regime;
begin
  select company_id into c from company_members where user_id = me and active limit 1;
  if c is null then raise exception 'Pas de compte chauffeur'; end if;
  select coalesce(sum(coalesce(price_final, price_estimate)), 0) into total from bookings
   where partner_id = p and company_id = c and status = 'done' and invoiced_in is null and pay_mode <> 'driver'
     and pickup_at >= month and pickup_at < (month + interval '1 month');
  if total = 0 then return null; end if;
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
                case when guest_name is not null then ' · ' || guest_name || coalesce(' (' || room || ')', '') else '' end),
         coalesce(price_final, price_estimate)
  from bookings where partner_id = p and company_id = c and status = 'done' and invoiced_in is null and pay_mode <> 'driver'
     and pickup_at >= month and pickup_at < (month + interval '1 month');
  update bookings set invoiced_in = doc where partner_id = p and company_id = c and status = 'done' and invoiced_in is null and pay_mode <> 'driver'
     and pickup_at >= month and pickup_at < (month + interval '1 month');
  return doc;
end $$;
revoke all on function bill_partner_month_for(uuid, uuid, date) from public, anon, authenticated;
grant execute on function bill_partner_month_for(uuid, uuid, date) to service_role;
