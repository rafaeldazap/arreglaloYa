import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, LessThanOrEqual, Repository } from 'typeorm';
import { SolicitudServicio } from '../../entities/SolicitudServicio';
import { FotoSolicitud } from '../../entities/FotoSolicitud';
import { HistorialEstado } from '../../entities/HistorialEstado';
import { Categoria } from '../../entities/Categoria';
import { Zona } from '../../entities/Zona';
import { PerfilTrabajador } from '../../entities/PerfilTrabajador';
import { Usuario } from '../../entities/Usuario';
import { TransaccionPago } from '../../entities/TransaccionPago';
import { CancelacionSolicitud } from '../../entities/CancelacionSolicitud';
import { CrearSolicitudDto } from './dto/crear-solicitud.dto';
import { CancelarSolicitudDto } from './dto/cancelar-solicitud.dto';
import { ResumenMensualDto } from './dto/resumen-mensual.dto';
import {
  EstadoCuenta,
  EstadoSolicitud,
  MotivoCancelacion,
  RolUsuario,
  TipoPago,
} from '../../common/enums';
import {
  sanitizeCancelacion,
  sanitizeHistorial,
  sanitizeSolicitud,
} from '../../common/serializers/entity-sanitizer';
import { calcularPenalizacion, redondear } from '../../common/utils/cancelacion';
import { esDiaPasado } from '../../common/utils/fechas';
import {
  NOMBRES_MES,
  armarResumen,
  esMesFuturo,
  mesActualBolivia,
  rangoMesBolivia,
} from '../../common/utils/resumen';

// Resultado de evaluar si una solicitud se puede cancelar y qué pasaría con el anticipo (RN-12)
export interface ConsecuenciasCancelacion {
  puedeCancelar: boolean;
  razonBloqueo: string | null;
  estadoActual: EstadoSolicitud;
  horasAnticipacion: number | null;
  montoAnticipo: number;
  porcentajePenalizacion: number;
  montoPenalizacion: number;
  montoReembolso: number;
  consecuencias: string[];
}

// Texto en español de cada motivo, para el historial del pedido
const ETIQUETAS_MOTIVO_CANCELACION: Record<MotivoCancelacion, string> = {
  [MotivoCancelacion.CAMBIO_DE_PLANES]: 'Cambio de planes',
  [MotivoCancelacion.ENCONTRE_OTRO_TRABAJADOR]: 'Encontró otro trabajador',
  [MotivoCancelacion.PRECIO_ELEVADO]: 'Precio elevado',
  [MotivoCancelacion.PROBLEMA_RESUELTO]: 'El problema ya se resolvió',
  [MotivoCancelacion.DEMORA_DEL_TRABAJADOR]: 'Demora del trabajador',
  [MotivoCancelacion.OTRO]: 'Otro',
};

@Injectable()
export class SolicitudesService {
  constructor(
    @InjectRepository(SolicitudServicio)
    private readonly solicitudRepo: Repository<SolicitudServicio>,
    @InjectRepository(HistorialEstado)
    private readonly historialRepo: Repository<HistorialEstado>,
    @InjectRepository(Categoria)
    private readonly categoriaRepo: Repository<Categoria>,
    @InjectRepository(Zona)
    private readonly zonaRepo: Repository<Zona>,
    @InjectRepository(PerfilTrabajador)
    private readonly perfilRepo: Repository<PerfilTrabajador>,
    private readonly dataSource: DataSource,
  ) {}

