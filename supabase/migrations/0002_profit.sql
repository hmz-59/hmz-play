-- Durée du trajet et rentabilité affichées au chauffeur avant d'accepter.
-- Réglages du chauffeur : coût au km (carburant/recharge + usure), objectif horaire, compter le retour à vide ou non.
alter table rates
  add column cost_per_km   numeric(5,2) not null default 0.15,
  add column target_hourly numeric(6,2) not null default 30,
  add column count_return  boolean not null default false;

-- calculés à la demande (itinéraire) : approche = de la position du chauffeur au client
alter table bookings
  add column duration_min  int,
  add column approach_km   numeric(7,2),
  add column approach_min  int;

-- { minutes, km, revenue, costs, net, hourly, verdict: rentable | moyen | peu_rentable }
create function booking_profit(b bookings) returns jsonb language sql stable security definer set search_path = public as $$
  with r as (select coalesce(cost_per_km, 0.15) cpk, coalesce(target_hourly, 30) target, coalesce(count_return, false) ret
             from rates where driver_id = coalesce(b.driver_id, auth.uid())),
  x as (
    select coalesce(b.price_final, b.price_estimate, 0) as revenue,
           coalesce(b.distance_km, 0) + coalesce(b.approach_km, 0) + case when (select ret from r) then coalesce(b.distance_km, 0) else 0 end as km,
           greatest(1, coalesce(b.duration_min, 0) + coalesce(b.approach_min, 0) + case when (select ret from r) then coalesce(b.duration_min, 0) else 0 end) as minutes
  ),
  y as (select x.*, round(x.km * coalesce((select cpk from r), 0.15), 2) as costs from x)
  select jsonb_build_object(
    'minutes', minutes, 'km', km, 'revenue', revenue, 'costs', costs, 'net', revenue - costs,
    'hourly', round((revenue - costs) / minutes * 60),
    'verdict', case when (revenue - costs) / minutes * 60 >= coalesce((select target from r), 30) then 'rentable'
                    when (revenue - costs) / minutes * 60 >= 0.7 * coalesce((select target from r), 30) then 'moyen'
                    else 'peu_rentable' end)
  from y $$;
