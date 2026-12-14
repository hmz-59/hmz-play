-- Arrêts intermédiaires d'une course (adresse + position), dans l'ordre du trajet.
alter table bookings add column if not exists stops jsonb not null default '[]'::jsonb;
select count(*) as courses, bool_and(jsonb_typeof(stops) = 'array') as ok from bookings;
