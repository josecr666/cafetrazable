// Componentes de presentación reutilizables.
export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div className="cargando" role="status" aria-live="polite">
      <span className="giro" aria-hidden="true" />
      {texto}
    </div>
  );
}

export function Aviso({ tipo = 'error', children }) {
  if (!children) return null;
  return (
    <div className={`aviso aviso-${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function ErrorApi({ error, alReintentar }) {
  if (!error) return null;
  return (
    <Aviso>
      {error.message}
      {error.detalles?.length > 0 && (
        <ul>{error.detalles.map((d) => <li key={d.campo}>{d.campo}: {d.mensaje}</li>)}</ul>
      )}
      {alReintentar && <button type="button" className="enlace" onClick={alReintentar}>Reintentar</button>}
    </Aviso>
  );
}

export function Indicador({ titulo, valor, detalle }) {
  return (
    <div className="indicador">
      <span className="indicador-titulo">{titulo}</span>
      <strong className="indicador-valor">{valor}</strong>
      {detalle && <span className="indicador-detalle">{detalle}</span>}
    </div>
  );
}

const COLOR_ESTADO = { liquidada: 'ambar', pagada: 'verde', anulada: 'gris', abierto: 'ambar', vendido: 'verde' };

export function Estado({ valor }) {
  return <span className={`chip chip-${COLOR_ESTADO[valor] ?? 'gris'}`}>{valor}</span>;
}

export function Paginacion({ pagina, tamano, total, alCambiar }) {
  const paginas = Math.max(1, Math.ceil(total / tamano));
  if (paginas <= 1) return null;
  return (
    <nav className="paginacion" aria-label="Paginación">
      <button type="button" className="boton secundario" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>
        Anterior
      </button>
      <span>Página {pagina} de {paginas}</span>
      <button type="button" className="boton secundario" disabled={pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>
        Siguiente
      </button>
    </nav>
  );
}
