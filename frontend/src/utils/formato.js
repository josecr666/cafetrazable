// Formatos colombianos para moneda, números y fechas.
const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
const fecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium' });
const fechaHora = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

export const formatoPesos = (v) => pesos.format(Number(v ?? 0));
export const formatoKilos = (v) => `${numero.format(Number(v ?? 0))} kg`;
export const formatoNumero = (v) => numero.format(Number(v ?? 0));
export const formatoFecha = (v) => (v ? fecha.format(new Date(String(v).length === 10 ? `${v}T12:00:00` : v)) : '');
export const formatoFechaHora = (v) => (v ? fechaHora.format(new Date(v)) : '');

export const ETIQUETA_ROL = { admin: 'Administración', recepcion: 'Recepción', asociado: 'Asociado' };
