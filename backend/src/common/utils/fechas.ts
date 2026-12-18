// Bolivia usa UTC-4 todo el año (no tiene horario de verano)
export const OFFSET_BOLIVIA_MS = -4 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

// Medianoche de hoy en hora de Bolivia, expresada como Date (UTC)
export function inicioDelDiaBolivia(ahora: Date = new Date()): Date {
  const local = ahora.getTime() + OFFSET_BOLIVIA_MS;
  return new Date(Math.floor(local / DIA_MS) * DIA_MS - OFFSET_BOLIVIA_MS);
}

// true si la fecha cae en un día anterior a hoy (hora de Bolivia)
export function esDiaPasado(fecha: Date, ahora: Date = new Date()): boolean {
  return fecha.getTime() < inicioDelDiaBolivia(ahora).getTime();
}
