-- =====================================================================
-- 023 · Bóveda: archivos cifrados (txt, pdf, xlsx con datos sensibles)
-- =====================================================================
-- El navegador cifra cada archivo (AES-GCM) ANTES de subirlo. Supabase solo
-- recibe un bloque ilegible en un bucket privado. El nombre y el tipo real
-- del archivo van cifrados en `meta_enc`. Solo admin y TI.
-- Idempotente: se puede volver a correr.
-- =====================================================================

-- 1. Tabla de archivos --------------------------------------------------
create table if not exists public.vault_files (
    id            uuid primary key,                       -- lo genera el navegador (va en el AAD del cifrado)
    title         text not null check (char_length(title) between 1 and 120),
    category      text not null default 'General',
    meta_enc      text not null,                          -- v1.<iv>.<ct>: {name, type} cifrados
    size_bytes    integer not null check (size_bytes between 1 and 10485760),  -- tamaño original (≤ 10 MB)
    storage_path  text not null unique,
    created_by    uuid default auth.uid() references public.profiles(id) on delete set null,
    created_at    timestamptz not null default now(),
    constraint vault_files_meta_cipher check (meta_enc ~ '^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22,}$'),
    constraint vault_files_path_fmt   check (storage_path = id::text || '.bin')
);
create index if not exists vault_files_created_idx on public.vault_files (created_at desc);

alter table public.vault_files enable row level security;

drop policy if exists "vault_files_select" on public.vault_files;
create policy "vault_files_select" on public.vault_files for select to authenticated
    using (public.current_user_role() in ('admin', 'ti'));

drop policy if exists "vault_files_insert" on public.vault_files;
create policy "vault_files_insert" on public.vault_files for insert to authenticated
    with check (public.current_user_role() in ('admin', 'ti') and created_by = auth.uid());

drop policy if exists "vault_files_delete" on public.vault_files;
create policy "vault_files_delete" on public.vault_files for delete to authenticated
    using (public.current_user_role() in ('admin', 'ti'));
-- (sin UPDATE: un archivo cifrado no se edita, se reemplaza)

-- 2. Bitácora: nuevas acciones -----------------------------------------
alter table public.vault_access_log drop constraint if exists vault_access_log_action_check;
alter table public.vault_access_log add constraint vault_access_log_action_check check (action in (
    'setup', 'unlock', 'unlock_failed', 'reveal', 'copy',
    'change_phrase', 'recovery_reset', 'backup', 'restore', 'migrate',
    'file_upload', 'file_view', 'file_download', 'file_delete'
));

-- 3. Bucket privado: solo bloques binarios, hasta 10 MB + cabecera de cifrado
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vault-files', 'vault-files', false, 10485760 + 1024, array['application/octet-stream'])
on conflict (id) do update
    set public = false, file_size_limit = 10485760 + 1024, allowed_mime_types = array['application/octet-stream'];

drop policy if exists "vault_files_obj_select" on storage.objects;
create policy "vault_files_obj_select" on storage.objects for select to authenticated
    using (bucket_id = 'vault-files' and public.current_user_role() in ('admin', 'ti'));

drop policy if exists "vault_files_obj_insert" on storage.objects;
create policy "vault_files_obj_insert" on storage.objects for insert to authenticated
    with check (bucket_id = 'vault-files' and public.current_user_role() in ('admin', 'ti')
                and name ~ '^[0-9a-f-]{36}\.bin$');

drop policy if exists "vault_files_obj_delete" on storage.objects;
create policy "vault_files_obj_delete" on storage.objects for delete to authenticated
    using (bucket_id = 'vault-files' and public.current_user_role() in ('admin', 'ti'));
-- (sin UPDATE: los objetos no se sobrescriben)
