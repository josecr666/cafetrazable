import { useCallback, useEffect, useState } from 'react';

/**
 * Carga datos de la API con useEffect y expone { datos, error, cargando, recargar }.
 * Cancela la petición si el componente se desmonta o cambian las dependencias (AbortController),
 * para no actualizar el estado con respuestas viejas.
 */
export function useApi(solicitud, dependencias = []) {
  const [estado, setEstado] = useState({ datos: null, error: null, cargando: true });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controlador = new AbortController();
    setEstado((e) => ({ ...e, cargando: true, error: null }));
    solicitud(controlador.signal)
      .then((datos) => setEstado({ datos, error: null, cargando: false }))
      .catch((error) => {
        if (!controlador.signal.aborted) setEstado({ datos: null, error, cargando: false });
      });
    return () => controlador.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencias, version]);

  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  return { ...estado, recargar };
}

/** Devuelve el valor solo cuando deja de cambiar durante `ms` milisegundos (evita peticiones en cada tecla). */
export function useDebounce(valor, ms = 400) {
  const [diferido, setDiferido] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setDiferido(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return diferido;
}
