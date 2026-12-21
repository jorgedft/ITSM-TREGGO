-- =====================================================================
-- 020 — Rol "ventas" (mismo acceso que finanzas: solo SEVEN EV)
-- =====================================================================
-- Requiere: 016, 017, 019. Idempotente.
-- Asignar:  update public.profiles set role = 'ventas' where email = '...';
-- =====================================================================

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
    add constraint profiles_role_check
    check (role is null or role in ('admin', 'ti', 'rh', 'finanzas', 'ejecutivo_ventas', 'ventas'));

do $$
declare t text;
begin
    foreach t in array array['billing_links', 'billing_requests'] loop
        execute format('drop policy if exists "%s_ti_admin" on public.%I;', t, t);
        execute format(
            'create policy "%s_ti_admin" on public.%I for all to authenticated
             using (public.current_user_role() in (''admin'', ''ti'', ''finanzas'', ''ejecutivo_ventas'', ''ventas''))
             with check (public.current_user_role() in (''admin'', ''ti'', ''finanzas'', ''ejecutivo_ventas'', ''ventas''));', t, t);
    end loop;
end $$;

drop policy if exists "billing_constancias_ti_admin" on storage.objects;
create policy "billing_constancias_ti_admin" on storage.objects for all to authenticated
    using (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti', 'finanzas', 'ejecutivo_ventas', 'ventas'))
    with check (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti', 'finanzas', 'ejecutivo_ventas', 'ventas'));

drop policy if exists "quote_clients_sevenev" on public.quote_clients;
create policy "quote_clients_sevenev" on public.quote_clients for all to authenticated
    using (public.current_user_role() in ('finanzas', 'ejecutivo_ventas', 'ventas'))
    with check (public.current_user_role() in ('finanzas', 'ejecutivo_ventas', 'ventas'));
