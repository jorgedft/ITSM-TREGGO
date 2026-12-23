import { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Search, Link2, Copy, Check, Mail, X, FileText, UserPlus, Ban, RefreshCw, Eye, Trash2 } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { EmptyState } from '../../components/ui/EmptyState';
import { regimenName, usoName } from '../billing/satCatalogs';

// Vence al final del día N (23:59:59 hora local), así la fecha que ve el cliente es exacta.
const endOfDayIn = (days) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(23, 59, 59, 0); return d.toISOString(); };
const linkUrl = (token) => `${window.location.origin}/facturacion/${token}`;
const fDate = (d) => (d ? new Date(d).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

function statusOf(l, req) {
  if (req) {
    if (req.status === 'convertido') return ['Cliente creado', 'bg-emerald-950 text-emerald-400 border-emerald-800'];
    if (req.status === 'descartado') return ['Descartada', 'bg-slate-800 text-slate-400 border-slate-700'];
    return ['Recibida', 'bg-sky-950 text-sky-400 border-sky-800'];
  }
  if (l.status === 'revoked') return ['Cancelado', 'bg-red-950 text-red-400 border-red-800'];
  if (new Date(l.expires_at) < new Date()) return ['Vencido', 'bg-amber-950 text-amber-400 border-amber-800'];
  return ['Esperando al cliente', 'bg-slate-800 text-slate-300 border-slate-700'];
}

const Modal = ({ title, onClose, children, wide }) => (
  <div className="touch-form fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
    <div onClick={(e) => e.stopPropagation()} className={`bg-slate-900 border border-white/10 shadow-2xl rounded-t-2xl sm:rounded-xl w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[92vh] max-h-[92dvh] overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-4`}>
      <div className="flex items-center justify-between">
        <h3 className="text-base sm:text-lg font-bold text-slate-100 pr-2">{title}</h3>
        <button onClick={onClose} className="-m-2 p-2 text-slate-500 hover:text-slate-300" aria-label="Cerrar"><X size={22} /></button>
      </div>
      {children}
    </div>
  </div>
);

function CopyButton({ text, label = 'Copiar enlace', full = false }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={`btn-secondary text-sm ${full ? 'w-full' : ''}`} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 2000); } catch { window.prompt('Copia el enlace:', text); }
    }}>{ok ? <Check size={14} /> : <Copy size={14} />} {ok ? 'Copiado' : label}</button>
  );
}

function NewLinkModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ client_label: '', client_email: '', note: '', days: 14 });
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    const days = Math.min(90, Math.max(1, Number(form.days) || 14));
    const { data, error } = await supabase.from('billing_links').insert([{
      client_label: form.client_label.trim(),
      client_email: form.client_email.trim() || null,
      note: form.note.trim() || null,
      expires_at: endOfDayIn(days),
    }]).select().single();
    setSaving(false);
    if (error) return alert('No se pudo crear el enlace: ' + error.message);
    setCreated(data);
    onCreated();
  };

  if (created) {
    const url = linkUrl(created.token);
    const subject = encodeURIComponent('Datos para tu factura');
    const body = encodeURIComponent(`Hola ${created.client_label},\n\nPara preparar tu factura, llena tus datos fiscales y adjunta tu Constancia de Situación Fiscal en este enlace (válido hasta el ${fDate(created.expires_at)}):\n\n${url}\n\nGracias.`);
    return (
      <Modal title="Enlace listo" onClose={onClose}>
        <p className="text-sm text-slate-400">Envíaselo a <b className="text-slate-200">{created.client_label}</b>. Solo puede usarse una vez.</p>
        <div className="rounded-lg bg-black/40 border border-white/10 p-3 text-xs font-mono text-emerald-300 break-all select-all">{url}</div>
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
          <CopyButton text={url} />
          <a className="btn-secondary text-sm" href={`mailto:${created.client_email || ''}?subject=${subject}&body=${body}`}><Mail size={14} /> Enviar por correo</a>
        </div>
        <div className="flex justify-end pt-3 border-t border-white/10"><button onClick={onClose} className="btn-primary w-full sm:w-auto">Listo</button></div>
      </Modal>
    );
  }

  return (
    <Modal title="Nuevo enlace de facturación" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label">Cliente (nombre o referencia) *</label><input required autoFocus className="input-field" value={form.client_label} onChange={set('client_label')} /></div>
        <div><label className="label">Correo del cliente (opcional)</label><input type="email" className="input-field" value={form.client_email} onChange={set('client_email')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Vigencia (días)</label><input type="number" min="1" max="90" className="input-field" value={form.days} onChange={set('days')} /></div>
        </div>
        <div><label className="label">Nota interna (opcional)</label><input className="input-field" value={form.note} onChange={set('note')} /></div>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-white/10">
          <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
          <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Creando…' : 'Crear enlace'}</button>
        </div>
      </form>
    </Modal>
  );
}

