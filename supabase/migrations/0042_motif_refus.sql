-- motif du refus, transmis au client
alter table bookings add column if not exists refuse_reason text;
