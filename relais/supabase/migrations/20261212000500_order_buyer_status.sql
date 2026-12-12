-- La page de suivi demande si ce navigateur est bien celui du client qui a
-- payé, pour n'afficher « J'ai bien reçu » et « Signaler un problème » qu'à lui.
create or replace function public.order_buyer_status(p_token text, p_key text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
begin
  if p_token is null or char_length(p_token) <> 32 then return false; end if;
  select * into o from public.orders where tracking_token = p_token;
  if not found then return false; end if;
  return public._is_order_buyer(o.id, o.store_id, p_key);
end $$;

revoke all on function public.order_buyer_status(text, text) from public;
grant execute on function public.order_buyer_status(text, text) to anon, authenticated;
