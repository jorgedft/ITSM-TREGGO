import { Zap } from 'lucide-react';
import BillingTab from './BillingTab';

export default function SevenEV() {
  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <Zap className="text-brand-500" /> SEVEN EV
        </h1>
        <p className="text-sm text-slate-400">Formulario para facturación: genera enlaces para tus clientes, revisa los datos y constancias que envían y pásalos a Clientes.</p>
      </div>
      <BillingTab />
    </div>
  );
}
