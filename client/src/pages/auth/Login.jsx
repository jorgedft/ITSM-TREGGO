import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { Lock, Mail, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Login() {
    const { signIn }  = useAuth();
    const navigate    = useNavigate();
    const [apiError, setApiError]   = useState('');
    const [loading,  setLoading]    = useState(false);
    const [errorKey, setErrorKey]   = useState(0); // reinicia la animación de sacudida en cada error
    const { register, handleSubmit, formState: { errors } } = useForm();

    const onSubmit = async ({ email, password }) => {
        try {
            setApiError(''); setLoading(true);
            await signIn(email, password);
            navigate('/', { replace: true }); // la ruta raíz decide a dónde ir según el rol
        } catch (e) {
            setApiError(e.message || 'Credenciales inválidas');
            setErrorKey(k => k + 1);
        } finally { setLoading(false); }
    };

    return (
        <div className="relative min-h-screen flex items-center justify-center bg-slate-900 px-4 overflow-hidden">
            {/* Fondo decorativo ambiental (igual que el Dashboard) */}
            <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
                <div className="absolute -top-24 -left-24 w-96 h-96 bg-sky-600/20 rounded-full blur-3xl dash-float" />
                <div className="absolute top-1/3 -right-24 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl dash-float" style={{ animationDelay: '-6s' }} />
                <div className="absolute bottom-0 left-1/4 w-80 h-80 bg-emerald-600/10 rounded-full blur-3xl dash-float" style={{ animationDelay: '-12s' }} />
                <div className="absolute inset-0 login-grid" />
            </div>

            <div className="w-full max-w-md dash-pop">
                <div className="login-card-wrap shadow-2xl shadow-sky-950/50">
                  <div className="login-card-inner p-8">
                    <div className="text-center mb-8">
                        {/* Contenedor del Logo de la Empresa */}
                        <div className="relative inline-flex items-center justify-center mb-4 dash-rise">
                            <span className="absolute inset-0 -m-3 rounded-full bg-sky-500/30 blur-2xl login-logo-glow" />
                            <img
                                src="/logo.png"
                                alt="Logo Empresa"
                                className="relative h-16 w-auto object-contain"
                            />
                        </div>
                        <h1 className="text-2xl font-bold text-slate-100 dash-rise" style={{ animationDelay: '80ms' }}>ITSM — Gestión TI</h1>
                        <p className="text-slate-400 text-sm mt-1 dash-rise" style={{ animationDelay: '140ms' }}>
                            Departamento de Tecnología
                        </p>
                    </div>

                    {apiError && (
                        <div key={errorKey} role="alert"
                             className="login-shake flex items-center gap-2 bg-red-950/60 border border-red-800
                                        text-red-400 px-4 py-3 rounded-xl mb-5 text-sm">
                            <AlertCircle size={16} className="shrink-0" />
                            {apiError}
                        </div>
                    )}

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                        <div className="dash-rise" style={{ animationDelay: '200ms' }}>
                            <label className="label">Correo electrónico</label>
                            <div className="relative login-field">
                                <Mail size={15}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input type="email" className="input-field pl-9"
                                    placeholder="usuario@empresa.com"
                                    {...register('email', { required: 'Requerido' })} />
                            </div>
                            {errors.email && (
                                <p className="text-xs text-red-400 mt-1">{errors.email.message}</p>
                            )}
                        </div>

                        <div className="dash-rise" style={{ animationDelay: '260ms' }}>
                            <label className="label">Contraseña</label>
                            <div className="relative login-field">
                                <Lock size={15}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input type="password" className="input-field pl-9"
                                    placeholder="••••••••"
                                    {...register('password', { required: 'Requerido' })} />
                            </div>
                            {errors.password && (
                                <p className="text-xs text-red-400 mt-1">{errors.password.message}</p>
                            )}
                        </div>

                        <div className="flex justify-end dash-rise" style={{ animationDelay: '300ms' }}>
                            <Link to="/reset-password"
                                className="text-xs text-sky-400 hover:text-sky-300 hover:underline">
                                ¿Olvidaste tu contraseña?
                            </Link>
                        </div>

                        <button type="submit" disabled={loading}
                                className="btn-primary login-btn w-full dash-rise"
                                style={{ animationDelay: '340ms' }}>
                            {loading
                                ? <span className="h-4 w-4 animate-spin rounded-full
                                                   border-2 border-white border-t-transparent" />
                                : 'Iniciar sesión'}
                        </button>
                    </form>
                  </div>
                </div>
                <p className="text-center text-xs text-slate-500 mt-6">
                    © {new Date().getFullYear()} Departamento de TI TREGGO — Todos los derechos reservados
                </p>
            </div>
        </div>
    );
}