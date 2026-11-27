// Error de aplicación con código HTTP y un código legible por el cliente.
export class AppError extends Error {
  constructor(status, codigo, mensaje, detalles = undefined) {
    super(mensaje);
    this.name = 'AppError';
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export const noEncontrado = (recurso) => new AppError(404, 'NO_ENCONTRADO', `${recurso} no existe`);
export const conflicto = (mensaje) => new AppError(409, 'CONFLICTO', mensaje);