function RequestModal({ link, req, onClose, onChanged, onClientsChanged }) {
  const [busy, setBusy] = useState(false);

  // Antes de abrir la constancia se descarga y se verifica: debe ser un PDF real y sin elementos activos.
  // (Revisión de mejor esfuerzo: el cliente la sube desde un enlace público y no es de confianza.)
  const openPdf = async () => {
    const tab = window.open('', '_blank'); // se abre ya (con el clic) para que iOS/Safari no bloquee la ventana
    if (tab) tab.opener = null;
    const fail = (msg) => { tab?.close(); alert(msg); };
    try {
      const { data, error } = await supabase.storage.from('billing-constancias').download(req.constancia_path);
      if (error) return fail('No se pudo abrir la constancia: ' + error.message);
      const bytes = new Uint8Array(await data.arrayBuffer());
      if (new TextDecoder('latin1').decode(bytes.slice(0, 5)) !== '%PDF-') {
        return fail('El archivo adjunto NO es un PDF válido (puede ser un archivo falso). No se abrirá. Pide al cliente que vuelva a enviarlo.');
      }
      const active = [...new Set(new TextDecoder('latin1').decode(bytes).match(/\/(JavaScript|JS|Launch|EmbeddedFile|RichMedia|SubmitForm)(?![A-Za-z])/g) || [])];
      if (active.length && !window.confirm(`Este PDF contiene elementos activos (${active.join(', ')}) que una constancia normal del SAT no lleva. Podría ser peligroso.\n\n¿Abrirlo de todos modos?`)) {
        return tab?.close();
      }
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (tab) tab.location.href = url; else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    } catch (e) { fail('No se pudo abrir la constancia: ' + e.message); }
  };

  const regimesText = (req.regimes || []).map((r, i) => `${i === 0 ? 'Preferido' : `Opción ${i + 1}`}: ${regimenName(r.code)} · Uso CFDI ${usoName(r.cfdi_use)}`).join('\n');

  const toClient = async () => {
    setBusy(true);
    try {
      const payload = {
        name: req.legal_name, contact_name: req.contact_name, rfc: req.rfc, email: req.email, phone: req.phone,
        address: `${req.address}, C.P. ${req.fiscal_zip}`,
        notes: `Datos fiscales (formulario de facturación, ${fDate(req.created_at)}):\n${regimesText}`,
        updated_at: new Date().toISOString(),
      };
      const { data: existing } = await supabase.from('quote_clients').select('id, name').eq('rfc', req.rfc).maybeSingle();
      let clientId;
      if (existing) {
        if (!window.confirm(`Ya existe un cliente con el RFC ${req.rfc} (${existing.name}). ¿Actualizar sus datos con esta solicitud?`)) return;
        const { error } = await supabase.from('quote_clients').update(payload).eq('id', existing.id);
        if (error) throw error;
        clientId = existing.id;
      } else {
        const { data, error } = await supabase.from('quote_clients').insert([payload]).select('id').single();
        if (error) throw error;
        clientId = data.id;
      }
      const { error: e2 } = await supabase.from('billing_requests').update({ status: 'convertido', client_id: clientId }).eq('id', req.id);
      if (e2) throw e2;
      onClientsChanged?.();
      onChanged();
      onClose();
    } catch (err) { alert('Error: ' + err.message); } finally { setBusy(false); }
  };

  const discard = async () => {
    if (!window.confirm('¿Descartar esta solicitud?')) return;
    const { error } = await supabase.from('billing_requests').update({ status: 'descartado' }).eq('id', req.id);
    if (error) return alert('Error: ' + error.message);
    onChanged(); onClose();
  };

  const Row = ({ k, v }) => (<div><div className="text-[11px] uppercase tracking-wide text-slate-500">{k}</div><div className="text-sm text-slate-100 break-words">{v || '—'}</div></div>);

  return (
    <Modal title={`Datos de ${link.client_label}`} onClose={onClose} wide>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Row k="Recibido" v={new Date(req.created_at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })} />
        <Row k="Razón social" v={req.legal_name} />
        <Row k="RFC" v={<span className="font-mono">{req.rfc}</span>} />
        <Row k="C.P. fiscal" v={req.fiscal_zip} />
        <Row k="Correo" v={req.email} />
        <Row k="Contacto" v={req.contact_name} />
        <Row k="Teléfono" v={req.phone} />
        <div className="sm:col-span-2"><Row k="Domicilio fiscal" v={req.address} /></div>
      </div>
      <div>
        <div className="text-[11px] uppercase tracking-wide text-slate-500 mb-2">Regímenes solicitados</div>
        <div className="space-y-2">
          {(req.regimes || []).map((r, i) => (
            <div key={r.code} className="rounded-lg border border-white/10 bg-black/20 p-3 text-sm">
              <div className="text-xs font-semibold text-sky-400">{i === 0 ? 'Preferido' : `Opción ${i + 1}`}</div>
              <div className="text-slate-100">{regimenName(r.code)}</div>
              <div className="text-xs text-slate-400">Uso de CFDI: {usoName(r.cfdi_use)}</div>
            </div>
          ))}
        </div>
      </div>
      <p className="text-xs text-slate-500">Antes de facturar, confirma que el RFC y los datos coincidan con la constancia y con tu cliente.</p>
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 pt-3 border-t border-white/10">
        <button onClick={openPdf} className="btn-secondary"><FileText size={15} /> Ver constancia (PDF)</button>
        <span className="hidden sm:block flex-1" />
        {req.status === 'nuevo' && <button onClick={discard} className="btn-secondary"><Trash2 size={15} /> Descartar</button>}
        {req.status !== 'convertido' && <button onClick={toClient} disabled={busy} className="btn-primary"><UserPlus size={15} /> {busy ? 'Guardando…' : 'Pasar a Clientes'}</button>}
      </div>
    </Modal>
  );
}

