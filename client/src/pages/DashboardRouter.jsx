import { Navigate } from 'react-router-dom';
import { useRole } from '../hooks/useRole';
import Dashboard from './Dashboard';
import DashboardRH from './DashboardRH';

export default function DashboardRouter() {
    const { isRH, isCxP } = useRole();
    // Cuentas por pagar solo trabaja en SEVEN EV: no tiene dashboard.
    if (isCxP) return <Navigate to="/seven-ev" replace />;
    return isRH ? <DashboardRH /> : <Dashboard />;
}