  async crear(dto: CrearSolicitudDto, cliente: Usuario) {
    const categoria = await this.categoriaRepo.findOneBy({ idCategoria: dto.idCategoria });
    if (!categoria || !categoria.activa) {
      throw new NotFoundException('Categoría no encontrada o inactiva');
    }

    const zona = await this.zonaRepo.findOneBy({ idZona: dto.idZona });
    if (!zona || !zona.activa) {
      throw new NotFoundException('Zona no encontrada o inactiva');
    }

    let trabajador: PerfilTrabajador | null = null;
    if (dto.idTrabajador) {
      trabajador = await this.perfilRepo.findOne({
        where: { idPerfil: dto.idTrabajador },
        relations: ['usuario'],
      });
      if (!trabajador) {
        throw new NotFoundException(`Trabajador con ID ${dto.idTrabajador} no encontrado`);
      }
      if (trabajador.usuario.estadoCuenta !== EstadoCuenta.ACTIVO) {
        throw new BadRequestException('El trabajador seleccionado no se encuentra activo');
      }
    }

    // La fecha deseada por el cliente no puede ser un día que ya pasó
    if (dto.fechaInicioAgendada && esDiaPasado(new Date(dto.fechaInicioAgendada))) {
      throw new BadRequestException('La fecha del servicio no puede ser anterior a hoy');
    }

    const expiracion = new Date();
    expiracion.setDate(expiracion.getDate() + 30); // RN-08: Caducidad a los 30 días

    const guardada = await this.dataSource.transaction(async (manager) => {
      const solicitud = manager.create(SolicitudServicio, {
        cliente,
        trabajador: trabajador ?? undefined,
        categoria,
        zona,
        descripcion: dto.descripcion.trim(),
        direccionExacta: dto.direccionExacta.trim(),
        montoOfrecido: dto.montoOfrecido,
        estado: EstadoSolicitud.PENDIENTE,
        fechaExpiracion: expiracion,
        fechaInicioAgendada: dto.fechaInicioAgendada ? new Date(dto.fechaInicioAgendada) : undefined,
      });

      const saved = await manager.save(SolicitudServicio, solicitud);

      if (dto.fotosUrls && dto.fotosUrls.length > 0) {
        const fotos = dto.fotosUrls.map((url) =>
          manager.create(FotoSolicitud, { solicitud: saved, urlFoto: url }),
        );
        await manager.save(FotoSolicitud, fotos);
      }

      const historial = manager.create(HistorialEstado, {
        solicitud: saved,
        usuario: cliente,
        estadoAnterior: undefined,
        estadoNuevo: EstadoSolicitud.PENDIENTE,
        descripcion: 'Solicitud creada por el cliente',
      });
      await manager.save(HistorialEstado, historial);

      return saved;
    });

    return this.obtenerPorIdConPrivacidad(guardada.idSolicitud, cliente);
  }

