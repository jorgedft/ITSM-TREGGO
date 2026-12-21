import { Navigate } from 'react-router-dom';
import { useRole } from '../../hooks/useRole';

// Ruta raíz ("/", también tras iniciar sesión): cada rol aterriza en su módulo.
// Finanzas y Ejecutivo Ventas van directo a SEVEN EV; el resto al Dashboard.
export function HomeRedirect() {
    const { isSevenOnly } = useRole();
    return <Navigate to={isSevenOnly ? '/seven-ev' : '/dashboard'} replace />;
}
