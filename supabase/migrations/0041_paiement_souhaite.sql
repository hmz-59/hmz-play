-- moyen de paiement choisi par le client à la réservation (TPE à bord ou espèces)
alter table bookings add column if not exists pay_wish text check (pay_wish in ('card', 'cash'));
