export type Rol = 'CLIENTE' | 'TRABAJADOR' | 'ADMIN';

export type EstadoCuenta = 'REVISION' | 'ACTIVO' | 'SUSPENDIDO' | 'BLOQUEADO_PERMANENTE';

export type EstadoPedido =
  | 'PENDIENTE'
  | 'BAJO_REVISION'
  | 'APROBADO'
  | 'EN_PROCESO'
  | 'FINALIZADO'
  | 'CANCELADO'
  | 'FUERA_DE_TIEMPO';

export interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  rol: Rol;
  estadoCuenta: EstadoCuenta;
}

export interface Catalogo {
  id?: number; // id en la base de datos (versiÃ³n con backend)
  nombre: string;
  activa: boolean;
}

export interface Opinion {
  cliente: string;
  puntaje: number;
  comentario: string;
  fecha: string;
}

export interface Suspension {
  idSuspension: number;
  motivo: string;
  fechaInicio: string;
  fechaFin: string;
  dias: number;
  activa: boolean;
  esVigente: boolean;
  fechaCreacion: string;
  creadoPor?: string;
  fechaLevantamiento?: string;
  observacionLevantamiento?: string;
  levantadoPor?: string;
}

export interface Trabajador {
  id: number; // id del perfil de trabajador
  idUsuario?: number;
  nombre: string;
  correo: string;
  ci: string;
  especialidades: string[];
  zonas: string[];
  experiencia: string;
  estado: EstadoCuenta;
  suspendidoHasta?: string;
  documentos: string[]; // nombres de los documentos presentados (CI, Antecedentes, Experiencia)
  motivoRechazo?: string;
  promedio: number;
  trabajosRealizados: number;
  opiniones: Opinion[];
}

export interface Cotizacion {
  id: number;
  trabajadorId: number;
  trabajador: string;
  requiereVisita: boolean;
  costoVisita: number;
  monto: number;
  incluyeMateriales: boolean;
  fechaInicio: string;
  duracionHoras: number;
  estado: 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA';
}

export interface Pago {
  id?: number;
  tipo: 'ANTICIPO_25' | 'SALDO_75' | 'PARCIAL';
  medio: 'PASARELA_APP' | 'EFECTIVO' | 'QR_TRABAJADOR';
  monto: number;
  confirmadoCliente: boolean;
  confirmadoTrabajador: boolean;
}

export interface Calificacion {
  puntaje: number;
  comentario: string;
  fecha: string;
}

export type MotivoReclamo = 'INASISTENCIA' | 'MAL_ARREGLO' | 'INCUMPLIMIENTO_PAGO' | 'ROBO';

export interface Reclamo {
  id?: number;
  pedidoId: number;
  motivo: MotivoReclamo;
  descripcion: string;
  fecha: string;
  estado: 'EN_REVISION' | 'PROCEDENTE' | 'IMPROCEDENTE';
  resolucion?: string;
}

export type MotivoCancelacion =
  | 'CAMBIO_DE_PLANES'
  | 'ENCONTRE_OTRO_TRABAJADOR'
  | 'PRECIO_ELEVADO'
  | 'PROBLEMA_RESUELTO'
  | 'DEMORA_DEL_TRABAJADOR'
  | 'OTRO';

// Lo que devuelve GET /solicitudes/:id/cancelacion/previsualizar
export interface PrevisualizacionCancelacion {
  idSolicitud: number;
  puedeCancelar: boolean;
  razonBloqueo: string | null;
  estadoActual: string;
  horasAnticipacion: number | null;
  montoAnticipo: number;
  porcentajePenalizacion: number;
  montoPenalizacion: number;
  montoReembolso: number;
  consecuencias: string[];
}

// Lo que devuelve GET /solicitudes/resumen-mensual (mes en hora de Bolivia)
export interface ResumenMensual {
  anio: number;
  mes: number;
  nombreMes: string;
  desde: string;
  hasta: string;
  solicitados: number;
  completados: number;
  cancelados: number;
  totalPagado: number;
  totalReembolsado: number;
  totalGastado: number;
  sinActividad: boolean;
}

export interface EventoHistorial {
  fecha: string;
  descripcion: string;
}

export interface Pedido {
  id: number;
  cliente: string;
  categoria: string;
  descripcion: string;
  zona: string;
  direccion: string;
  fecha: string;
  montoOfrecido: number;
  fotos: string[];
  estado: EstadoPedido;
  trabajadorId?: number;
  trabajador?: string;
  cotizaciones: Cotizacion[];
  pagos: Pago[];
  trabajoTerminado: boolean;
  calificacion?: Calificacion;
  reclamo?: Reclamo;
  historial: EventoHistorial[];
}

