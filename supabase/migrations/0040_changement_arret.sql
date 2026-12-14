-- Demande de modification par le client après réservation (ajout d'arrêt) : en attente de l'accord du chauffeur.
-- {"stops":[{text,lat,lon}], "price":58, "km":29.4, "min":40, "was":25, "at":"..."}
alter table bookings add column if not exists change_request jsonb;
select count(*) filter (where change_request is not null) as demandes from bookings;
