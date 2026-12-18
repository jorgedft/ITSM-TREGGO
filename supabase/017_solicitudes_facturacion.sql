-- =====================================================================
-- 017 — Solicitudes de facturación (formulario público por enlace único)
-- =====================================================================
-- Requiere: 001 (current_user_role), 006 (audit_trigger_func), 015 (quote_clients).
-- Idempotente.
--
-- Flujo:
--   1. Admin/TI crea un enlace único por cliente (tabla billing_links).
--   2. El cliente abre /facturacion/<token> (sin iniciar sesión), sube su
--      constancia PDF (bucket privado) y envía el formulario.
--   3. La función submit_billing_request valida TODO en el servidor y crea la
--      solicitud (billing_requests); el enlace queda usado (un solo envío).
--   4. Admin/TI revisa, ve la constancia y la pasa a Clientes de Cotizaciones.
-- El público (anon) NO tiene acceso directo a ninguna tabla: solo a las dos
-- funciones de abajo y a subir (no leer) un PDF con un token válido.
-- =====================================================================

-- 1. Enlaces -----------------------------------------------------------
create table if not exists public.billing_links (
    id uuid primary key default gen_random_uuid(),
    token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
    client_label text not null,
    client_email text,
    note text,
    status text not null default 'pending',
    expires_at timestamptz not null default (now() + interval '14 days'),
    used_at timestamptz,
    created_by uuid default auth.uid() references public.profiles(id) on delete set null,
    created_at timestamptz not null default now()
);

alter table public.billing_links drop constraint if exists billing_links_status_check;
alter table public.billing_links
    add constraint billing_links_status_check check (status in ('pending', 'submitted', 'revoked'));

-- 2. Solicitudes recibidas -----------------------------------------------
-- regimes: [{"code":"601","cfdi_use":"G03"}, ...]  (1 a 3, la primera es la preferida)
create table if not exists public.billing_requests (
    id uuid primary key default gen_random_uuid(),
    link_id uuid not null unique references public.billing_links(id) on delete cascade,
    legal_name text not null,
    rfc text not null,
    fiscal_zip text not null,
    address text not null,
    contact_name text,
    email text not null,
    phone text,
    regimes jsonb not null,
    constancia_path text not null,
    status text not null default 'nuevo',
    client_id uuid references public.quote_clients(id) on delete set null,
    created_at timestamptz not null default now()
);

alter table public.billing_requests drop constraint if exists billing_requests_status_check;
alter table public.billing_requests
    add constraint billing_requests_status_check check (status in ('nuevo', 'convertido', 'descartado'));

