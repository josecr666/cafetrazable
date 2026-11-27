// Estado global de la sesión con Context API + useReducer.
import { createContext, useCallback, useEffect, useMemo, useReducer } from 'react';
import { configurarSesion } from '../api/cliente.js';
import { authApi } from '../api/servicios.js';

const CLAVE = 'cafetrazable.sesion';
export const AuthContext = createContext(null);

const estadoInicial = { usuario: null, token: null, estado: 'verificando', error: null };

/** Reductor puro: recibe el estado y una acción, y devuelve el nuevo estado sin mutarlo. */
export function authReducer(estado, accion) {
  switch (accion.type) {
    case 'INICIANDO':
      return { ...estado, estado: 'iniciando', error: null };
    case 'SESION_INICIADA':
      return { usuario: accion.usuario, token: accion.token, estado: 'autenticado', error: null };
    case 'ERROR':
      return { ...estado, estado: 'anonimo', error: accion.error };
    case 'SESION_CERRADA':
      return { ...estadoInicial, estado: 'anonimo', error: accion.motivo ?? null };
    default:
      throw new Error(`Acción desconocida: ${accion.type}`);
  }
}

function leerSesionGuardada() {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [estado, despachar] = useReducer(authReducer, estadoInicial);

  const cerrarSesion = useCallback((motivo) => {
    // Revoca el token en el servidor (si ya expiró, el error se ignora) y limpia la sesión local
    const token = leerSesionGuardada()?.token;
    if (token && !motivo) authApi.salir(token).catch(() => {});
    sessionStorage.removeItem(CLAVE);
    configurarSesion(null);
    despachar({ type: 'SESION_CERRADA', motivo });
  }, []);

  // Al cargar la aplicación, valida contra el servidor la sesión guardada en esta pestaña
  useEffect(() => {
    const guardada = leerSesionGuardada();
    if (!guardada?.token) {
      despachar({ type: 'SESION_CERRADA' });
      return;
    }
    configurarSesion(guardada.token, () => cerrarSesion('Su sesión expiró. Inicie sesión de nuevo.'));
    authApi
      .yo()
      .then((usuario) => despachar({ type: 'SESION_INICIADA', usuario, token: guardada.token }))
      .catch(() => cerrarSesion());
  }, [cerrarSesion]);

  const iniciarSesion = useCallback(async (email, password) => {
    despachar({ type: 'INICIANDO' });
    try {
      const { token, usuario } = await authApi.login(email, password);
      sessionStorage.setItem(CLAVE, JSON.stringify({ token }));
      configurarSesion(token, () => cerrarSesion('Su sesión expiró. Inicie sesión de nuevo.'));
      despachar({ type: 'SESION_INICIADA', usuario, token });
      return usuario;
    } catch (error) {
      despachar({ type: 'ERROR', error: error.message });
      return null;
    }
  }, [cerrarSesion]);

  // useMemo evita que todos los consumidores se vuelvan a renderizar si el estado no cambió
  const valor = useMemo(() => ({ ...estado, iniciarSesion, cerrarSesion }), [estado, iniciarSesion, cerrarSesion]);
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
