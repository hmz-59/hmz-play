-- Traduction automatique des messages, bonnes adresses des chauffeurs.
alter table booking_messages add column if not exists translated text;
alter table bookings add column if not exists client_lang text;
alter table partners add column if not exists guide_on boolean not null default true;
alter table partners add column if not exists guide_blurb text;

-- Visiteurs envoyés aux établissements par les bonnes adresses : vues de la fiche et clics (itinéraire, appel).
create table if not exists guide_stats (
  partner_id uuid not null references partners on delete cascade,
  month text not null,
  views int not null default 0,
  clicks int not null default 0,
  primary key (partner_id, month)
);
alter table guide_stats enable row level security;

create or replace function guide_hit(p uuid[], is_click boolean) returns void
language sql security definer set search_path = public as $$
  insert into guide_stats (partner_id, month, views, clicks)
  select x, to_char(now() at time zone 'Europe/Paris', 'YYYY-MM'), case when is_click then 0 else 1 end, case when is_click then 1 else 0 end
  from unnest(p) x
  on conflict (partner_id, month) do update set
    views = guide_stats.views + excluded.views, clicks = guide_stats.clicks + excluded.clicks;
$$;
revoke all on function guide_hit(uuid[], boolean) from public, anon, authenticated;
