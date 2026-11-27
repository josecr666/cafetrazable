// Funciones de acceso a la API REST, agrupadas por recurso. Cada una devuelve directamente los datos.
import { api } from './cliente.js';

const datos = (promesa) => promesa.then((r) => r.data);

export const authApi = {
  login: (email, password) => datos(api.post('/auth/login', { email, password })),
  yo: () => datos(api.get('/auth/me')),
  // el token se envía explícitamente porque la sesión local se limpia de inmediato
  salir: (token) => datos(api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } })),
};

export const asociadosApi = {
  listar: (params, signal) => datos(api.get('/asociados', { params, signal })),
  obtener: (id, signal) => datos(api.get(`/asociados/${id}`, { signal })),
  crear: (asociado) => datos(api.post('/asociados', asociado)),
  crearFinca: (id, finca) => datos(api.post(`/asociados/${id}/fincas`, finca)),
  crearCredito: (id, credito) => datos(api.post(`/asociados/${id}/creditos`, credito)),
};

export const preciosApi = {
  hoy: (signal) => datos(api.get('/precios/hoy', { signal })),
  historial: (signal) => datos(api.get('/precios', { params: { limite: 15 }, signal })),
  publicar: (precio) => datos(api.post('/precios', precio)),
};

export const entregasApi = {
  simular: (entrega, signal) => datos(api.post('/entregas/simular', entrega, { signal })),
  crear: (entrega) => datos(api.post('/entregas', entrega)),
  listar: (params, signal) => datos(api.get('/entregas', { params, signal })),
  pagar: (id, medio) => datos(api.post(`/entregas/${id}/pago`, { medio })),
  anular: (id, motivo) => datos(api.post(`/entregas/${id}/anular`, { motivo })),
};

export const lotesApi = {
  listar: (signal) => datos(api.get('/lotes', { signal })),
  crear: (lote) => datos(api.post('/lotes', lote)),
  trazabilidad: (id, signal) => datos(api.get(`/lotes/${id}/trazabilidad`, { signal })),
  vender: (id, comprador) => datos(api.patch(`/lotes/${id}/venta`, { comprador })),
};

export const portalApi = { resumen: (signal) => datos(api.get('/portal/resumen', { signal })) };
export const reportesApi = { resumen: (params, signal) => datos(api.get('/reportes/resumen', { params, signal })) };
