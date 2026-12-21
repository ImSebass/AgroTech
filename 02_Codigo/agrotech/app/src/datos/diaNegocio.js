const zona = 'America/Bogota';
const iso = new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' });
const larga = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const corta = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const mes = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const hora = new Intl.DateTimeFormat('es-CO', { timeZone: zona, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function diaNegocio(ahora = new Date()) {
  const partes = Object.fromEntries(iso.formatToParts(ahora).map(({ type, value }) => [type, value]));
  return `${partes.year}-${partes.month}-${partes.day}`;
}

export const fechaUtc = (dia) => new Date(`${dia}T00:00:00Z`);
export const diaIsoUtc = (fecha) => fecha.toISOString().slice(0, 10);
export const diaLargo = (dia) => larga.format(fechaUtc(dia));
export const diaCorto = (dia) => corta.format(fechaUtc(dia));
export const mesLegible = (dia) => mes.format(fechaUtc(dia));
export const horaNegocio = (fecha) => hora.format(new Date(fecha));

export function moverDia(dia, paso) {
  const fecha = fechaUtc(dia);
  fecha.setUTCDate(fecha.getUTCDate() + paso);
  return diaIsoUtc(fecha);
}
