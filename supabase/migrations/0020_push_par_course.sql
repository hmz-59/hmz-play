-- Un même téléphone peut suivre plusieurs courses : un abonnement par (téléphone, course).
alter table push_subscriptions drop constraint if exists push_subscriptions_endpoint_key;
drop index if exists push_subscriptions_endpoint_key;
create unique index if not exists push_sub_endpoint_booking on push_subscriptions (endpoint, booking_id) nulls not distinct;
alter table push_subscriptions add constraint push_sub_endpoint_booking_key unique using index push_sub_endpoint_booking;
