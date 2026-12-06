-- Comptes inactifs depuis 3 ans : on efface les données personnelles (promis dans la politique de confidentialité).
-- Les bons et factures déjà émis restent (obligation de conservation comptable de 10 ans) : ils gardent leur copie figée.
create or replace function inactive_accounts() returns table (id uuid, paths text[])
language sql security definer set search_path = public, auth as $$
  select u.id, coalesce((select array_agg(d.path) from driver_documents d where d.driver_id = u.id), '{}')
  from auth.users u
  where coalesce(u.last_sign_in_at, u.created_at) < now() - interval '3 years'
    and u.email not like 'supprime-%'
  limit 200;
$$;

create or replace function anonymize_account(u uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  update profiles set first_name = 'Compte', last_name = 'supprimé', phone = null, email = null, avatar_path = null where id = u;
  delete from push_subscriptions where user_id = u;
  delete from driver_documents where driver_id = u;
  update auth.users set email = 'supprime-' || u || '@invalid.local', phone = null, raw_user_meta_data = '{}'::jsonb,
    encrypted_password = '', banned_until = '2999-01-01' where id = u;
end $$;

-- Clients sans compte (hôtels, QR) : nom, téléphone et e-mail effacés des courses de plus de 3 ans.
create or replace function purge_old_guests() returns int
language sql security definer set search_path = public as $$
  with x as (
    update bookings set guest_name = null, guest_phone = null, guest_email = null
    where pickup_at < now() - interval '3 years' and (guest_name is not null or guest_phone is not null or guest_email is not null)
    returning 1)
  select count(*)::int from x;
$$;

revoke all on function inactive_accounts() from public, anon, authenticated;
revoke all on function anonymize_account(uuid) from public, anon, authenticated;
revoke all on function purge_old_guests() from public, anon, authenticated;
