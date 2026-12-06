-- Ménage quotidien : journaux de sécurité 90 jours, anti-doublons de notifications 60 jours.
create or replace function security_cleanup() returns void language sql security definer set search_path = public as $$
  delete from rate_limits where window_start < now() - interval '1 day';
  delete from security_events where at < now() - interval '90 days';
  delete from alert_log where sent_at < now() - interval '60 days';
$$;
