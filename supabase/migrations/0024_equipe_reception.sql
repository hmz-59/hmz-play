-- Plusieurs comptes de réception par établissement : lien d'équipe à partager.
alter table partners add column if not exists staff_code text;
update partners set staff_code = upper(substr(md5(random()::text || id::text), 1, 8)) where staff_code is null;
alter table partners alter column staff_code set default upper(substr(md5(random()::text), 1, 8));
create unique index if not exists partners_staff_code on partners (staff_code);
