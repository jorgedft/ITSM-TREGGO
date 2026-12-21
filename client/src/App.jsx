import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { Layout } from './components/layout/Layout';

import Login from './pages/auth/Login';
import ResetPassword from './pages/auth/ResetPassword';

import AssetList from './pages/itam/AssetList';
import AssetForm from './pages/itam/AssetForm';
import AssetDetail from './pages/itam/AssetDetail';
import PhoneList from './pages/itam/PhoneList';
import PhoneForm from './pages/itam/PhoneForm';

import TicketList from './pages/helpdesk/TicketList';
import TicketForm from './pages/helpdesk/TicketForm';
import TicketDetail from './pages/helpdesk/TicketDetail';

import LicenseList from './pages/licencias/LicenseList';
import LicenseForm from './pages/licencias/LicenseForm';
import MaintenanceLog from './pages/licencias/MaintenanceLog';
import IpManagement from './pages/network/IpManagement';
import CredentialList from './pages/vault/CredentialList';
import MaintenanceList from './pages/maintenance/MaintenanceList';

import DashboardRouter from './pages/DashboardRouter';
import Colaboradores from './pages/rh/Colaboradores';
import Asistencia from './pages/rh/Asistencia';
import Vacaciones from './pages/rh/Vacaciones';
import Nominas from './pages/rh/Nominas';
import Reclutamiento from './pages/rh/Reclutamiento';
import Administracion from './pages/admin/Administracion';
import FormatosFacturas from './pages/admin/FormatosFacturas';
import RegistrosTI from './pages/admin/RegistrosTI';
import Cotizaciones from './pages/admin/Cotizaciones';
import SevenEV from './pages/seven/SevenEV';
import { HomeRedirect } from './components/layout/HomeRedirect';
import { RoleRoute } from './components/layout/RoleRoute';

import FacturacionPublica from './pages/billing/FacturacionPublica';
import NotFound from './pages/NotFound';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 4000 }} />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/facturacion/:token" element={<FacturacionPublica />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route index element={<HomeRedirect />} />
              <Route path="dashboard" element={<DashboardRouter />} />

              <Route path="rh/colaboradores" element={<Colaboradores />} />
              <Route path="rh/asistencia" element={<Asistencia />} />
              <Route path="rh/vacaciones" element={<Vacaciones />} />
              <Route path="rh/nominas" element={<Nominas />} />
              <Route path="rh/reclutamiento" element={<Reclutamiento />} />

              <Route path="assets" element={<RoleRoute><AssetList /></RoleRoute>} />
              <Route path="assets/new" element={<RoleRoute><AssetForm /></RoleRoute>} />
              <Route path="assets/:id" element={<RoleRoute><AssetDetail /></RoleRoute>} />
              <Route path="assets/:id/edit" element={<RoleRoute><AssetForm /></RoleRoute>} />

              <Route path="phones" element={<RoleRoute><PhoneList /></RoleRoute>} />
              <Route path="phones/new" element={<RoleRoute><PhoneForm /></RoleRoute>} />
              <Route path="phones/:id/edit" element={<RoleRoute><PhoneForm /></RoleRoute>} />

              <Route path="tickets" element={<TicketList />} />
              <Route path="tickets/new" element={<TicketForm />} />
              <Route path="tickets/:id" element={<TicketDetail />} />

              <Route path="licenses" element={<RoleRoute><LicenseList /></RoleRoute>} />
<Route path="licenses/new" element={<RoleRoute><LicenseForm /></RoleRoute>} />
<Route path="network" element={<RoleRoute><IpManagement /></RoleRoute>} />
<Route path="vault" element={<RoleRoute><CredentialList /></RoleRoute>} />
<Route path="maintenance" element={<RoleRoute><MaintenanceList /></RoleRoute>} />

              <Route path="seven-ev" element={<RoleRoute roles={['finanzas', 'ejecutivo_ventas', 'ventas']}><SevenEV /></RoleRoute>} />

              <Route path="admin" element={<RoleRoute><Administracion /></RoleRoute>} />
              <Route path="admin/formatos" element={<RoleRoute><FormatosFacturas /></RoleRoute>} />
              <Route path="admin/registros-ti" element={<RoleRoute><RegistrosTI /></RoleRoute>} />
              <Route path="admin/cotizaciones" element={<RoleRoute><Cotizaciones /></RoleRoute>} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}