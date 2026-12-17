import { redondear } from './cancelacion';

// Calculadora de presupuesto: el cliente estima el costo de un servicio
// a partir del precio por hora del trabajador y las horas que necesita.

// Límites de las horas que se pueden estimar (de media en media hora)
export const HORAS_MINIMAS = 0.5;
export const HORAS_MAXIMAS = 12;
export const PASO_HORAS = 0.5;

// Límites del precio por hora que puede registrar un trabajador (Bs)
export const TARIFA_MINIMA = 5;
export const TARIFA_MAXIMA = 1000;

// RN-04: al aceptar se paga el 25 % como anticipo y el 75 % al finalizar
export const PORCENTAJE_ANTICIPO = 0.25;

export interface Presupuesto {
  tarifaHora: number;
  horas: number;
  total: number;
  anticipo: number;
  saldo: number;
}

// Devuelve el mensaje de error si las horas no son válidas, o null si están bien
export function validarHoras(horas: number): string | null {
  if (typeof horas !== 'number' || !Number.isFinite(horas)) return 'Las horas deben ser un número';
  if (horas < HORAS_MINIMAS) return `Las horas deben ser al menos ${HORAS_MINIMAS}`;
  if (horas > HORAS_MAXIMAS) return `Las horas no pueden ser más de ${HORAS_MAXIMAS}`;
  if (!Number.isInteger(horas / PASO_HORAS)) return 'Las horas se calculan de media en media hora (por ejemplo 1, 1.5 o 2)';
  return null;
}

// Devuelve el mensaje de error si el precio por hora no es válido, o null si está bien
export function validarTarifa(tarifa: number): string | null {
  if (typeof tarifa !== 'number' || !Number.isFinite(tarifa)) return 'El precio por hora debe ser un número';
  if (tarifa < TARIFA_MINIMA) return `El precio por hora debe ser al menos Bs ${TARIFA_MINIMA}`;
  if (tarifa > TARIFA_MAXIMA) return `El precio por hora no puede ser más de Bs ${TARIFA_MAXIMA}`;
  if (redondear(tarifa) !== tarifa) return 'El precio por hora puede tener como máximo 2 decimales';
  return null;
}

// Función pura: total = precio por hora x horas; luego se divide en anticipo (25 %) y saldo (75 %).
// Lanza un Error con el mensaje si algún dato no es válido.
export function calcularPresupuesto(tarifaHora: number, horas: number): Presupuesto {
  const errorTarifa = validarTarifa(tarifaHora);
  if (errorTarifa) throw new Error(errorTarifa);
  const errorHoras = validarHoras(horas);
  if (errorHoras) throw new Error(errorHoras);

  const total = redondear(tarifaHora * horas);
  const anticipo = redondear(total * PORCENTAJE_ANTICIPO);
  return { tarifaHora, horas, total, anticipo, saldo: redondear(total - anticipo) };
}
