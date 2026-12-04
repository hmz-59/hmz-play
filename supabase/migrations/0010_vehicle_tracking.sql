-- Suivi du véhicule (outil de travail du chauffeur) + invitations des chauffeurs par les hôtels.

-- compteur de référence, conso, échéances administratives (une ligne par chauffeur)
create table car_tracking (
  driver_id       uuid primary key references profiles on delete cascade,
  odometer        int,                 -- km au compteur relevés par le chauffeur…
  odometer_on     date,                -- …à cette date ; ensuite on ajoute les km comptés par la voiture
  fuel_l100       numeric(4,1),        -- conso moyenne (L/100 ou kWh/100)
  insurance_until date,
  ct_until        date,                -- contrôle technique
  updated_at      timestamptz not null default now()
);

-- km et temps de conduite par jour (comptés par l'appli de la voiture, corrigeables à la main)
create table vehicle_days (
  driver_id  uuid references profiles on delete cascade,
  day        date,
  km         numeric(7,1) not null default 0,
  drive_min  int not null default 0,
  manual_km  numeric(7,1),
  primary key (driver_id, day)
);

-- entretiens : vidange, pneus, freins, distribution… avec rappel au km ou au mois
create table maintenance (
  id           uuid primary key default gen_random_uuid(),
  driver_id    uuid not null references profiles on delete cascade,
  label        text not null,
  every_km     int,
  every_months int,
  last_km      int,
  last_on      date,
  created_at   timestamptz not null default now()
);

alter table car_tracking enable row level security;
alter table vehicle_days enable row level security;
alter table maintenance  enable row level security;
create policy own on car_tracking for all using (driver_id = auth.uid()) with check (driver_id = auth.uid());
create policy own on vehicle_days for all using (driver_id = auth.uid()) with check (driver_id = auth.uid());
create policy own on maintenance  for all using (driver_id = auth.uid()) with check (driver_id = auth.uid());
grant select, insert, update, delete on car_tracking, vehicle_days, maintenance to authenticated;
grant all on car_tracking, vehicle_days, maintenance to service_role;

-- lien d'invitation : l'hôtel le partage à ses chauffeurs, ils s'inscrivent et sont reliés à l'hôtel
alter table partners add column invite_code text unique default upper(substr(md5(random()::text), 1, 6));
update partners set invite_code = upper(substr(md5(random()::text || id::text), 1, 6)) where invite_code is null;
alter table partner_drivers add column via_invite boolean not null default false;
