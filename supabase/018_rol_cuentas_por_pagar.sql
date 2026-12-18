-- =====================================================================
-- 018 — Rol "cuentas_por_pagar" y módulo SEVEN EV
-- =====================================================================
-- Requiere: 001, 015, 017. Idempotente.
--
-- El rol cuentas_por_pagar puede gestionar SOLO el módulo SEVEN EV (enlaces y
-- solicitudes de facturación, sus constancias) y los clientes de Cotizaciones
-- (para poder "Pasar a Clientes" y eliminarlos). No ve Bóveda ni módulos de TI.
-- Para asignarlo:
--   update public.profiles set role = 'cuentas_por_pagar' where email = 'persona@treggo.mx';
-- =====================================================================

-- 1. Rol permitido ------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
    add constraint profiles_role_check
    check (role is null or role in ('admin', 'ti', 'rh', 'cuentas_por_pagar'));

-- 2. Facturación SEVEN EV: admin, ti y cuentas_por_pagar -------------------
do $$
declare t text;
begin
    foreach t in array array['billing_links', 'billing_requests'] loop
        execute format('drop policy if exists "%s_ti_admin" on public.%I;', t, t);
        execute format(
            'create policy "%s_ti_admin" on public.%I for all to authenticated
             using (public.current_user_role() in (''admin'', ''ti'', ''cuentas_por_pagar''))
             with check (public.current_user_role() in (''admin'', ''ti'', ''cuentas_por_pagar''));', t, t);
    end loop;
end $$;

drop policy if exists "billing_constancias_ti_admin" on storage.objects;
create policy "billing_constancias_ti_admin" on storage.objects for all to authenticated
    using (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti', 'cuentas_por_pagar'))
    with check (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti', 'cuentas_por_pagar'));

-- 3. Clientes de Cotizaciones: también cuentas_por_pagar ------------------
drop policy if exists "quote_clients_cxp" on public.quote_clients;
create policy "quote_clients_cxp" on public.quote_clients for all to authenticated
    using (public.current_user_role() = 'cuentas_por_pagar')
    with check (public.current_user_role() = 'cuentas_por_pagar');

-- 4. Aviso a cuentas_por_pagar cuando llega una solicitud nueva ----------
-- (admin y ti ya reciben el aviso desde submit_billing_request).
create or replace function public.trg_notify_billing_cxp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if to_regprocedure('public.notify_roles(text[],text,text,text,text)') is not null then
        perform public.notify_roles(array['cuentas_por_pagar'], 'Datos de facturación recibidos',
            NEW.legal_name || ' (' || NEW.rfc || ')', '/seven-ev', 'facturacion_nueva');
    end if;
    return NEW;
end;
$$;

drop trigger if exists billing_notify_cxp_trg on public.billing_requests;
create trigger billing_notify_cxp_trg after insert on public.billing_requests
    for each row execute function public.trg_notify_billing_cxp();
