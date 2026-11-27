import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { Cargando } from './comunes.jsx';

/** Protege un grupo de rutas: exige sesión y, si se indican, roles específicos. */
export default function RutaProtegida({ roles }) {
  const { usuario, estado } = useAuth();
  const ubicacion = useLocation();
  if (estado === 'verificando') return <Cargando texto="Verificando la sesión…" />;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  if (roles && !roles.includes(usuario.rol)) {
    return <Navigate to={usuario.rol === 'asociado' ? '/mi-cuenta' : '/'} replace />;
  }
  return <Outlet />;
}