export default function BillingTab({ onClientsChanged }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [modal, setModal] = useState(null); // 'new' | { link, req }
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('billing_links')
      .select('*, request:billing_requests(*)').order('created_at', { ascending: false });
    if (error) setErr(error.message); else { setErr(''); setRows(data || []); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const reqOf = (l) => (Array.isArray(l.request) ? l.request[0] : l.request) || null;

  const STATUS_OPTIONS = ['Esperando al cliente', 'Recibida', 'Vencido', 'Cancelado', 'Cliente creado', 'Descartada'];

  // Filtros: nombre del cliente, fecha de creación del enlace (rango) y estado.
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const day = (iso) => {
      const d = new Date(iso);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    return rows.filter((l) => {
      const req = Array.isArray(l.request) ? l.request[0] : l.request;
      if (q && !`${l.client_label} ${req?.legal_name || ''} ${req?.rfc || ''}`.toLowerCase().includes(q)) return false;
      if (statusFilter && statusOf(l, req || null)[0] !== statusFilter) return false;
      const created = day(l.created_at);
      if (dateFrom && created < dateFrom) return false;
      if (dateTo && created > dateTo) return false;
      return true;
    });
  }, [rows, search, statusFilter, dateFrom, dateTo]);

  const hasFilters = search || statusFilter || dateFrom || dateTo;
  const clearFilters = () => { setSearch(''); setStatusFilter(''); setDateFrom(''); setDateTo(''); };
  // Elimina el enlace, la solicitud recibida (en cascada) y la constancia PDF del almacenamiento.
  const remove = async (l, req) => {
    const msg = req
      ? `¿Eliminar a "${l.client_label}"? Se borrarán sus datos recibidos y su constancia PDF. Esta acción no se puede deshacer.\n\n(Si ya lo pasaste a Clientes, ese cliente no se elimina.)`
      : `¿Eliminar el enlace de "${l.client_label}"? Esta acción no se puede deshacer.`;
    if (!window.confirm(msg)) return;
    try {
      const bucket = supabase.storage.from('billing-constancias');
      const { data: files } = await bucket.list(l.token);
      const paths = new Set((files || []).map((f) => `${l.token}/${f.name}`));
      if (req?.constancia_path) paths.add(req.constancia_path);
      if (paths.size) {
        const { error: rmErr } = await bucket.remove([...paths]);
        if (rmErr) throw rmErr;
      }
      const { error } = await supabase.from('billing_links').delete().eq('id', l.id);
      if (error) throw error;
      load();
    } catch (e) { alert('No se pudo eliminar: ' + e.message); }
  };

  const update = async (id, patch) => {
    const { error } = await supabase.from('billing_links').update(patch).eq('id', id);
    if (error) alert('Error: ' + error.message); else load();
  };

  // Acciones de cada enlace (tabla y tarjetas). `big` = botones grandes para el dedo.
  const rowActions = (l, req, big = false) => {
    const waiting = !req && l.status === 'pending';
    const expired = waiting && new Date(l.expires_at) < new Date();
    const icon = `inline-flex items-center justify-center rounded-lg text-slate-400 ${big ? 'h-11 w-11 border border-white/10' : 'h-10 w-10'}`;
    const main = big ? 'flex-1' : '';
    return (
      <>
        {req && <button onClick={() => setModal({ link: l, req })} className={`btn-secondary text-xs ${main}`}><Eye size={14} /> Ver datos</button>}
        {waiting && !expired && <span className={main}><CopyButton text={linkUrl(l.token)} label="Copiar" full={big} /></span>}
        {expired && <button onClick={() => update(l.id, { expires_at: endOfDayIn(14) })} className={`btn-secondary text-xs ${main}`}><RefreshCw size={14} /> Renovar</button>}
        {waiting && <button onClick={() => window.confirm('¿Cancelar este enlace?') && update(l.id, { status: 'revoked' })} className={`${icon} hover:text-amber-400`} title="Cancelar enlace" aria-label="Cancelar enlace"><Ban size={big ? 18 : 15} /></button>}
        <button onClick={() => remove(l, req)} className={`${icon} hover:text-red-400`} title="Eliminar" aria-label="Eliminar"><Trash2 size={big ? 18 : 15} /></button>
      </>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-slate-400 max-w-xl">Crea un enlace para tu cliente y envíaselo. Cuando lo llene, consulta sus datos y su constancia en «Ver datos».</p>
        <button onClick={() => setModal('new')} className="btn-primary w-full sm:w-auto sm:shrink-0 whitespace-nowrap"><Plus size={16} /> Nuevo enlace</button>
      </div>

      {err && <div className="rounded-xl border border-amber-800/60 bg-amber-950/40 p-4 text-sm text-amber-300">No se pudo cargar: <span className="font-mono text-xs">{err}</span><div className="text-xs text-amber-400/80 mt-1">Si es la primera vez, corre <span className="font-mono">supabase/017_solicitudes_facturacion.sql</span> en el SQL Editor.</div></div>}

      <div className="card py-3 grid grid-cols-2 gap-3 lg:flex lg:flex-wrap lg:items-end">
        <div className="relative col-span-2 lg:col-span-1 lg:flex-1 lg:min-w-52">
          <label className="label">Buscar por cliente</label>
          <Search size={15} className="absolute left-3 bottom-2.5 text-slate-500" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nombre del cliente…" className="input-field pl-9" />
        </div>
        <div className="min-w-0">
          <label className="label">Creado desde</label>
          <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} className="input-field min-w-0 w-full" />
        </div>
        <div className="min-w-0">
          <label className="label">Creado hasta</label>
          <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} className="input-field min-w-0 w-full" />
        </div>
        <div className="col-span-2 lg:col-span-1">
          <label className="label">Estado</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field">
            <option value="">Todos</option>
            {STATUS_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
        <div className="col-span-2 lg:col-span-1 flex items-center justify-between gap-3 lg:ml-auto">
          {hasFilters ? <button type="button" onClick={clearFilters} className="btn-secondary text-sm"><X size={14} /> Limpiar</button> : <span />}
          <span className="text-xs text-slate-500 lg:pb-2">{filtered.length} de {rows.length}</span>
        </div>
      </div>

      <div className="card p-0 overflow-hidden">
        {loading ? <p className="p-6 text-sm text-slate-500">Cargando…</p> : rows.length === 0 ? (
          <EmptyState icon={Link2} title="Aún no hay enlaces" description="Crea un enlace y envíaselo a tu cliente para que llene sus datos de facturación." />
        ) : filtered.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 text-center">Ningún enlace coincide con los filtros.</p>
        ) : (
          <>
            {/* Tablet / escritorio: tabla */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="bg-black/20 border-b border-white/10 text-left text-xs font-semibold text-slate-400 uppercase">
                  <th className="px-4 py-3">Cliente</th><th className="px-4 py-3">Creado</th><th className="px-4 py-3">Vence</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Acciones</th>
                </tr></thead>
                <tbody className="divide-y divide-white/5">
                  {filtered.map((l) => {
                    const req = reqOf(l);
                    const [label, cls] = statusOf(l, req);
                    return (
                      <tr key={l.id} className="hover:bg-white/5">
                        <td className="px-4 py-3"><div className="font-semibold text-slate-100">{l.client_label}</div>{req && <div className="text-xs text-slate-500">{req.legal_name} · {req.rfc}</div>}</td>
                        <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{fDate(l.created_at)}</td>
                        <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{fDate(l.expires_at)}</td>
                        <td className="px-4 py-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${cls}`}>{label}</span></td>
                        <td className="px-4 py-3"><div className="flex items-center justify-end gap-1.5">{rowActions(l, req)}</div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Móvil: tarjetas */}
            <ul className="md:hidden divide-y divide-white/5">
              {filtered.map((l) => {
                const req = reqOf(l);
                const [label, cls] = statusOf(l, req);
                return (
                  <li key={l.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-100 break-words">{l.client_label}</div>
                        {req && <div className="text-xs text-slate-500 break-words">{req.legal_name} · {req.rfc}</div>}
                      </div>
                      <span className={`shrink-0 inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${cls}`}>{label}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div><div className="text-slate-500">Creado</div><div className="text-slate-300">{fDate(l.created_at)}</div></div>
                      <div><div className="text-slate-500">Vence</div><div className="text-slate-300">{fDate(l.expires_at)}</div></div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">{rowActions(l, req, true)}</div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {modal === 'new' && <NewLinkModal onClose={() => setModal(null)} onCreated={load} />}
      {modal && modal !== 'new' && <RequestModal {...modal} onClose={() => setModal(null)} onChanged={load} onClientsChanged={onClientsChanged} />}
    </div>
  );
}
