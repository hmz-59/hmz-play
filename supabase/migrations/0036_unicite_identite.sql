-- Unicité gravée dans la base : même en contournant l'appli, impossible d'avoir deux comptes chauffeur
-- avec le même téléphone, le même SIRET, le même registre VTC ou la même carte professionnelle.
create or replace function public.norm_phone(t text) returns text language sql immutable as $$
  select case when length(public.norm_digits(t)) >= 9 then right(public.norm_digits(t), 9) end $$;
create unique index if not exists uniq_driver_phone on profiles (norm_phone(phone)) where role = 'driver' and norm_phone(phone) is not null;
create unique index if not exists uniq_company_siret on companies (norm_digits(siret)) where norm_digits(siret) is not null;
create unique index if not exists uniq_company_evtc on companies (norm_code(evtc_number)) where norm_code(evtc_number) is not null;
create unique index if not exists uniq_member_card on company_members (norm_code(pro_card)) where norm_code(pro_card) is not null;
