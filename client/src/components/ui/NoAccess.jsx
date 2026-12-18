import { Lock } from 'lucide-react';

export default function NoAccess() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card max-w-md w-full text-center space-y-3 py-10">
        <Lock size={40} className="mx-auto text-amber-400" />
        <h1 className="text-xl font-bold text-slate-100">Sin permiso de acceso</h1>
        <p className="text-sm text-slate-400">Tu rol no tiene acceso a esta sección. Puedes trabajar desde el módulo SEVEN EV del menú.</p>
      </div>
    </div>
  );
}
