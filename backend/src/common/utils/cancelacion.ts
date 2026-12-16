import { EstadoSolicitud } from '../enums';

// RN-12: con 24 horas o más de anticipación no hay penalización
export const HORAS_MINIMAS_SIN_PENALIZACION = 24;

// Estados en los que ya no se permite cancelar y la explicación que se muestra
export const RAZONES_BLOQUEO: Partial<Record<EstadoSolicitud, string>> = {
  [EstadoSolicitud.EN_PROCESO]:
    'El trabajador ya inició el servicio, por eso no se puede cancelar. Si hay un problema, usa "Reportar un problema".',
  [EstadoSolicitud.FINALIZADO]: 'El servicio ya finalizó, por eso no se puede cancelar.',
  [EstadoSolicitud.CANCELADO]: 'La solicitud ya fue cancelada.',
  [EstadoSolicitud.FUERA_DE_TIEMPO]:
    'La solicitud caducó automáticamente al cumplir 30 días sin concretarse (RN-08), por eso no se puede cancelar.',
};

export interface ResultadoPenalizacion {
  puedeCancelar: boolean;
  razonBloqueo: string | null;
  porcentajePenalizacion: number;
  montoPenalizacion: number;
  montoReembolso: number;
}

// Redondea a 2 decimales
export function redondear(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

// RN-12: decide si se puede cancelar y cuánto del anticipo se pierde o se reembolsa.
// Función pura: no consulta la base de datos ni el reloj.
// - montoAnticipo: null si no se pagó anticipo
// - horasAnticipacion: horas que faltan para el servicio (negativo si ya pasó, null si no hay fecha agendada)
export function calcularPenalizacion(
  estado: EstadoSolicitud,
  montoAnticipo: number | null,
  horasAnticipacion: number | null,
): ResultadoPenalizacion {
  const razonBloqueo = RAZONES_BLOQUEO[estado];
  if (razonBloqueo) {
    return {
      puedeCancelar: false,
      razonBloqueo,
      porcentajePenalizacion: 0,
      montoPenalizacion: 0,
      montoReembolso: 0,
    };
  }

  const hayPenalizacion =
    estado === EstadoSolicitud.APROBADO &&
    montoAnticipo !== null &&
    horasAnticipacion !== null &&
    horasAnticipacion < HORAS_MINIMAS_SIN_PENALIZACION;

  const anticipo = redondear(montoAnticipo ?? 0);
  const porcentajePenalizacion = hayPenalizacion ? 100 : 0;
  const montoPenalizacion = redondear((anticipo * porcentajePenalizacion) / 100);
  return {
    puedeCancelar: true,
    razonBloqueo: null,
    porcentajePenalizacion,
    montoPenalizacion,
    montoReembolso: redondear(anticipo - montoPenalizacion),
  };
}
