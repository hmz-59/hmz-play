-- Toutes les 5 minutes, Supabase appelle l'appli : rappels, alertes de demande, retards de vols, offres d'hôtels.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('hmz-tick', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://hmz-pro-beta.vercel.app/api/cron/tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-tick-key', (select value from public.app_secrets where key = 'tick')),
    body := '{}'::jsonb)
$$);
