// Calculadora de presupuesto (mismas reglas que backend/src/common/utils/presupuesto.ts).
// Aquí se usan para avisar al instante si las horas no son válidas; el cálculo oficial lo hace el backend.

export const HORAS_MINIMAS = 0.5;
export const HORAS_MAXIMAS = 12;
export const PASO_HORAS = 0.5;
export const TARIFA_MINIMA = 5;
export const TARIFA_MAXIMA = 1000;
export const PORCENTAJE_ANTICIPO = 0.25; // RN-04: 25 % de anticipo al aceptar

export interface Presupuesto {
  tarifaHora: number;
  horas: number;
  total: number;
  anticipo: number;
  saldo: number;
}

function redondear(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

export function validarHoras(horas: number | null | undefined): string | null {
  if (horas === null || horas === undefined || !Number.isFinite(horas)) return 'Escribe cuántas horas necesitas.';
  if (horas < HORAS_MINIMAS) return `Las horas deben ser al menos ${HORAS_MINIMAS}.`;
  if (horas > HORAS_MAXIMAS) return `Las horas no pueden ser más de ${HORAS_MAXIMAS}.`;
  if (!Number.isInteger(horas / PASO_HORAS)) return 'Las horas se calculan de media en media hora (por ejemplo 1, 1.5 o 2).';
  return null;
}

export function validarTarifa(tarifa: number | null | undefined): string | null {
  if (tarifa === null || tarifa === undefined || !Number.isFinite(tarifa)) return 'Escribe tu precio por hora.';
  if (tarifa < TARIFA_MINIMA) return `El precio por hora debe ser al menos Bs ${TARIFA_MINIMA}.`;
  if (tarifa > TARIFA_MAXIMA) return `El precio por hora no puede ser más de Bs ${TARIFA_MAXIMA}.`;
  if (redondear(tarifa) !== tarifa) return 'El precio por hora puede tener como máximo 2 decimales.';
  return null;
}

// Solo se usa en la versión demo (sin backend)
export function calcularPresupuesto(tarifaHora: number, horas: number): Presupuesto {
  const total = redondear(tarifaHora * horas);
  const anticipo = redondear(total * PORCENTAJE_ANTICIPO);
  return { tarifaHora, horas, total, anticipo, saldo: redondear(total - anticipo) };
}
