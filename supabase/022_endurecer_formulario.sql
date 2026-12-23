-- =====================================================================
-- 022 — Endurece submit_billing_request: rechaza caracteres de control y
--       caracteres invisibles de dirección de texto (suplantación de nombres)
-- =====================================================================
-- Requiere: 017. Idempotente. Es la misma función de 017 con una validación más.
-- =====================================================================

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

    -- Rechaza caracteres de control y de dirección de texto invisible (sirven para suplantar nombres).
    if concat_ws(' ', v_name, v_addr, coalesce(v_contact, ''), coalesce(v_phone, ''), v_email)
       ~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]' then
        raise exception 'Algún campo contiene caracteres no permitidos.';
    end if;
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

revoke all on function public.submit_billing_request(text, jsonb) from public;
grant execute on function public.submit_billing_request(text, jsonb) to anon, authenticated;
