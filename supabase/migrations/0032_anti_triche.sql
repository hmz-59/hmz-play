-- Anti-triche sur les courses gratuites (10 courses reçues avant de payer).
-- Une course compte dès qu'elle a été acceptée et que son heure est passée, même si le chauffeur
-- ne la marque jamais « terminée » ou l'annule après coup. Les champs qui servent au comptage
-- ne peuvent plus être modifiés par le chauffeur.

alter table bookings add column if not exists accepted_at timestamptz;
alter table bookings add column if not exists cancelled_at timestamptz;

-- courses déjà acceptées : on date l'acceptation à la création
update bookings set accepted_at = coalesce(accepted_at, created_at)
 where status in ('accepted', 'enroute', 'arrived', 'done') and accepted_at is null;

create or replace function booking_anticheat() returns trigger language plpgsql as $$
begin
  -- l'origine de la course (QR, NFC, lien, établissement…) ne change jamais
  new.source := old.source;
  -- une course terminée reste terminée (on peut encore corriger le prix ou le paiement)
  if old.status = 'done' and new.status is distinct from 'done' then new.status := 'done'; end if;
  -- date d'acceptation : posée une seule fois, jamais effacée
  new.accepted_at := coalesce(old.accepted_at, case when new.status in ('accepted', 'enroute', 'arrived', 'done') then now() end);
  -- date d'annulation : posée au moment de l'annulation, jamais modifiée ensuite
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then new.cancelled_at := now();
  else new.cancelled_at := old.cancelled_at; end if;
  return new;
end $$;
drop trigger if exists booking_anticheat on bookings;
create trigger booking_anticheat before update on bookings for each row execute function booking_anticheat();

-- Courses reçues par l'appli : acceptées, puis terminées, ou dont l'heure est passée depuis 3 h
-- sans annulation avant l'heure de prise en charge. Les courses saisies à la main par le chauffeur ne comptent pas.
create or replace function rides_received(c uuid) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from bookings
   where company_id = c and source <> 'driver' and accepted_at is not null
     and (status = 'done'
          or (pickup_at < now() - interval '3 hours'
              and (status <> 'cancelled' or cancelled_at >= pickup_at - interval '15 minutes')));
$$;
revoke all on function rides_received(uuid) from public, anon, authenticated;
grant execute on function rides_received(uuid) to service_role;

-- Limite dans le temps, à activer plus tard depuis l'admin (vide = pas de limite)
alter table billing_settings add column if not exists free_days int check (free_days is null or free_days between 1 and 365);

-- Comptes en double : même SIRET, même n° de registre VTC, même carte pro ou même téléphone qu'un compte plus ancien.
-- Un tel compte n'a pas de courses gratuites (l'admin peut lever le blocage en l'offrant à vie).
create or replace function duplicate_of(c uuid) returns uuid language sql stable security definer set search_path = public as $$
  with me as (
    select co.id, co.created_at,
           nullif(regexp_replace(coalesce(co.siret, ''), '\D', '', 'g'), '') as siret,
           nullif(upper(regexp_replace(coalesce(co.evtc_number, ''), '\s', '', 'g')), '') as evtc,
           (select nullif(upper(regexp_replace(coalesce(m.pro_card, ''), '\s', '', 'g')), '') from company_members m where m.company_id = co.id and m.role = 'owner' limit 1) as card,
           (select nullif(right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9), '') from company_members m join profiles p on p.id = m.user_id where m.company_id = co.id and m.role = 'owner' limit 1) as phone
      from companies co where co.id = c
  )
  select o.id from me, companies o
   left join company_members om on om.company_id = o.id and om.role = 'owner'
   left join profiles op on op.id = om.user_id
   where o.id <> me.id and o.created_at < me.created_at
     and ((me.siret is not null and regexp_replace(coalesce(o.siret, ''), '\D', '', 'g') = me.siret)
       or (me.evtc is not null and upper(regexp_replace(coalesce(o.evtc_number, ''), '\s', '', 'g')) = me.evtc)
       or (me.card is not null and upper(regexp_replace(coalesce(om.pro_card, ''), '\s', '', 'g')) = me.card)
       or (me.phone is not null and length(me.phone) = 9 and right(regexp_replace(coalesce(op.phone, ''), '\D', '', 'g'), 9) = me.phone))
   order by o.created_at limit 1;
$$;
revoke all on function duplicate_of(uuid) from public, anon, authenticated;
grant execute on function duplicate_of(uuid) to service_role;
