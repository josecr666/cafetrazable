import { describe, expect, it } from 'vitest';
import { authReducer } from '../context/AuthContext.jsx';
import { formatoKilos, formatoPesos } from '../utils/formato.js';

describe('authReducer', () => {
  const inicial = { usuario: null, token: null, estado: 'anonimo', error: null };

  it('guarda el usuario y el token al iniciar sesión', () => {
    const usuario = { id: 1, nombre: 'Recepción', rol: 'recepcion' };
    const estado = authReducer(inicial, { type: 'SESION_INICIADA', usuario, token: 'abc' });
    expect(estado).toEqual({ usuario, token: 'abc', estado: 'autenticado', error: null });
  });

  it('no muta el estado anterior', () => {
    const antes = { ...inicial };
    authReducer(inicial, { type: 'INICIANDO' });
    expect(inicial).toEqual(antes);
  });

  it('al cerrar sesión limpia el usuario y conserva el motivo', () => {
    const estado = authReducer({ usuario: { id: 1 }, token: 't', estado: 'autenticado', error: null },
      { type: 'SESION_CERRADA', motivo: 'Sesión expirada' });
    expect(estado.usuario).toBeNull();
    expect(estado.error).toBe('Sesión expirada');
  });
});

describe('formatos colombianos', () => {
  it('formatea pesos sin decimales', () => {
    expect(formatoPesos(5724674).replace(/\s/g, ' ')).toMatch(/5\.724\.674/);
  });
  it('formatea kilos con coma decimal', () => {
    expect(formatoKilos(245.74)).toBe('245,74 kg');
  });
});
