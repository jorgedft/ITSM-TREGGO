import { useAuth } from '../context/AuthContext';

export const ROLE_LABELS = { admin: 'Admin', ti: 'TI', rh: 'RH', finanzas: 'Finanzas', ejecutivo_ventas: 'Ejecutivo Ventas', ventas: 'Ventas' };

// admin y ti tienen acceso total a todos los módulos (TI y RH).
// rh tiene acceso total a RH y solo lectura en los módulos de TI.
export function useRole() {
    const { profile } = useAuth();
    const role = profile?.role ?? null;
    const isAdmin = role === 'admin';
    const isTI = role === 'ti';
    const isRH = role === 'rh';
    const isFinanzas = role === 'finanzas';
    const isEjecutivoVentas = role === 'ejecutivo_ventas';
    const isVentas = role === 'ventas';
    // Finanzas, Ejecutivo Ventas y Ventas: solo acceden a SEVEN EV (ven el resto del menú bloqueado).
    const isSevenOnly = isFinanzas || isEjecutivoVentas || isVentas;
    const canManageTI = isAdmin || isTI;
    const canManageRH = isAdmin || isTI || isRH;
    // Módulo SEVEN EV (facturación): admin, ti y cuentas por pagar.
    const canSeeSevenEV = isAdmin || isTI || isSevenOnly;

    return { role, isAdmin, isTI, isRH, isFinanzas, isEjecutivoVentas, isVentas, isSevenOnly, canManageTI, canManageRH, canSeeSevenEV };
}
