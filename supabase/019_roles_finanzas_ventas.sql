-- =====================================================================
-- 019 — Roles "finanzas" y "ejecutivo_ventas" (reemplazan a cuentas_por_pagar)
-- =====================================================================
-- Requiere: 016, 017, 018. Idempotente.
--
-- finanzas y ejecutivo_ventas pueden usar SOLO el módulo SEVEN EV (enlaces y
-- solicitudes de facturación, constancias) y los clientes de Cotizaciones
-- (para "Pasar a Clientes" y eliminarlos). Ven el resto del menú bloqueado.
-- Asignar:
--   update public.profiles set role = 'finanzas'         where email = '...';
--   update public.profiles set role = 'ejecutivo_ventas' where email = '...';
-- =====================================================================

-- 1. Roles permitidos (las cuentas con el rol anterior pasan a finanzas) ---
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'finanzas' where role = 'cuentas_por_pagar';
alter table public.profiles
    add constraint profiles_role_check
    check (role is null or role in ('admin', 'ti', 'rh', 'finanzas', 'ejecutivo_ventas'));

-- 2. Facturación SEVEN EV -------------------------------------------------
do $$
declare t text;
begin
    foreach t in array array['billing_links', 'billing_requests'] loop
        execute format('drop policy if exists "%s_ti_admin" on public.%I;', t, t);
        execute format(
            'create policy "%s_ti_admin" on public.%I for all to authenticated
             using (public.current_user_role() in (''admin'', ''ti'', ''finanzas'', ''ejecutivo_ventas''))
             with check (public.current_user_role() in (''admin'', ''ti'', ''finanzas'', ''ejecutivo_ventas''));', t, t);
    end loop;
end $$;

drop policy if exists "billing_constancias_ti_admin" on storage.objects;
create policy "billing_constancias_ti_admin" on storage.objects for all to authenticated
    using (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti', 'finanzas', 'ejecutivo_ventas'))
    with check (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti', 'finanzas', 'ejecutivo_ventas'));

-- 3. Clientes de Cotizaciones ---------------------------------------------
drop policy if exists "quote_clients_cxp" on public.quote_clients;
drop policy if exists "quote_clients_sevenev" on public.quote_clients;
create policy "quote_clients_sevenev" on public.quote_clients for all to authenticated
    using (public.current_user_role() in ('finanzas', 'ejecutivo_ventas'))
    with check (public.current_user_role() in ('finanzas', 'ejecutivo_ventas'));

-- 4. Aviso a finanzas cuando llega una solicitud nueva --------------------
create or replace function public.trg_notify_billing_cxp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if to_regprocedure('public.notify_roles(text[],text,text,text,text)') is not null then
        perform public.notify_roles(array['finanzas'], 'Datos de facturación recibidos',
            NEW.legal_name || ' (' || NEW.rfc || ')', '/seven-ev', 'facturacion_nueva');
    end if;
    return NEW;
end;
$$;
