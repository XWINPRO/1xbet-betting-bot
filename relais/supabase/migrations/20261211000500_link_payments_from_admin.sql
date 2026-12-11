-- =====================================================================
-- Relier le serveur à la base pour le paiement en ligne, depuis
-- l'administration, sans que personne ne manipule de secret.
--
-- Le serveur calcule lui-même l'empreinte (SHA-256) de son secret et
-- l'enregistre par cette fonction, appelée avec la session d'un
-- administrateur de la plateforme. Le secret ne quitte jamais le serveur.
-- =====================================================================

create or replace function public.admin_register_payments_secret(p_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid_input';
  end if;
  insert into public.server_secrets (name, secret_hash, created_at)
  values ('payments', p_hash, now())
  on conflict (name) do update set secret_hash = excluded.secret_hash, created_at = now();
  perform public.log_activity('admin.payments_linked', null, 'setting', 'payments', '{}'::jsonb);
end $$;

revoke all on function public.admin_register_payments_secret(text) from public, anon;
grant execute on function public.admin_register_payments_secret(text) to authenticated;

-- Indique si le secret présenté par le serveur est bien celui enregistré.
create or replace function public.server_payments_ready(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public._server_secret_ok('payments', p_secret)
$$;

revoke all on function public.server_payments_ready(text) from public;
grant execute on function public.server_payments_ready(text) to anon, authenticated;
