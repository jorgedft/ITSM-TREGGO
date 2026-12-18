import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FileText, UploadCloud, Plus, Trash2, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { REGIMENES, USOS_CFDI } from './satCatalogs';

const MAX_MB = 5;
const EMPTY = { legal_name: '', rfc: '', fiscal_zip: '', address: '', contact_name: '', email: '', phone: '' };

const MESSAGES = {
  invalid: ['Enlace no válido', 'Revisa que hayas copiado el enlace completo o pide uno nuevo.'],
  expired: ['Este enlace venció', 'Pide a tu proveedor que te envíe un enlace nuevo.'],
  revoked: ['Este enlace fue cancelado', 'Pide a tu proveedor que te envíe un enlace nuevo.'],
  used: ['Ya recibimos tus datos', 'Este enlace ya fue utilizado. Si necesitas corregir algo, pide un enlace nuevo.'],
};

function Shell({ children }) {
  return (
    <div className="relative min-h-screen bg-slate-900 px-4 py-8 overflow-hidden">
      <div className="absolute inset-0 -z-10 pointer-events-none">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-sky-600/20 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl" />
      </div>
      <div className="mx-auto w-full max-w-2xl">{children}</div>
    </div>
  );
}

function Notice({ icon: Icon, tone, title, text }) {
  return (
    <Shell>
      <div className="rounded-2xl border border-white/10 bg-slate-800/60 p-8 text-center space-y-3">
        <Icon size={40} className={`mx-auto ${tone}`} />
        <h1 className="text-xl font-bold text-slate-100">{title}</h1>
        <p className="text-sm text-slate-400">{text}</p>
      </div>
    </Shell>
  );
}

