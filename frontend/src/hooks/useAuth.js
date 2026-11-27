import { useContext } from 'react';
import { AuthContext } from '../context/AuthContext.jsx';

/** Acceso al contexto de sesión desde cualquier componente (useContext). */
export function useAuth() {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return contexto;
}
