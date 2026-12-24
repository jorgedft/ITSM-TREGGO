import { useState, useEffect, useCallback, useRef } from 'react';
import { FileLock2, Upload, Search, Eye, Download, Trash2, X, Lock, AlertTriangle, FileText, FileSpreadsheet, File as FileIcon } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { Spinner } from '../../components/ui/Spinner';
import { EmptyState } from '../../components/ui/EmptyState';
import { MAX_FILE_BYTES } from './vaultCrypto';

const BUCKET = 'vault-files';
const CATEGORIES = ['General', 'Finanzas', 'Legal', 'RH', 'TI', 'Contratos', 'Otros'];
const TYPES = {
  txt:  { mime: 'text/plain', label: 'Texto' },
  pdf:  { mime: 'application/pdf', label: 'PDF' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Excel' },
};
const extOf = (name) => (name.split('.').pop() || '').toLowerCase();
const fmtSize = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const safeName = (n) => n.replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]/g, '_').slice(0, 120) || 'archivo';
const TXT_PREVIEW_MAX = 200_000;

const startsWith = (bytes, sig) => sig.every((b, i) => bytes[i] === b);
function validateContent(ext, bytes) {
  if (ext === 'pdf' && !startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'El archivo no es un PDF válido.';
  if (ext === 'xlsx' && !startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return 'El archivo no es un Excel (.xlsx) válido.';
  if (ext === 'txt' && bytes.includes(0)) return 'El archivo de texto contiene datos binarios.';
  return '';
}

const TypeIcon = ({ ext }) => (ext === 'xlsx' ? <FileSpreadsheet size={16} className="text-emerald-400" />
  : ext === 'pdf' ? <FileText size={16} className="text-red-400" /> : <FileIcon size={16} className="text-sky-400" />);

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className={`bg-slate-900 border border-white/10 shadow-2xl rounded-xl w-full ${wide ? 'max-w-4xl' : 'max-w-md'} max-h-[92vh] flex flex-col`}>
        <div className="px-5 py-3 border-b border-white/10 flex justify-between items-center shrink-0">
          <h3 className="font-bold text-slate-100 text-sm truncate pr-3">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="text-slate-500 hover:text-slate-300"><X size={18} /></button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

/**
 * Archivos cifrados de la bóveda. Todo el cifrado/descifrado ocurre en el navegador;
 * a Supabase solo llegan bloques ilegibles. `withVault(fn)` pide desbloquear antes de `fn`.
 */
export default function VaultFiles({ vault, withVault }) {
  const unlocked = vault.status === 'unlocked';
  const [files, setFiles] = useState([]);
  const [metas, setMetas] = useState({});            // id → { name, type } (solo en memoria, mientras está desbloqueada)
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState('Todas');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [upOpen, setUpOpen] = useState(false);
  const [preview, setPreview] = useState(null);      // { title, kind: 'pdf'|'txt', url?, text?, truncated? }
  const previewUrl = useRef(null);

  const load = useCallback(async () => {
    setLoading(true); setLoadErr('');
    const { data, error: err } = await supabase.from('vault_files')
      .select('id, title, category, meta_enc, size_bytes, storage_path, created_at, creator:profiles(full_name)')
      .order('created_at', { ascending: false });
    if (err) setLoadErr(err.message); else setFiles(data || []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  // Nombres/tipos reales: se descifran solo con la bóveda desbloqueada.
  useEffect(() => {
    let cancelled = false;
    if (!unlocked) { setMetas({}); return undefined; }
    (async () => {
      const out = {};
      for (const f of files) {
        try { out[f.id] = JSON.parse(await vault.decrypt(f.meta_enc, f.id, 'meta')); } catch { out[f.id] = null; }
      }
      if (!cancelled) setMetas(out);
    })();
    return () => { cancelled = true; };
  }, [unlocked, files]); // eslint-disable-line react-hooks/exhaustive-deps

  const closePreview = useCallback(() => {
    if (previewUrl.current) { URL.revokeObjectURL(previewUrl.current); previewUrl.current = null; }
    setPreview(null);
  }, []);
  // Al bloquearse la bóveda se descarta lo que estuviera a la vista.
  useEffect(() => { if (!unlocked) closePreview(); }, [unlocked, closePreview]);
  useEffect(() => () => { if (previewUrl.current) URL.revokeObjectURL(previewUrl.current); }, []);

  // Descarga el bloque cifrado y lo descifra en memoria. Registra el acceso ANTES (si falla el registro, se cancela).
  const fetchPlain = async (f, action) => {
    await vault.log(action, f, true);
    const { data, error: err } = await supabase.storage.from(BUCKET).download(f.storage_path);
    if (err) throw new Error(`No se pudo descargar: ${err.message}`);
    return vault.decryptFile(new Uint8Array(await data.arrayBuffer()), f.id);
  };

  const run = (f, fn) => withVault(async () => {
    setError(''); setBusyId(f.id);
    try { await fn(); } catch (e) { setError(e.message || 'Error inesperado.'); } finally { setBusyId(null); }
  });

  const view = (f) => run(f, async () => {
    const meta = JSON.parse(await vault.decrypt(f.meta_enc, f.id, 'meta'));
    const bytes = await fetchPlain(f, 'file_view');
    if (meta.type === 'pdf') {
      if (/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|SubmitForm)/.test(new TextDecoder('latin1').decode(bytes))
          && !window.confirm('Este PDF contiene elementos activos (scripts o archivos incrustados). ¿Abrirlo de todos modos?')) return;
      const url = URL.createObjectURL(new Blob([bytes], { type: TYPES.pdf.mime }));
      previewUrl.current = url;
      setPreview({ title: f.title, kind: 'pdf', url });
    } else if (meta.type === 'txt') {
      const text = new TextDecoder('utf-8').decode(bytes);
      setPreview({ title: f.title, kind: 'txt', text: text.slice(0, TXT_PREVIEW_MAX), truncated: text.length > TXT_PREVIEW_MAX });
    } else {
      throw new Error('Los archivos de Excel no tienen vista previa: usa Descargar.');
    }
  });

  const download = (f) => run(f, async () => {
    const meta = JSON.parse(await vault.decrypt(f.meta_enc, f.id, 'meta'));
    const bytes = await fetchPlain(f, 'file_download');
    const url = URL.createObjectURL(new Blob([bytes], { type: TYPES[meta.type]?.mime || 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url; a.download = safeName(meta.name); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const remove = (f) => {
    if (!window.confirm(`¿Eliminar "${f.title}"? Se borra el archivo cifrado y no se puede recuperar.`)) return;
    setError(''); setBusyId(f.id);
    (async () => {
      try {
        await vault.log('file_delete', f, true);
        const { error: e1 } = await supabase.storage.from(BUCKET).remove([f.storage_path]);
        if (e1) throw new Error(e1.message);
        const { error: e2 } = await supabase.from('vault_files').delete().eq('id', f.id);
        if (e2) throw new Error(e2.message);
        setFiles((cur) => cur.filter((x) => x.id !== f.id));
      } catch (e) { setError(e.message || 'No se pudo eliminar.'); } finally { setBusyId(null); }
    })();
  };

  const q = search.trim().toLowerCase();
  const shown = files.filter((f) => (cat === 'Todas' || f.category === cat) && (!q || f.title.toLowerCase().includes(q)));

  return (
    <div className="space-y-4">
      <div className="card py-3 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-48">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título..." className="input-field pl-9 text-sm" />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="input-field text-sm w-auto">
          {['Todas', ...CATEGORIES].map((c) => <option key={c}>{c}</option>)}
        </select>
        <button onClick={() => withVault(() => setUpOpen(true))} className="btn-primary flex items-center gap-2 text-sm">
          <Upload size={16} /> Subir archivo
        </button>
      </div>

      <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
        <Lock size={12} className="shrink-0 mt-0.5" />
        Los archivos se cifran en tu navegador antes de subirse; el servidor solo guarda datos ilegibles. TXT, PDF y XLSX de hasta 10 MB.
        Al descargarlos quedan sin cifrar en tu equipo. El título no se cifra: no pongas datos sensibles en él.
      </p>

      {(error || loadErr) && (
        <div className="card border border-red-500/40 text-sm text-red-300 flex items-start gap-2">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div>{error || `No se pudo leer la lista de archivos: ${loadErr}. Si es la primera vez, corre supabase/023_boveda_archivos.sql en el SQL Editor.`}</div>
        </div>
      )}

      <div className="card p-0 overflow-hidden">
        {loading ? <Spinner /> : shown.length === 0 ? (
          <EmptyState icon={FileLock2} title="Sin archivos cifrados"
            description="Sube documentos con datos sensibles; solo se pueden abrir con la bóveda desbloqueada."
            action={<button onClick={() => withVault(() => setUpOpen(true))} className="btn-primary text-sm">+ Subir archivo</button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-black/20 border-b border-white/10 text-left text-slate-400">
                  <th className="px-4 py-3 font-semibold">Archivo</th>
                  <th className="px-4 py-3 font-semibold hidden sm:table-cell">Categoría</th>
                  <th className="px-4 py-3 font-semibold hidden md:table-cell">Subido</th>
                  <th className="px-4 py-3 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {shown.map((f) => {
                  const m = metas[f.id];
                  const canPreview = m && (m.type === 'pdf' || m.type === 'txt');
                  return (
                    <tr key={f.id} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {m ? <TypeIcon ext={m.type} /> : <Lock size={16} className="text-slate-500" />}
                          <div className="min-w-0">
                            <div className="text-slate-100 font-medium truncate">{f.title}</div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {m ? `${m.name} · ${TYPES[m.type]?.label || m.type}` : 'Nombre cifrado'} · {fmtSize(f.size_bytes)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-400 hidden sm:table-cell">{f.category}</td>
                      <td className="px-4 py-3 text-slate-500 text-xs hidden md:table-cell">
                        {new Date(f.created_at).toLocaleDateString('es-MX')}{f.creator?.full_name ? ` · ${f.creator.full_name}` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-3">
                          {busyId === f.id ? <span className="text-xs text-slate-400">Procesando…</span> : (
                            <>
                              {(!unlocked || canPreview) && (
                                <button onClick={() => view(f)} className="text-slate-500 hover:text-sky-400" title="Ver"><Eye size={16} /></button>
                              )}
                              <button onClick={() => download(f)} className="text-slate-500 hover:text-emerald-400" title="Descargar"><Download size={16} /></button>
                              <button onClick={() => remove(f)} className="text-slate-500 hover:text-red-400" title="Eliminar"><Trash2 size={16} /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {upOpen && <UploadModal vault={vault} onClose={() => setUpOpen(false)} onDone={() => { setUpOpen(false); load(); }} />}

      {preview && (
        <Modal title={preview.title} onClose={closePreview} wide>
          {preview.kind === 'pdf'
            ? <iframe title={preview.title} src={preview.url} className="w-full h-[70vh] rounded bg-white" />
            : (
              <>
                {preview.truncated && <p className="text-xs text-amber-300 mb-2">Se muestran los primeros {TXT_PREVIEW_MAX.toLocaleString('es-MX')} caracteres; descarga el archivo para verlo completo.</p>}
                <pre className="text-xs text-slate-200 whitespace-pre-wrap break-words font-mono max-h-[70vh] overflow-auto">{preview.text}</pre>
              </>
            )}
        </Modal>
      )}
    </div>
  );
}

function UploadModal({ vault, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('General');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const pick = (e) => {
    const f = e.target.files?.[0];
    setErr('');
    if (!f) return;
    const ext = extOf(f.name);
    if (!TYPES[ext]) { setErr('Solo se aceptan archivos .txt, .pdf y .xlsx.'); e.target.value = ''; return; }
    if (f.size === 0) { setErr('El archivo está vacío.'); e.target.value = ''; return; }
    if (f.size > MAX_FILE_BYTES) { setErr('El archivo supera el máximo de 10 MB.'); e.target.value = ''; return; }
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 120));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file || !title.trim()) return;
    setBusy(true); setErr('');
    const id = crypto.randomUUID();
    const path = `${id}.bin`;
    let uploaded = false;
    try {
      const ext = extOf(file.name);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const bad = validateContent(ext, bytes);
      if (bad) throw new Error(bad);
      const block = await vault.encryptFile(bytes, id);
      const meta_enc = await vault.encrypt(JSON.stringify({ name: file.name, type: ext }), id, 'meta');
      await vault.log('file_upload', { id, title: title.trim() }, true);
      const { error: e1 } = await supabase.storage.from(BUCKET)
        .upload(path, new Blob([block], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream', upsert: false });
      if (e1) throw new Error(`No se pudo subir: ${e1.message}`);
      uploaded = true;
      const { error: e2 } = await supabase.from('vault_files')
        .insert({ id, title: title.trim(), category, meta_enc, size_bytes: file.size, storage_path: path });
      if (e2) throw new Error(e2.message);
      onDone();
    } catch (ex) {
      if (uploaded) await supabase.storage.from(BUCKET).remove([path]); // no dejar huérfanos
      setErr(ex.message || 'No se pudo guardar el archivo.');
      setBusy(false);
    }
  };

  return (
    <Modal title="Subir archivo cifrado" onClose={busy ? () => {} : onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1">Archivo (TXT, PDF o XLSX · máx. 10 MB)</label>
          <input type="file" accept=".txt,.pdf,.xlsx" onChange={pick} disabled={busy}
            className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-slate-200" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1">Título *</label>
          <input className="input-field text-sm w-full" value={title} maxLength={120} required disabled={busy}
            onChange={(e) => setTitle(e.target.value)} autoComplete="off" />
          <p className="text-[11px] text-slate-500 mt-1">El título es visible en la lista y no se cifra.</p>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-400 mb-1">Categoría</label>
          <select className="input-field text-sm w-full" value={category} onChange={(e) => setCategory(e.target.value)} disabled={busy}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {err && <p className="text-xs text-red-400 flex items-start gap-1.5"><AlertTriangle size={14} className="shrink-0 mt-0.5" /> {err}</p>}
        <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary text-sm">Cancelar</button>
          <button type="submit" disabled={busy || !file || !title.trim()} className="btn-primary text-sm disabled:opacity-50">
            {busy ? 'Cifrando y subiendo…' : 'Cifrar y subir'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
