-- Correctif : dans la vérification anti-doublon, « phone » et « siret » désignaient la colonne de la table
-- au lieu du numéro saisi : n'importe quel autre compte avec un téléphone (ou un SIRET) bloquait l'enregistrement.
create or replace function identity_conflict(u uuid, c uuid, siret text, evtc text, card text, phone text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when norm_digits(identity_conflict.siret) is not null and exists (select 1 from companies o where o.id <> identity_conflict.c and norm_digits(o.siret) = norm_digits(identity_conflict.siret)) then 'siret'
    when norm_code(identity_conflict.evtc) is not null and exists (select 1 from companies o where o.id <> identity_conflict.c and norm_code(o.evtc_number) = norm_code(identity_conflict.evtc)) then 'evtc'
    when norm_code(identity_conflict.card) is not null and exists (select 1 from company_members m where m.user_id <> identity_conflict.u and norm_code(m.pro_card) = norm_code(identity_conflict.card)) then 'card'
    when norm_phone(identity_conflict.phone) is not null and exists (select 1 from profiles p where p.id <> identity_conflict.u and norm_phone(p.phone) = norm_phone(identity_conflict.phone)) then 'phone'
  end;
$$;
revoke all on function identity_conflict(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function identity_conflict(uuid, uuid, text, text, text, text) to service_role;

create or replace function phone_taken(phone text) returns boolean language sql stable security definer set search_path = public as $$
  select norm_phone(phone_taken.phone) is not null and exists (select 1 from profiles p where norm_phone(p.phone) = norm_phone(phone_taken.phone));
$$;
revoke all on function phone_taken(text) from public, anon, authenticated;
grant execute on function phone_taken(text) to service_role;

-- contrôle : doit renvoyer une ligne vide (aucun conflit pour le chauffeur avec son propre numéro)
select identity_conflict('c8d9b21f-b472-4024-a3ab-3385941a3981', (select company_id from company_members where user_id = 'c8d9b21f-b472-4024-a3ab-3385941a3981' limit 1), null, null, null, '0626967239') as conflit;