export default function FacturacionPublica() {
  const { token } = useParams();
  const [link, setLink] = useState(null); // { status, client_label }
  const [form, setForm] = useState(EMPTY);
  const [regimes, setRegimes] = useState([{ code: '', cfdi_use: 'G03' }]);
  const [file, setFile] = useState(null);
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const uploaded = useRef(null); // { file, path } para no volver a subir al reintentar

  useEffect(() => {
    let alive = true;
    supabase.rpc('get_billing_link', { p_token: token }).then(({ data, error: err }) => {
      if (!alive) return;
      setLink(err || !data ? { status: 'invalid' } : data);
    });
    return () => { alive = false; };
  }, [token]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setReg = (i, k, v) => setRegimes((rs) => rs.map((r, idx) => (idx === i ? { ...r, [k]: v } : r)));

  const pickFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    setError('');
    if (!f) return;
    if (f.size > MAX_MB * 1024 * 1024) return setError(`El archivo pesa más de ${MAX_MB} MB.`);
    const head = new TextDecoder().decode(await f.slice(0, 5).arrayBuffer());
    if (!head.startsWith('%PDF')) return setError('El archivo debe ser un PDF (tu Constancia de Situación Fiscal).');
    setFile(f);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (regimes.some((r) => !r.code)) return setError('Elige el régimen fiscal en cada opción o quita las filas vacías.');
    if (!file) return setError('Adjunta tu Constancia de Situación Fiscal en PDF.');
    if (!consent) return setError('Debes aceptar el aviso de privacidad.');
    setSending(true);
    try {
      let path = uploaded.current?.file === file ? uploaded.current.path : null;
      if (!path) {
        path = `${token}/${crypto.randomUUID()}.pdf`;
        const { error: upErr } = await supabase.storage.from('billing-constancias')
          .upload(path, file, { contentType: 'application/pdf', upsert: false });
        if (upErr) throw new Error('No se pudo subir el archivo. Verifica tu conexión e inténtalo de nuevo.');
        uploaded.current = { file, path };
      }
      const { error: rpcErr } = await supabase.rpc('submit_billing_request', {
        p_token: token,
        p_data: { ...form, regimes, consent, constancia_path: path },
      });
      if (rpcErr) throw new Error(rpcErr.message);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  if (!link) {
    return <Shell><p className="text-center text-slate-400 mt-20">Cargando…</p></Shell>;
  }
  if (done) {
    return <Notice icon={CheckCircle2} tone="text-emerald-400" title="¡Gracias! Recibimos tus datos"
      text="Con esta información prepararemos tu factura. Puedes cerrar esta página." />;
  }
  if (link.status !== 'ok') {
    const [title, text] = MESSAGES[link.status] || MESSAGES.invalid;
    return <Notice icon={AlertTriangle} tone="text-amber-400" title={title} text={text} />;
  }

  const taken = regimes.map((r) => r.code);

  return (
    <Shell>
      <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-slate-800/60 p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-sky-600 rounded-xl mb-2"><FileText className="text-white" size={24} /></div>
          <h1 className="text-xl font-bold text-slate-100">Datos para facturación</h1>
          <p className="text-sm text-slate-400">
            {link.client_label ? <>Hola, <b className="text-slate-200">{link.client_label}</b>. </> : null}
            Llena tus datos fiscales y adjunta tu Constancia de Situación Fiscal para que podamos emitir tu factura.
          </p>
        </div>

        <fieldset className="space-y-4">
          <legend className="text-sm font-bold text-slate-200 mb-1">Datos fiscales</legend>
          <div><label className="label">Nombre o razón social * <span className="text-slate-500 font-normal">(tal como aparece en tu constancia)</span></label>
            <input required maxLength={200} className="input-field" value={form.legal_name} onChange={set('legal_name')} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="label">RFC *</label>
              <input required maxLength={13} className="input-field uppercase" value={form.rfc} onChange={set('rfc')} /></div>
            <div><label className="label">Código postal fiscal *</label>
              <input required inputMode="numeric" maxLength={5} pattern="[0-9]{5}" className="input-field" value={form.fiscal_zip} onChange={set('fiscal_zip')} /></div>
          </div>
          <div><label className="label">Domicilio fiscal * <span className="text-slate-500 font-normal">(calle, número, colonia, municipio, estado)</span></label>
            <textarea required rows={2} maxLength={300} className="input-field" value={form.address} onChange={set('address')} /></div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="text-sm font-bold text-slate-200 mb-1">Régimen fiscal con el que quieres que te facturemos</legend>
          <p className="text-xs text-slate-500">Puedes indicar hasta 3 opciones, de la más a la menos preferida. Tu régimen aparece en tu constancia.</p>
          {regimes.map((r, i) => (
            <div key={i} className="rounded-xl border border-white/10 bg-slate-900/50 p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-sky-400">Opción {i + 1}{i === 0 ? ' (preferida)' : ''}</span>
                {regimes.length > 1 && (
                  <button type="button" onClick={() => setRegimes((rs) => rs.filter((_, idx) => idx !== i))} className="text-slate-500 hover:text-red-400" aria-label="Quitar opción"><Trash2 size={15} /></button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3">
                <div><label className="label">Régimen fiscal *</label>
                  <select required className="input-field" value={r.code} onChange={(e) => setReg(i, 'code', e.target.value)}>
                    <option value="">Selecciona…</option>
                    {REGIMENES.map(([c, n]) => (<option key={c} value={c} disabled={taken.includes(c) && r.code !== c}>{c} – {n}</option>))}
                  </select></div>
                <div><label className="label">Uso de CFDI *</label>
                  <select required className="input-field" value={r.cfdi_use} onChange={(e) => setReg(i, 'cfdi_use', e.target.value)}>
                    {USOS_CFDI.map(([c, n]) => (<option key={c} value={c}>{c} – {n}</option>))}
                  </select></div>
              </div>
            </div>
          ))}
          {regimes.length < 3 && (
            <button type="button" onClick={() => setRegimes((rs) => [...rs, { code: '', cfdi_use: 'G03' }])} className="btn-secondary text-sm">
              <Plus size={15} /> Agregar otro régimen
            </button>
          )}
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="text-sm font-bold text-slate-200 mb-1">Contacto</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="label">Nombre de contacto</label><input maxLength={120} className="input-field" value={form.contact_name} onChange={set('contact_name')} /></div>
            <div><label className="label">Teléfono</label><input maxLength={30} className="input-field" value={form.phone} onChange={set('phone')} /></div>
          </div>
          <div><label className="label">Correo para enviarte la factura *</label>
            <input required type="email" maxLength={200} className="input-field" value={form.email} onChange={set('email')} /></div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-bold text-slate-200 mb-1">Constancia de Situación Fiscal (PDF) *</legend>
          <label className="flex items-center gap-3 rounded-xl border border-dashed border-white/20 bg-slate-900/50 p-4 cursor-pointer hover:border-sky-500/60 transition-colors">
            <UploadCloud className="text-sky-400 shrink-0" />
            <div className="min-w-0 text-sm">
              {file ? <span className="text-slate-100 break-all">{file.name} <span className="text-slate-500">({(file.size / 1024).toFixed(0)} KB)</span></span>
                : <span className="text-slate-400">Toca para elegir tu PDF (máx. {MAX_MB} MB)</span>}
            </div>
            <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={pickFile} />
          </label>
        </fieldset>

        <label className="flex items-start gap-2 text-xs text-slate-400 cursor-pointer">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
          <span>Autorizo el uso de mis datos únicamente para emitir mis facturas y darles seguimiento fiscal, conforme al aviso de privacidad del emisor.</span>
        </label>

        {error && <p className="text-sm text-red-400 flex items-start gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" /> {error}</p>}

        <button type="submit" disabled={sending} className="btn-primary w-full justify-center py-2.5 disabled:opacity-60">
          {sending ? 'Enviando…' : 'Enviar mis datos'}
        </button>
        <p className="text-[11px] text-slate-500 flex items-center gap-1.5 justify-center"><ShieldCheck size={12} /> Tus datos y tu archivo se envían cifrados y solo los ve el emisor.</p>
      </form>
    </Shell>
  );
}
