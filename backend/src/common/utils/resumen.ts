import { OFFSET_BOLIVIA_MS } from './fechas';
import { redondear } from './cancelacion';

export const NOMBRES_MES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export interface ConteosResumen {
  solicitados: number;
  completados: number;
  cancelados: number;
}

export interface ResumenCalculado extends ConteosResumen {
  totalPagado: number;
  totalReembolsado: number;
  totalGastado: number;
  sinActividad: boolean;
}

// Inicio (incluido) y fin (excluido) de un mes en hora de Bolivia, expresados en UTC.
// mes va de 1 a 12. Ej.: diciembre 2026 -> 2026-12-01T04:00Z a 2027-01-01T04:00Z
export function rangoMesBolivia(anio: number, mes: number): { desde: Date; hasta: Date } {
  return {
    desde: new Date(Date.UTC(anio, mes - 1, 1) - OFFSET_BOLIVIA_MS),
    hasta: new Date(Date.UTC(anio, mes, 1) - OFFSET_BOLIVIA_MS),
  };
}

// Año y mes (1-12) actuales en hora de Bolivia
export function mesActualBolivia(ahora: Date = new Date()): { anio: number; mes: number } {
  const local = new Date(ahora.getTime() + OFFSET_BOLIVIA_MS);
  return { anio: local.getUTCFullYear(), mes: local.getUTCMonth() + 1 };
}

// true si (anio, mes) es posterior al mes actual en Bolivia
export function esMesFuturo(anio: number, mes: number, ahora: Date = new Date()): boolean {
  const actual = mesActualBolivia(ahora);
  return anio * 12 + mes > actual.anio * 12 + actual.mes;
}

// Junta los conteos y montos del mes. Lo gastado es lo pagado menos lo reembolsado, sin bajar de 0
// (un reembolso de este mes puede corresponder a un anticipo pagado el mes anterior).
export function armarResumen(
  conteos: ConteosResumen,
  totalPagado: number,
  totalReembolsado: number,
): ResumenCalculado {
  const pagado = redondear(totalPagado);
  const reembolsado = redondear(totalReembolsado);
  const totalGastado = Math.max(0, redondear(pagado - reembolsado));
  return {
    solicitados: conteos.solicitados,
    completados: conteos.completados,
    cancelados: conteos.cancelados,
    totalPagado: pagado,
    totalReembolsado: reembolsado,
    totalGastado,
    sinActividad:
      conteos.solicitados === 0 &&
      conteos.completados === 0 &&
      conteos.cancelados === 0 &&
      pagado === 0 &&
      reembolsado === 0,
  };
}
