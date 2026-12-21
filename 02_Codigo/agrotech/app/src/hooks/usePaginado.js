import { useCallback, useRef, useState } from 'react';

/**
 * R-29 (AT-05-002): listados que la API entrega por páginas (`{ pagina, hayMas }`).
 * `pedir(pagina)` devuelve `{ items, hayMas }`. `recargar()` vuelve a la primera página; `cargarMas()` añade la siguiente
 * sin duplicar (por `clave`). Una respuesta que llega tarde de una recarga anterior se descarta.
 */
export function usePaginado(pedir, { clave = (x) => x.id } = {}) {
  const [items, setItems] = useState(null);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const pagina = useRef(1);
  const turno = useRef(0);
  const enCurso = useRef(null);

  const recargar = useCallback(async () => {
    const mio = ++turno.current;
    setCargando(true);
    setCargandoMas(false);
    try {
      const r = await pedir(1);
      if (mio !== turno.current) return r;
      pagina.current = 1;
      setItems(r.items);
      setHayMas(!!r.hayMas);
      return r;
    } finally {
      if (mio === turno.current) setCargando(false);
    }
  }, [pedir]);

  const cargarMas = useCallback(async () => {
    if (!hayMas || cargando) return;
    const mio = turno.current;
    if (enCurso.current === mio) return;
    enCurso.current = mio;
    setCargandoMas(true);
    try {
      const r = await pedir(pagina.current + 1);
      if (mio !== turno.current) return;
      pagina.current += 1;
      setItems((previos) => {
        const vistos = new Set((previos || []).map(clave));
        return [...(previos || []), ...r.items.filter((x) => !vistos.has(clave(x)))];
      });
      setHayMas(!!r.hayMas);
    } catch (err) {
      if (mio === turno.current) throw err;
    } finally {
      if (mio === turno.current) {
        enCurso.current = null;
        setCargandoMas(false);
      }
    }
  }, [pedir, hayMas, cargando, clave]);

  return { items, setItems, hayMas, cargando, cargandoMas, recargar, cargarMas };
}
