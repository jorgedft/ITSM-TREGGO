import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Clock, Info, UploadCloud, Plus, Trash2, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { supabase } from '../../services/supabase';
import { REGIMENES, USOS_CFDI } from './satCatalogs';

// Identidad visual de SEVEN EV (sevenev.mx): verde #024B25, fondo #F3F4F1, Montserrat.
const MAX_MB = 5;
const EMPTY = { legal_name: '', rfc: '', fiscal_zip: '', address: '', contact_name: '', email: '', phone: '' };

const FIELD = 'w-full min-w-0 rounded-lg border border-[#C3CBC6] bg-white px-3 py-2.5 text-base sm:py-2 sm:text-sm text-[#0B0D0C] placeholder:text-[#5A625D]/60 focus:outline-none focus:border-[#024B25] focus:ring-2 focus:ring-[#024B25]/25';
const LABEL = 'block text-xs font-semibold text-[#2A302D] mb-1';
const BTN = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-lg bg-[#024B25] px-4 py-2.5 text-base sm:text-sm font-semibold text-white transition-colors hover:bg-[#013a1d] disabled:opacity-60';
const BTN_O = 'inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#024B25] px-3 py-1.5 text-sm font-semibold text-[#024B25] transition-colors hover:bg-[#024B25]/5';

const MESSAGES = {
  invalid: ['Enlace no válido', 'Revisa que hayas copiado el enlace completo o pide uno nuevo.'],
  expired: ['Este enlace venció', 'Pide a SEVEN EV que te envíe un enlace nuevo.'],
  revoked: ['Este enlace fue cancelado', 'Pide a SEVEN EV que te envíe un enlace nuevo.'],
  used: ['Ya recibimos tus datos', 'Este enlace ya fue utilizado. Si necesitas corregir algo, pide un enlace nuevo.'],
};

// Vigencia del enlace: se muestra arriba del formulario para que el cliente no la pase por alto.
function Vigencia({ expiresAt }) {
  if (!expiresAt) return null;
  const exp = new Date(expiresAt);
  const days = Math.ceil((exp - new Date()) / 86400000);
  const soon = days <= 2;
  const fecha = exp.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
  const hora = exp.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false });
  const resta = days <= 0 ? 'vence hoy' : days === 1 ? 'queda 1 día' : `quedan ${days} días`;
  return (
    <div role="status" className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${soon ? 'border-[#B42318]/40 bg-[#B42318]/5 text-[#B42318]' : 'border-[#8FC7A1] bg-[#024B25]/5 text-[#024B25]'}`}>
      <Clock size={18} className="mt-0.5 shrink-0" />
      <p>
        <b>Este enlace tiene vigencia:</b> vence el <b>{fecha}</b> a las {hora} h ({resta}).
        {' '}Envía tus datos antes de esa fecha{soon ? '; ¡está por vencer!' : '.'}
      </p>
    </div>
  );
}

// Documentos legales publicados en sevenev.mx (se abren en pestaña nueva para no perder lo capturado).
const AVISO_URL = 'https://sevenev.mx/aviso-de-privacidad';
const TERMINOS_URL = 'https://sevenev.mx/terminos';
const LEGAL_LINK = 'font-semibold text-[#024B25] underline underline-offset-2';

// WhatsApp de contacto (México: 52 + 10 dígitos) con el mensaje ya escrito.
const WHATSAPP_URL = `https://wa.me/524444818353?text=${encodeURIComponent('Tengo dudas sobre mi facturación sobre mi vehículo SEVEN EV')}`;

// Leyenda sobre la forma de pago (PPD / PUE) de la factura.
function LeyendaPago() {
  return (
    <div role="note" className="flex items-start gap-2 rounded-xl border border-[#C3CBC6] bg-[#F3F4F1] p-3 text-sm text-[#2A302D]">
      <Info size={18} className="mt-0.5 shrink-0 text-[#024B25]" />
      <p>
        Si tu Carrito no ha sido liquidado al momento de solicitar la factura por default se facturará en <b>PPD</b>.
        {' '}Si deseas que tu factura sea <b>PUE</b> debe estar liquidado al momento de solicitar la misma.
        <br />
        Cualquier duda puede llamar o escribirnos al{' '}
        <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap font-bold text-[#024B25] underline underline-offset-2">444 481 8353</a>.
      </p>
    </div>
  );
}

function Header() {
  return (
    <div className="text-center space-y-3">
      <a href="https://sevenev.mx/" target="_blank" rel="noopener noreferrer" title="Ir a sevenev.mx" className="inline-block">
        <img src="/seven-ev-logo.png" alt="SEVEN Electric Vehicles" width="792" height="209" className="mx-auto h-11 w-auto max-w-full sm:h-16" />
      </a>
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-wide text-[#024B25]">SEVEN EV</h1>
        <p className="text-sm font-semibold text-[#2A302D]">Formulario para Facturación</p>
      </div>
    </div>
  );
}

function Shell({ children }) {
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'SEVEN EV — Formulario para Facturación';
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(link);

    // Ícono de la pestaña: el de SEVEN solo mientras está abierto el formulario (luego se restaura el de TREGGO).
    const prevIcons = [...document.head.querySelectorAll('link[rel~="icon"]')];
    prevIcons.forEach((el) => el.remove());
    const sevenIcons = [['16x16', '/seven-favicon-16.png'], ['32x32', '/seven-favicon-32.png']].map(([sizes, href]) => {
      const el = document.createElement('link');
      el.rel = 'icon'; el.type = 'image/png'; el.sizes = sizes; el.href = href;
      document.head.appendChild(el);
      return el;
    });

    return () => {
      document.title = prevTitle;
      link.remove();
      sevenIcons.forEach((el) => el.remove());
      prevIcons.forEach((el) => document.head.appendChild(el));
    };
  }, []);

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#F3F4F1] px-3 pt-6 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-8 text-[#0B0D0C]" style={{ fontFamily: "Montserrat, system-ui, sans-serif" }}>
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <Header />
        {children}
        <footer className="space-y-1 text-center text-[11px] text-[#5A625D]">
          <p>
            <a href={AVISO_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[#024B25]">Aviso de privacidad</a>
            {' · '}
            <a href={TERMINOS_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[#024B25]">Términos y condiciones</a>
          </p>
          <p>© SEVEN Electric Vehicles</p>
        </footer>
      </div>
    </div>
  );
}

function Notice({ icon: Icon, tone, title, text }) {
  return (
    <Shell>
      <div className="rounded-2xl border border-[#DDE2DE] bg-white p-8 text-center space-y-3 shadow-sm">
        <Icon size={40} className={`mx-auto ${tone}`} />
        <h2 className="text-lg font-bold text-[#0B0D0C]">{title}</h2>
        <p className="text-sm text-[#5A625D]">{text}</p>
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
    if (!head.startsWith('%PDF')) return setError('Solo se acepta formato PDF: adjunta tu Constancia de Situación Fiscal en PDF.');
    setFile(f);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (regimes.some((r) => !r.code)) return setError('Elige el régimen fiscal en cada opción o quita las filas vacías.');
    if (!file) return setError('Adjunta tu Constancia de Situación Fiscal en formato PDF.');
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
    return <Shell><p className="text-center text-[#5A625D]">Cargando…</p></Shell>;
  }
  if (done) {
    return <Notice icon={CheckCircle2} tone="text-[#3FB872]" title="¡Gracias! Recibimos tus datos"
      text="Con esta información prepararemos tu factura. Puedes cerrar esta página." />;
  }
  if (link.status !== 'ok') {
    const [title, text] = MESSAGES[link.status] || MESSAGES.invalid;
    return <Notice icon={AlertTriangle} tone="text-[#B42318]" title={title} text={text} />;
  }

  const taken = regimes.map((r) => r.code);
  const legend = 'text-sm font-bold text-[#024B25] mb-2 pb-1 border-b border-[#DDE2DE] w-full';

  return (
    <Shell>
      <form onSubmit={submit} className="rounded-2xl border border-[#DDE2DE] bg-white p-4 sm:p-8 space-y-6 sm:space-y-7 shadow-sm">
        <Vigencia expiresAt={link.expires_at} />
        <LeyendaPago />

        <p className="text-sm text-[#5A625D]">
          {link.client_label ? <>Hola, <b className="text-[#0B0D0C]">{link.client_label}</b>. </> : null}
          Llena tus datos fiscales y adjunta tu Constancia de Situación Fiscal para que podamos emitir tu factura.
        </p>

        <fieldset className="space-y-4">
          <legend className={legend}>Datos fiscales</legend>
          <div><label className={LABEL}>Nombre o razón social * <span className="font-normal text-[#5A625D]">(tal como aparece en tu constancia)</span></label>
            <input required maxLength={200} className={FIELD} value={form.legal_name} onChange={set('legal_name')} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className={LABEL}>RFC *</label>
              <input required maxLength={13} className={`${FIELD} uppercase`} value={form.rfc} onChange={set('rfc')} /></div>
            <div><label className={LABEL}>Código postal fiscal *</label>
              <input required inputMode="numeric" maxLength={5} pattern="[0-9]{5}" className={FIELD} value={form.fiscal_zip} onChange={set('fiscal_zip')} /></div>
          </div>
          <div><label className={LABEL}>Domicilio fiscal * <span className="font-normal text-[#5A625D]">(calle, número, colonia, municipio, estado)</span></label>
            <textarea required rows={2} maxLength={300} className={FIELD} value={form.address} onChange={set('address')} /></div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className={legend}>Régimen fiscal con el que quieres que te facturemos</legend>
          <p className="text-xs text-[#5A625D]">Puedes indicar hasta 3 opciones, de la más a la menos preferida. Tu régimen aparece en tu constancia.</p>
          {regimes.map((r, i) => (
            <div key={i} className="rounded-xl border border-[#DDE2DE] bg-[#F3F4F1] p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#024B25]">Opción {i + 1}{i === 0 ? ' (preferida)' : ''}</span>
                {regimes.length > 1 && (
                  <button type="button" onClick={() => setRegimes((rs) => rs.filter((_, idx) => idx !== i))} className="text-[#5A625D] hover:text-[#B42318]" aria-label="Quitar opción"><Trash2 size={15} /></button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-3">
                <div><label className={LABEL}>Régimen fiscal *</label>
                  <select required className={FIELD} value={r.code} onChange={(e) => setReg(i, 'code', e.target.value)}>
                    <option value="">Selecciona…</option>
                    {REGIMENES.map(([c, n]) => (<option key={c} value={c} disabled={taken.includes(c) && r.code !== c}>{c} – {n}</option>))}
                  </select></div>
                <div><label className={LABEL}>Uso de CFDI *</label>
                  <select required className={FIELD} value={r.cfdi_use} onChange={(e) => setReg(i, 'cfdi_use', e.target.value)}>
                    {USOS_CFDI.map(([c, n]) => (<option key={c} value={c}>{c} – {n}</option>))}
                  </select></div>
              </div>
            </div>
          ))}
          {regimes.length < 3 && (
            <button type="button" onClick={() => setRegimes((rs) => [...rs, { code: '', cfdi_use: 'G03' }])} className={BTN_O}>
              <Plus size={15} /> Agregar otro régimen
            </button>
          )}
        </fieldset>

        <fieldset className="space-y-4">
          <legend className={legend}>Contacto</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className={LABEL}>Nombre de contacto</label><input maxLength={120} className={FIELD} value={form.contact_name} onChange={set('contact_name')} /></div>
            <div><label className={LABEL}>Teléfono</label><input maxLength={30} className={FIELD} value={form.phone} onChange={set('phone')} /></div>
          </div>
          <div><label className={LABEL}>Correo para enviarte la factura *</label>
            <input required type="email" maxLength={200} className={FIELD} value={form.email} onChange={set('email')} /></div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className={legend}>Constancia de Situación Fiscal (PDF) *</legend>
          <label className="flex min-h-[64px] items-center gap-3 rounded-xl border-2 border-dashed border-[#8FC7A1] bg-[#F3F4F1] p-4 cursor-pointer transition-colors hover:border-[#024B25]">
            <UploadCloud className="shrink-0 text-[#024B25]" />
            <div className="min-w-0 text-sm">
              {file ? <span className="break-all font-medium text-[#0B0D0C]">{file.name} <span className="font-normal text-[#5A625D]">({(file.size / 1024).toFixed(0)} KB)</span></span>
                : <span className="text-[#2A302D]">Toca para elegir tu archivo PDF</span>}
            </div>
            <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={pickFile} />
          </label>
          <p className="text-xs font-semibold text-[#024B25]">Solo se acepta formato PDF (máximo {MAX_MB} MB).</p>
        </fieldset>

        <label className="flex items-start gap-3 text-xs text-[#5A625D] cursor-pointer py-1">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#024B25]" />
          <span>
            He leído el{' '}
            <a href={AVISO_URL} target="_blank" rel="noopener noreferrer" className={LEGAL_LINK}>aviso de privacidad</a>
            {' '}de SEVEN EV y autorizo el uso de mis datos únicamente para emitir mis facturas y darles seguimiento fiscal.
          </span>
        </label>

        {error && <p className="flex items-start gap-2 text-sm font-medium text-[#B42318]"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}</p>}

        <button type="submit" disabled={sending} className={`${BTN} w-full`}>
          {sending ? 'Enviando…' : 'Enviar mis datos'}
        </button>
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#5A625D]"><ShieldCheck size={12} /> Tus datos y tu archivo se envían cifrados y solo los ve SEVEN EV.</p>
      </form>
    </Shell>
  );
}