  async misPedidos(usuario: Usuario, page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;
    const qb = this.solicitudRepo
      .createQueryBuilder('solicitud')
      .leftJoinAndSelect('solicitud.cliente', 'cliente')
      .leftJoinAndSelect('solicitud.trabajador', 'trabajador')
      .leftJoinAndSelect('trabajador.usuario', 'trabajadorUsuario')
      .leftJoinAndSelect('solicitud.categoria', 'categoria')
      .leftJoinAndSelect('solicitud.zona', 'zona')
      .leftJoinAndSelect('solicitud.fotos', 'fotos')
      .orderBy('solicitud.fechaCreacion', 'DESC')
      .skip(skip)
      .take(limit);

    if (usuario.rol === RolUsuario.CLIENTE) {
      qb.where('cliente.idUsuario = :id', { id: usuario.idUsuario });
    } else if (usuario.rol === RolUsuario.TRABAJADOR) {
      qb.where('trabajadorUsuario.idUsuario = :id', { id: usuario.idUsuario });
    }

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items.map((s) => sanitizeSolicitud(s, usuario)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // CU-01, CU-09: Bandeja zonal para técnicos (solicitudes pendientes en sus zonas)
  async bandejaZonal(trabajadorUsuario: Usuario) {
    if (trabajadorUsuario.estadoCuenta !== EstadoCuenta.ACTIVO) {
      throw new ForbiddenException(
        `Su cuenta está en estado [${trabajadorUsuario.estadoCuenta}]. Solo técnicos activos pueden acceder a la bandeja zonal.`,
      );
    }

    const perfil = await this.perfilRepo.findOne({
      where: { usuario: { idUsuario: trabajadorUsuario.idUsuario } },
      relations: ['zonas', 'categorias'],
    });

    if (!perfil) throw new BadRequestException('No se encontró perfil de trabajador');

    const zonasIds = perfil.zonas.map((z) => z.idZona);
    const categoriasIds = perfil.categorias.map((c) => c.idCategoria);

    if (zonasIds.length === 0 || categoriasIds.length === 0) {
      return [];
    }

    const solicitudes = await this.solicitudRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.cliente', 'cliente')
      .leftJoinAndSelect('s.trabajador', 'trabajador')
      .leftJoinAndSelect('trabajador.usuario', 'trabajadorUsuario')
      .leftJoinAndSelect('s.categoria', 'categoria')
      .leftJoinAndSelect('s.zona', 'zona')
      .leftJoinAndSelect('s.fotos', 'fotos')
      .where('s.estado IN (:...estados)', {
        estados: [EstadoSolicitud.PENDIENTE, EstadoSolicitud.BAJO_REVISION],
      })
      .andWhere('s.zona.idZona IN (:...zonasIds)', { zonasIds })
      .andWhere('s.categoria.idCategoria IN (:...categoriasIds)', { categoriasIds })
      .andWhere('(s.trabajador IS NULL OR trabajador.idPerfil = :idPerfil)', {
        idPerfil: perfil.idPerfil,
      })
      .orderBy('s.fechaCreacion', 'DESC')
      .getMany();

    return solicitudes.map((s) => sanitizeSolicitud(s, trabajadorUsuario));
  }

  async obtenerPorIdConPrivacidad(id: number, usuario: Usuario) {
    const s = await this.solicitudRepo.findOne({
      where: { idSolicitud: id },
      relations: ['cliente', 'trabajador', 'trabajador.usuario', 'categoria', 'zona', 'fotos'],
    });
    if (!s) throw new NotFoundException(`Solicitud no encontrada con ID: ${id}`);

    const esClienteDueno = s.cliente?.idUsuario === usuario.idUsuario;
    const esTrabajadorAsignado = s.trabajador?.usuario?.idUsuario === usuario.idUsuario;
    const esAdmin = usuario.rol === RolUsuario.ADMIN;

    let esTrabajadorZonalElegible = false;
    if (
      !esClienteDueno &&
      !esTrabajadorAsignado &&
      !esAdmin &&
      usuario.rol === RolUsuario.TRABAJADOR &&
      usuario.estadoCuenta === EstadoCuenta.ACTIVO &&
      (s.estado === EstadoSolicitud.PENDIENTE || s.estado === EstadoSolicitud.BAJO_REVISION) &&
      !s.trabajador
    ) {
      const perfil = await this.perfilRepo.findOne({
        where: { usuario: { idUsuario: usuario.idUsuario } },
        relations: ['zonas', 'categorias'],
      });
      if (perfil) {
        const cubreZona = perfil.zonas.some((z) => z.idZona === s.zona?.idZona);
        const cubreCat = perfil.categorias.some((c) => c.idCategoria === s.categoria?.idCategoria);
        esTrabajadorZonalElegible = cubreZona && cubreCat;
      }
    }

    if (!esClienteDueno && !esTrabajadorAsignado && !esAdmin && !esTrabajadorZonalElegible) {
      throw new ForbiddenException('No tiene permisos para acceder a esta solicitud');
    }

    return sanitizeSolicitud(s, usuario);
  }

  private buscarAnticipo(idSolicitud: number, manager: EntityManager) {
    return manager.findOne(TransaccionPago, {
      where: { solicitud: { idSolicitud }, tipo: TipoPago.ANTICIPO_25 },
    });
  }

  // RN-12: calcula qué pasaría si la solicitud se cancela en este momento (no modifica nada)
  private async calcularConsecuencias(
    solicitud: SolicitudServicio,
    manager: EntityManager,
  ): Promise<ConsecuenciasCancelacion> {
    const anticipo = await this.buscarAnticipo(solicitud.idSolicitud, manager);
    const montoAnticipo = anticipo ? redondear(Number(anticipo.monto)) : 0;
    const inicio = solicitud.fechaInicioAgendada ? new Date(solicitud.fechaInicioAgendada) : null;
    const horasAnticipacion = inicio ? redondear((inicio.getTime() - Date.now()) / 3_600_000) : null;

    const penalizacion = calcularPenalizacion(
      solicitud.estado,
      anticipo ? montoAnticipo : null,
      horasAnticipacion,
    );
    const resultado = {
      ...penalizacion,
      estadoActual: solicitud.estado,
      horasAnticipacion,
      montoAnticipo,
    };
    if (!penalizacion.puedeCancelar) return { ...resultado, consecuencias: [] };

    // PENDIENTE, BAJO_REVISION o APROBADO
    const consecuencias = ['La solicitud pasará a estado Cancelado. Esta acción no se puede deshacer.'];

    if (solicitud.estado === EstadoSolicitud.APROBADO) {
      consecuencias.push('El trabajador asignado ya no realizará el servicio.');
      if (!anticipo) {
        consecuencias.push('No se pagó anticipo, así que no hay penalización.');
      } else if (horasAnticipacion === null) {
        consecuencias.push(
          `El servicio no tiene fecha agendada: no hay penalización y se reembolsa al cliente el anticipo completo (Bs ${montoAnticipo}).`,
        );
      } else if (penalizacion.porcentajePenalizacion === 0) {
        consecuencias.push(
          `Se cancela con ${horasAnticipacion} h de anticipación (24 h o más): no hay penalización y se reembolsa al cliente el anticipo completo (Bs ${montoAnticipo}).`,
        );
      } else {
        consecuencias.push(
          horasAnticipacion < 0
            ? 'La fecha agendada del servicio ya pasó.'
            : `Faltan solo ${horasAnticipacion} h para el servicio (menos de 24 h).`,
          `Se aplica una penalización del 100% del anticipo (Bs ${montoAnticipo}), que se entrega al trabajador. No hay reembolso.`,
        );
      }
    } else {
      consecuencias.push(
        'Los trabajadores dejarán de ver este pedido y no podrán enviar más cotizaciones.',
        'No hay penalización porque todavía no se aprobó ninguna cotización.',
      );
    }

    return { ...resultado, consecuencias };
  }

  private validarClienteDuenoOAdmin(s: SolicitudServicio, usuario: Usuario) {
    if (s.cliente?.idUsuario !== usuario.idUsuario && usuario.rol !== RolUsuario.ADMIN) {
      throw new ForbiddenException(
        'Solo el cliente que creó la solicitud (o un administrador) puede cancelarla',
      );
    }
  }

  // CU-10: Muestra lo que pasaría al cancelar, sin modificar nada
  async previsualizarCancelacion(id: number, usuario: Usuario) {
    const manager = this.dataSource.manager;
    const s = await manager.findOne(SolicitudServicio, {
      where: { idSolicitud: id },
      relations: ['cliente'],
    });
    if (!s) throw new NotFoundException(`Solicitud no encontrada con ID: ${id}`);

    this.validarClienteDuenoOAdmin(s, usuario);

    return { idSolicitud: s.idSolicitud, ...(await this.calcularConsecuencias(s, manager)) };
  }

  // CU-10: Cancelar solicitud por el cliente (RN-03, RN-12)
  async cancelar(id: number, dto: CancelarSolicitudDto, usuario: Usuario) {
    const detalle = dto.detalle?.trim() || null;
    if (dto.motivo === MotivoCancelacion.OTRO && (!detalle || detalle.length < 10)) {
      throw new BadRequestException(
        'Si el motivo es "Otro", explica en el detalle por qué cancelas (mínimo 10 caracteres).',
      );
    }

    const resultado = await this.dataSource.transaction(async (manager) => {
      await manager
        .createQueryBuilder(SolicitudServicio, 's')
        .select('s.idSolicitud')
        .where('s.idSolicitud = :id', { id })
        .setLock('pessimistic_write')
        .getOne();

      const s = await manager.findOne(SolicitudServicio, {
        where: { idSolicitud: id },
        relations: ['cliente', 'trabajador', 'trabajador.usuario', 'categoria', 'zona', 'fotos'],
      });

      if (!s) throw new NotFoundException(`Solicitud no encontrada con ID: ${id}`);

      this.validarClienteDuenoOAdmin(s, usuario);

      const yaCancelada = await manager.findOne(CancelacionSolicitud, {
        where: { solicitud: { idSolicitud: id } },
      });
      if (yaCancelada) {
        throw new ConflictException(`La solicitud #${id} ya tiene una cancelación registrada.`);
      }

      // Se recalcula dentro de la transacción: el estado o la hora pudieron cambiar desde la previsualización
      const c = await this.calcularConsecuencias(s, manager);
      if (!c.puedeCancelar) throw new BadRequestException(c.razonBloqueo);

      const estadoAnterior = s.estado;
      s.estado = EstadoSolicitud.CANCELADO;
      await manager.save(SolicitudServicio, s);

      // RN-12: con penalización el anticipo se libera al trabajador; sin ella queda para reembolso al cliente
      const anticipo = await this.buscarAnticipo(s.idSolicitud, manager);
      if (anticipo) {
        anticipo.liberadoAlTrabajador = c.porcentajePenalizacion > 0;
        await manager.save(TransaccionPago, anticipo);
      }

      const cancelacion = await manager.save(
        CancelacionSolicitud,
        manager.create(CancelacionSolicitud, {
          solicitud: s,
          usuario,
          motivo: dto.motivo,
          detalle,
          estadoAlCancelar: estadoAnterior,
          horasAnticipacion: c.horasAnticipacion,
          montoAnticipo: c.montoAnticipo,
          porcentajePenalizacion: c.porcentajePenalizacion,
          montoPenalizacion: c.montoPenalizacion,
          montoReembolso: c.montoReembolso,
        }),
      );

      let resumen = 'Sin penalización.';
      if (anticipo) {
        resumen =
          c.montoPenalizacion > 0
            ? `Penalización del ${c.porcentajePenalizacion}% (Bs ${c.montoPenalizacion}) liberada al trabajador.`
            : `Anticipo de Bs ${c.montoReembolso} reembolsable al cliente.`;
      }

      const textoDetalle = detalle ? ` Detalle: ${detalle}` : '';
      const historial = manager.create(HistorialEstado, {
        solicitud: s,
        usuario,
        estadoAnterior,
        estadoNuevo: EstadoSolicitud.CANCELADO,
        descripcion:
          `Solicitud cancelada. Motivo: ${ETIQUETAS_MOTIVO_CANCELACION[dto.motivo]}. ${resumen}${textoDetalle}`.slice(
            0,
            255,
          ),
      });
      await manager.save(HistorialEstado, historial);

      return { s, cancelacion, resumen };
    });

    return {
      mensaje: `Solicitud #${id} cancelada exitosamente. ${resultado.resumen}`,
      solicitud: sanitizeSolicitud(resultado.s, usuario),
      cancelacion: sanitizeCancelacion(resultado.cancelacion),
    };
  }

  // CU-10: Consultar el registro de cancelación guardado (cliente, trabajador asignado o ADMIN)
  async obtenerCancelacion(idSolicitud: number, usuario: Usuario) {
    const s = await this.solicitudRepo.findOne({
      where: { idSolicitud },
      relations: ['cliente', 'trabajador', 'trabajador.usuario'],
    });
    if (!s) throw new NotFoundException(`Solicitud #${idSolicitud} no encontrada`);

    const esCliente = s.cliente?.idUsuario === usuario.idUsuario;
    const esTrabajador = s.trabajador?.usuario?.idUsuario === usuario.idUsuario;
    const esAdmin = usuario.rol === RolUsuario.ADMIN;
    if (!esCliente && !esTrabajador && !esAdmin) {
      throw new ForbiddenException('No tiene permisos para ver la cancelación de este pedido');
    }

    const cancelacion = await this.dataSource.manager.findOne(CancelacionSolicitud, {
      where: { solicitud: { idSolicitud } },
      relations: ['solicitud', 'usuario'],
    });
    if (!cancelacion) {
      throw new NotFoundException(`La solicitud #${idSolicitud} no tiene una cancelación registrada`);
    }

    return sanitizeCancelacion(cancelacion);
  }

  // CU-11, RN-08: Expirar solicitudes con más de 30 días sin concretarse
  async expirarSolicitudesVencidas() {
    const ahora = new Date();

    return this.dataSource.transaction(async (manager) => {
      const vencidas = await manager.find(SolicitudServicio, {
        where: {
          estado: EstadoSolicitud.PENDIENTE,
          fechaExpiracion: LessThanOrEqual(ahora),
        },
      });

      for (const s of vencidas) {
        s.estado = EstadoSolicitud.FUERA_DE_TIEMPO;
        await manager.save(SolicitudServicio, s);

        const historial = manager.create(HistorialEstado, {
          solicitud: s,
          estadoAnterior: EstadoSolicitud.PENDIENTE,
          estadoNuevo: EstadoSolicitud.FUERA_DE_TIEMPO,
          descripcion: 'Caducidad automática por alcanzar los 30 días calendario (RN-08)',
        });
        await manager.save(HistorialEstado, historial);
      }

      return {
        totalExpiradas: vencidas.length,
        solicitudesIds: vencidas.map((s) => s.idSolicitud),
      };
    });
  }

  // CU-12: Consultar historial de trazabilidad (Línea de tiempo inalterable)
  // Resumen mensual del cliente: servicios solicitados, completados, cancelados y gasto del mes
  async resumenMensual(usuario: Usuario, dto: ResumenMensualDto) {
    const actual = mesActualBolivia();
    const anio = dto.anio ?? actual.anio;
    const mes = dto.mes ?? actual.mes;
    if (esMesFuturo(anio, mes)) {
      throw new BadRequestException('No se puede consultar un mes futuro');
    }

    const { desde, hasta } = rangoMesBolivia(anio, mes);
    const filtro = { idCliente: usuario.idUsuario, desde, hasta };
    const m = this.dataSource.manager;

    // Solicitudes del cliente que llegaron a un estado (FINALIZADO o CANCELADO) dentro del mes
    const contarPorEstado = (estado: EstadoSolicitud) =>
      m
        .createQueryBuilder(HistorialEstado, 'h')
        .innerJoin('h.solicitud', 's')
        .select('COUNT(DISTINCT s.idSolicitud)', 'total')
        .where('s.cliente = :idCliente', filtro)
        .andWhere('h.estadoNuevo = :estado', { estado })
        .andWhere('h.fechaHora >= :desde AND h.fechaHora < :hasta', filtro)
        .getRawOne<{ total: string }>();

    const [solicitados, completados, cancelados, pagado, reembolsado] = await Promise.all([
      m
        .createQueryBuilder(SolicitudServicio, 's')
        .select('COUNT(DISTINCT s.idSolicitud)', 'total')
        .where('s.cliente = :idCliente', filtro)
        .andWhere('s.fechaCreacion >= :desde AND s.fechaCreacion < :hasta', filtro)
        .getRawOne<{ total: string }>(),
      contarPorEstado(EstadoSolicitud.FINALIZADO),
      contarPorEstado(EstadoSolicitud.CANCELADO),
      // Todos los tipos de pago (ANTICIPO_25, PARCIAL y SALDO_75)
      m
        .createQueryBuilder(TransaccionPago, 'p')
        .innerJoin('p.solicitud', 's')
        .select('COALESCE(SUM(p.monto), 0)', 'total')
        .where('s.cliente = :idCliente', filtro)
        .andWhere('p.fechaPago >= :desde AND p.fechaPago < :hasta', filtro)
        .getRawOne<{ total: string }>(),
      m
        .createQueryBuilder(CancelacionSolicitud, 'c')
        .innerJoin('c.solicitud', 's')
        .select('COALESCE(SUM(c.montoReembolso), 0)', 'total')
        .where('s.cliente = :idCliente', filtro)
        .andWhere('c.fechaCancelacion >= :desde AND c.fechaCancelacion < :hasta', filtro)
        .getRawOne<{ total: string }>(),
    ]);

    return {
      anio,
      mes,
      nombreMes: NOMBRES_MES[mes - 1],
      desde: desde.toISOString(),
      hasta: hasta.toISOString(),
      ...armarResumen(
        {
          solicitados: Number(solicitados?.total ?? 0),
          completados: Number(completados?.total ?? 0),
          cancelados: Number(cancelados?.total ?? 0),
        },
        Number(pagado?.total ?? 0),
        Number(reembolsado?.total ?? 0),
      ),
    };
  }

  async consultarHistorial(idSolicitud: number, usuario: Usuario) {
    const s = await this.solicitudRepo.findOne({
      where: { idSolicitud },
      relations: ['cliente', 'trabajador', 'trabajador.usuario'],
    });

    if (!s) throw new NotFoundException(`Solicitud #${idSolicitud} no encontrada`);

    const esCliente = s.cliente?.idUsuario === usuario.idUsuario;
    const esTrabajador = s.trabajador?.usuario?.idUsuario === usuario.idUsuario;
    const esAdmin = usuario.rol === RolUsuario.ADMIN;

    if (!esCliente && !esTrabajador && !esAdmin) {
      throw new ForbiddenException('No tiene permisos para ver el historial de este pedido');
    }

    const eventos = await this.historialRepo.find({
      where: { solicitud: { idSolicitud } },
      order: { fechaHora: 'ASC' },
      relations: ['usuario', 'solicitud'],
    });

    return eventos.map((e) => sanitizeHistorial(e));
  }
}
