// Servicios relacionados: cuántos se muestran como máximo en el detalle de un servicio
export const MAX_SERVICIOS_RELACIONADOS = 3;

// Datos mínimos de una solicitud para mostrarla como "servicio relacionado".
// Nunca incluye la dirección exacta ni datos de contacto (RN-11).
export interface ServicioRelacionado {
  idSolicitud: number;
  descripcion: string;
  categoria: string | null;
  zona: string | null;
  estado: string;
  montoOfrecido: number | null;
  fechaCreacion: Date;
  trabajador: string | null;
}

// Forma mínima que se necesita de la solicitud (evita depender de las entidades en las pruebas)
export interface SolicitudParaRelacionar {
  idSolicitud: number;
  descripcion: string;
  estado: string;
  montoOfrecido?: number | string | null;
  fechaCreacion: Date;
  categoria?: { idCategoria?: number; nombre?: string } | null;
  zona?: { nombre?: string } | null;
  trabajador?: { usuario?: { nombreCompleto?: string } | null } | null;
}

export function aServicioRelacionado(s: SolicitudParaRelacionar): ServicioRelacionado {
  return {
    idSolicitud: s.idSolicitud,
    descripcion: s.descripcion,
    categoria: s.categoria?.nombre ?? null,
    zona: s.zona?.nombre ?? null,
    estado: s.estado,
    montoOfrecido: s.montoOfrecido == null ? null : Number(s.montoOfrecido),
    fechaCreacion: s.fechaCreacion,
    trabajador: s.trabajador?.usuario?.nombreCompleto ?? null,
  };
}

// Regla de selección: misma categoría, sin el servicio consultado, los más recientes primero y
// como máximo MAX_SERVICIOS_RELACIONADOS. La consulta a la base de datos ya filtra, pero esta función
// deja la regla en un solo lugar y garantiza el límite aunque cambie la consulta.
export function seleccionarRelacionados(
  candidatas: SolicitudParaRelacionar[],
  idConsultado: number,
  idCategoria: number,
  limite: number = MAX_SERVICIOS_RELACIONADOS,
): ServicioRelacionado[] {
  return candidatas
    .filter((s) => s.idSolicitud !== idConsultado && s.categoria?.idCategoria === idCategoria)
    .sort((a, b) => new Date(b.fechaCreacion).getTime() - new Date(a.fechaCreacion).getTime())
    .slice(0, limite)
    .map(aServicioRelacionado);
}
