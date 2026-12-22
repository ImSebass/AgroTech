/**
 * AT-08-001 · Revisión automática de cada pantalla capturada en roles.spec.js:
 *   - controles sin nombre accesible o con área táctil menor de 48 × 48 (los campos de texto: solo alto);
 *   - texto recortado o solapado y elementos que se salen por los lados (desbordes).
 * Mismos criterios que e2e/ui/diseno.spec.js (AT-07-001), reunidos aquí para recorrer todas las rutas.
 */
const TOQUE_MINIMO = 48;

async function revisarAccesibilidad(page) {
  return page.$$eval('[role="button"], [role="radio"], [role="checkbox"], [role="switch"], [role="link"], input, textarea', (els, minimo) => els
    .filter((e) => e.offsetParent !== null)
    .map((e) => {
      const r = e.getBoundingClientRect();
      const nombre = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim();
      const campo = e.tagName === 'INPUT' || e.tagName === 'TEXTAREA';
      const pequeno = r.height + 0.5 < minimo || (!campo && r.width + 0.5 < minimo);
      return { nombre: nombre.slice(0, 60), alto: Math.round(r.height), ancho: Math.round(r.width), sinNombre: !nombre, pequeno };
    })
    .filter((c) => c.sinNombre || c.pequeno), TOQUE_MINIMO);
}

async function revisarDesbordes(page) {
  return page.evaluate(() => {
    const desplazada = document.documentElement.scrollWidth > window.innerWidth + 1;
    window.scrollTo(0, window.scrollY);
    const hallados = [];
    for (const e of document.querySelectorAll('body *')) {
      if (e.offsetParent === null || !e.textContent.trim()) continue;
      const s = getComputedStyle(e);
      const ocultaX = ['hidden', 'clip'].includes(s.overflowX);
      const ocultaY = ['hidden', 'clip'].includes(s.overflowY);
      const cortaX = ocultaX && e.scrollWidth > e.clientWidth + 1;
      const cortaY = ocultaY && e.scrollHeight > e.clientHeight + 1;
      if (cortaX || cortaY || (s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1)) {
        hallados.push({ texto: e.textContent.trim().slice(0, 60), eje: cortaX ? 'horizontal' : 'vertical' });
      }
    }
    const fuera = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1); };
    const enFranjaDesplazable = (e) => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true;
      }
      return false;
    };
    for (const e of document.querySelectorAll('body *')) {
      if (e.offsetParent === null || !fuera(e) || [...e.children].some(fuera) || enFranjaDesplazable(e)) continue;
      const r = e.getBoundingClientRect();
      hallados.push({ texto: `${(e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 50)} (fuera: ${Math.round(r.left)}–${Math.round(r.right)} de ${window.innerWidth})`, eje: 'horizontal' });
    }
    if (desplazada) hallados.push({ texto: '(la página se desplaza a lo ancho)', eje: 'horizontal' });
    return hallados;
  });
}

module.exports = { revisarAccesibilidad, revisarDesbordes, TOQUE_MINIMO };
