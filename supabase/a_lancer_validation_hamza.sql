-- À coller dans l'éditeur SQL de TON projet Supabase HMZ Drive, puis « Run ».
-- Valide le compte chauffeur de Hamza (page /r/hamza) : sa page de réservation s'ouvre aussitôt.
insert into driver_verification (driver_id, status, verified_at, note)
select user_id, 'verified', now(), 'Validé par l''administrateur (compte du fondateur)'
from company_members where slug = 'hamza'
on conflict (driver_id) do update set status = 'verified', verified_at = now(), note = excluded.note, updated_at = now();

-- Contrôle : doit afficher « verified »
select m.slug, v.status, v.verified_at
from company_members m join driver_verification v on v.driver_id = m.user_id
where m.slug = 'hamza';