-- 3. RLS: solo admin / ti -----------------------------------------------
do $$
declare t text;
begin
    foreach t in array array['billing_links', 'billing_requests'] loop
        execute format('alter table public.%I enable row level security;', t);
        execute format('revoke all on public.%I from anon;', t);
        execute format('drop policy if exists "%s_ti_admin" on public.%I;', t, t);
        execute format(
            'create policy "%s_ti_admin" on public.%I for all to authenticated
             using (public.current_user_role() in (''admin'', ''ti''))
             with check (public.current_user_role() in (''admin'', ''ti''));', t, t);
        execute format('drop trigger if exists audit_trg on public.%I;', t);
        execute format(
            'create trigger audit_trg after insert or update or delete on public.%I
             for each row execute function public.audit_trigger_func();', t);
    end loop;
end $$;

-- 4. Funciones públicas ---------------------------------------------------

-- Estado de un enlace (para que la página muestre el formulario o un aviso).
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
    if l.expires_at < now() then return jsonb_build_object('status', 'expired'); end if;
    return jsonb_build_object('status', 'ok', 'client_label', l.client_label);
end;
$$;

-- ¿El token permite subir una constancia? (lo usa la política de storage).
create or replace function public.billing_token_ok(p_token text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
    select exists (
        select 1 from public.billing_links
         where token = p_token and status = 'pending' and expires_at > now()
    );
$$;

-- Cuántos archivos lleva un enlace (security definer: el anónimo no puede leer storage.objects).
create or replace function public.billing_token_files(p_token text)
returns integer
language sql
security definer
stable
set search_path = public
as $$
    select count(*)::integer from storage.objects
     where bucket_id = 'billing-constancias' and split_part(name, '/', 1) = p_token;
$$;

-- Recibe el formulario. Valida todo aquí (no se confía en el navegador).
create or replace function public.submit_billing_request(p_token text, p_data jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
    l public.billing_links;
    v_name text := btrim(coalesce(p_data->>'legal_name', ''));
    v_rfc text := upper(btrim(coalesce(p_data->>'rfc', '')));
    v_zip text := btrim(coalesce(p_data->>'fiscal_zip', ''));
    v_addr text := btrim(coalesce(p_data->>'address', ''));
    v_contact text := nullif(btrim(coalesce(p_data->>'contact_name', '')), '');
    v_email text := btrim(coalesce(p_data->>'email', ''));
    v_phone text := nullif(btrim(coalesce(p_data->>'phone', '')), '');
    v_path text := coalesce(p_data->>'constancia_path', '');
    v_regs jsonb := '[]'::jsonb;
    v_reg jsonb;
    v_codes text[] := '{}';
    v_code text;
    v_use text;
    v_valid_regs constant text[] := array['601','603','605','606','607','608','609','610','611','612','614','615','616','620','621','622','623','624','625','626'];
    v_valid_uses constant text[] := array['G01','G02','G03','I01','I02','I03','I04','I05','I06','I07','I08','D01','D02','D03','D04','D05','D06','D07','D08','D09','D10','S01','CP01'];
    v_id uuid;
begin
    select * into l from public.billing_links where token = p_token for update;
    if not found then raise exception 'El enlace no es válido.'; end if;
    if l.status = 'revoked' then raise exception 'Este enlace fue cancelado. Pide uno nuevo.'; end if;
    if l.status = 'submitted' then raise exception 'Este enlace ya fue utilizado.'; end if;
    if l.expires_at < now() then raise exception 'Este enlace venció. Pide uno nuevo.'; end if;

    if length(v_name) < 3 or length(v_name) > 200 then raise exception 'Escribe tu nombre o razón social.'; end if;
    if v_rfc !~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$' then raise exception 'El RFC no tiene un formato válido.'; end if;
    if v_zip !~ '^[0-9]{5}$' then raise exception 'El código postal fiscal debe tener 5 dígitos.'; end if;
    if length(v_addr) < 5 or length(v_addr) > 300 then raise exception 'Escribe tu domicilio fiscal.'; end if;
    if v_contact is not null and length(v_contact) > 120 then raise exception 'El nombre de contacto es demasiado largo.'; end if;
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 200 then raise exception 'El correo no es válido.'; end if;
    if v_phone is not null and length(v_phone) > 30 then raise exception 'El teléfono es demasiado largo.'; end if;
    if coalesce((p_data->>'consent')::boolean, false) is not true then raise exception 'Debes aceptar el aviso de privacidad.'; end if;

    if jsonb_typeof(p_data->'regimes') is distinct from 'array'
       or jsonb_array_length(p_data->'regimes') not between 1 and 3 then
        raise exception 'Indica de 1 a 3 regímenes fiscales.';
    end if;
    for v_reg in select * from jsonb_array_elements(p_data->'regimes') loop
        v_code := v_reg->>'code';
        v_use := v_reg->>'cfdi_use';
        if v_code is null or not (v_code = any(v_valid_regs)) then raise exception 'Régimen fiscal no válido.'; end if;
        if v_use is null or not (v_use = any(v_valid_uses)) then raise exception 'Uso de CFDI no válido.'; end if;
        if v_code = any(v_codes) then raise exception 'No repitas el mismo régimen.'; end if;
        v_codes := v_codes || v_code;
        v_regs := v_regs || jsonb_build_array(jsonb_build_object('code', v_code, 'cfdi_use', v_use));
    end loop;

    if v_path !~ ('^' || l.token || '/[A-Za-z0-9_.-]{1,80}\.pdf$') then raise exception 'Adjunta tu constancia de situación fiscal en PDF.'; end if;
    if not exists (select 1 from storage.objects where bucket_id = 'billing-constancias' and name = v_path) then
        raise exception 'No se encontró el archivo de la constancia; vuelve a subirlo.';
    end if;

    insert into public.billing_requests
        (link_id, legal_name, rfc, fiscal_zip, address, contact_name, email, phone, regimes, constancia_path)
    values (l.id, v_name, v_rfc, v_zip, v_addr, v_contact, v_email, v_phone, v_regs, v_path)
    returning id into v_id;

    update public.billing_links set status = 'submitted', used_at = now() where id = l.id;

    if to_regprocedure('public.notify_roles(text[],text,text,text,text)') is not null then
        perform public.notify_roles(array['admin', 'ti'], 'Datos de facturación recibidos',
            v_name || ' (' || v_rfc || ')', '/admin/cotizaciones', 'facturacion_nueva');
    end if;

    return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.get_billing_link(text) from public;
revoke all on function public.billing_token_ok(text) from public;
revoke all on function public.billing_token_files(text) from public;
revoke all on function public.submit_billing_request(text, jsonb) from public;
grant execute on function public.get_billing_link(text) to anon, authenticated;
grant execute on function public.billing_token_ok(text) to anon, authenticated;
grant execute on function public.billing_token_files(text) to anon, authenticated;
grant execute on function public.submit_billing_request(text, jsonb) to anon, authenticated;

-- 5. Almacenamiento: bucket privado, solo PDF de hasta 5 MB --------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('billing-constancias', 'billing-constancias', false, 5242880, array['application/pdf'])
on conflict (id) do update
    set public = false, file_size_limit = 5242880, allowed_mime_types = array['application/pdf'];

-- Admin / TI: ver, descargar y borrar constancias.
drop policy if exists "billing_constancias_ti_admin" on storage.objects;
create policy "billing_constancias_ti_admin" on storage.objects for all to authenticated
    using (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti'))
    with check (bucket_id = 'billing-constancias' and public.current_user_role() in ('admin', 'ti'));

-- Público: SOLO subir (no leer ni sobrescribir) a la carpeta de un token vigente,
-- con nombre .pdf y máximo 3 archivos por enlace.
drop policy if exists "billing_constancias_public_upload" on storage.objects;
create policy "billing_constancias_public_upload" on storage.objects for insert to anon, authenticated
    with check (
        bucket_id = 'billing-constancias'
        and name ~ '^[a-f0-9]{64}/[A-Za-z0-9_.-]{1,80}\.pdf$'
        and public.billing_token_ok(split_part(name, '/', 1))
        and public.billing_token_files(split_part(name, '/', 1)) < 3
    );
