// Cliente HTTP con Axios: URL base, token de sesión y mensajes de error uniformes.
import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

let tokenActual = null;
let alExpirar = () => {};

/** El contexto de autenticación registra aquí el token y qué hacer cuando la sesión expira. */
export function configurarSesion(token, onExpira) {
  tokenActual = token;
  if (onExpira) alExpirar = onExpira;
}

// Interceptor de solicitud: agrega el token JWT a cada petición
api.interceptors.request.use((config) => {
  if (tokenActual) config.headers.Authorization = `Bearer ${tokenActual}`;
  return config;
});

// Interceptor de respuesta: cierra la sesión si el token expiró y normaliza el mensaje de error
api.interceptors.response.use(
  (respuesta) => respuesta,
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const status = error.response?.status;
    if (status === 401 && tokenActual) alExpirar();
    const datos = error.response?.data?.error;
    const mensaje = datos?.mensaje
      ?? (error.code === 'ECONNABORTED' ? 'El servidor tardó demasiado en responder' : 'No hay conexión con el servidor');
    return Promise.reject(Object.assign(new Error(mensaje), { status, codigo: datos?.codigo, detalles: datos?.detalles }));
  },
);
