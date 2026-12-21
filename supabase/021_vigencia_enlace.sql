-- =====================================================================
-- 021 — La consulta pública del enlace devuelve también su vigencia
-- =====================================================================
-- Requiere: 017. Idempotente. Solo agrega "expires_at" a la respuesta de
-- get_billing_link para que el formulario muestre hasta cuándo es válido.
-- =====================================================================

create or replace function public.get_billing_link(p_token text)
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare l public.billing_links;
begin
    select * into l from public.billing_links where token = p_token;
    if not found then return jsonb_build_object('status', 'invalid'); end if;
    if l.status = 'revoked' then return jsonb_build_object('status', 'revoked'); end if;
    if l.status = 'submitted' then return jsonb_build_object('status', 'used'); end if;
    if l.expires_at < now() then
        return jsonb_build_object('status', 'expired', 'expires_at', l.expires_at);
    end if;
    return jsonb_build_object('status', 'ok', 'client_label', l.client_label, 'expires_at', l.expires_at);
end;
$$;

revoke all on function public.get_billing_link(text) from public;
grant execute on function public.get_billing_link(text) to anon, authenticated;
