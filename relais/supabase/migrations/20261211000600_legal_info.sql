-- =====================================================================
-- Informations légales affichées sur les pages publiques
-- (conditions d'utilisation, politique de confidentialité).
-- Modifiables par l'administrateur dans /admin/settings.
-- =====================================================================

insert into public.platform_settings (key, value, description) values
  ('legal.operator_name', to_jsonb('MonColis Express'::text), 'Nom de l''exploitant affiché dans les pages légales'),
  ('legal.contact_email', to_jsonb(''::text), 'E-mail de contact affiché dans les pages légales'),
  ('legal.contact_phone', to_jsonb(''::text), 'Téléphone ou WhatsApp de contact affiché dans les pages légales'),
  ('legal.city', to_jsonb('Yaoundé, Cameroun'::text), 'Ville de l''exploitant affichée dans les pages légales')
on conflict (key) do nothing;

-- Lecture publique de ces seules valeurs (les autres paramètres restent privés).
create or replace function public.get_legal_info()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(replace(key, 'legal.', ''), value), '{}'::jsonb)
  from public.platform_settings
  where key like 'legal.%'
$$;

revoke all on function public.get_legal_info() from public;
grant execute on function public.get_legal_info() to anon, authenticated;
