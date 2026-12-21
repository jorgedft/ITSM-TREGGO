import { useRole } from '../hooks/useRole';
import NoAccess from '../components/ui/NoAccess';
import Dashboard from './Dashboard';
import DashboardRH from './DashboardRH';

export default function DashboardRouter() {
    const { isRH, isSevenOnly } = useRole();
    // Finanzas / Ejecutivo Ventas / Ventas solo acceden a SEVEN EV.
    if (isSevenOnly) return <NoAccess />;
    return isRH ? <DashboardRH /> : <Dashboard />;
}
