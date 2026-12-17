import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { PerfilTrabajador } from '../../entities/PerfilTrabajador';
import { Usuario } from '../../entities/Usuario';
import { HorarioAtencion } from '../../entities/HorarioAtencion';
import { SuspensionTrabajador } from '../../entities/SuspensionTrabajador';
import { EstadoCuenta, EstadoSolicitud, RolUsuario } from '../../common/enums';
import { VerificarTrabajadorDto } from './dto/verificar-trabajador.dto';
import { ConfigurarAgendaQrDto } from './dto/configurar-agenda-qr.dto';
import { SuspenderTrabajadorDto } from './dto/suspender-trabajador.dto';
import { LevantarSuspensionDto } from './dto/levantar-suspension.dto';
import { sanitizeTrabajador } from '../../common/serializers/entity-sanitizer';
import { calcularPresupuesto, validarTarifa } from '../../common/utils/presupuesto';
import { ActualizarDocumentosDto } from './dto/actualizar-documentos.dto';
import { ActualizarServiciosDto } from './dto/actualizar-servicios.dto';
import { Categoria, SolicitudServicio, Zona } from '../../entities';

function horaAMinutos(hora: string): number {
  const [h, m] = hora.split(':').map((n) => parseInt(n, 10));
  return h * 60 + m;
}

@Injectable()
export class TrabajadoresService {
  constructor(
    @InjectRepository(PerfilTrabajador)
    private readonly perfilRepo: Repository<PerfilTrabajador>,
    @InjectRepository(Usuario)
    private readonly usuarioRepo: Repository<Usuario>,
    @InjectRepository(SuspensionTrabajador)
    private readonly suspensionRepo: Repository<SuspensionTrabajador>,
    @InjectRepository(Categoria)
    private readonly categoriaRepo: Repository<Categoria>,
    @InjectRepository(Zona)
    private readonly zonaRepo: Repository<Zona>,
    @InjectRepository(SolicitudServicio)
    private readonly solicitudRepo: Repository<SolicitudServicio>,
    private readonly dataSource: DataSource,
  ) {}

  async buscar(categoriaId?: number, zonaId?: number, page: number = 1, limit: number = 20) {
    const qb = this.perfilRepo
      .createQueryBuilder('perfil')
      .leftJoinAndSelect('perfil.usuario', 'usuario')
      .leftJoinAndSelect('perfil.categorias', 'categoria')
      .leftJoinAndSelect('perfil.zonas', 'zona')
      .where('usuario.estadoCuenta = :estado', { estado: EstadoCuenta.ACTIVO });

    if (categoriaId) {
      qb.andWhere('categoria.idCategoria = :categoriaId', { categoriaId });
    }

    if (zonaId) {
      qb.andWhere('zona.idZona = :zonaId', { zonaId });
    }

    const skip = (page - 1) * limit;
    qb.skip(skip).take(limit);

    const [trabajadores, total] = await qb.getManyAndCount();

    return {
      data: trabajadores.map((t) => sanitizeTrabajador(t)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async obtenerPorId(id: number) {
    const t = await this.perfilRepo.findOne({
      where: { idPerfil: id, usuario: { estadoCuenta: EstadoCuenta.ACTIVO } },
      relations: ['usuario', 'categorias', 'zonas', 'horarios'],
    });

    if (!t) {
      throw new NotFoundException(`Trabajador activo no encontrado con ID: ${id}`);
    }

    // RN-11: Ocultar CI, antecedentes, correo y teléfono personal en perfil público
    return sanitizeTrabajador(t);
  }

  // CU-05: Bandeja de trabajadores pendientes de revisión documental (Solo ADMIN)
  async listarPendientesAdmin() {
    const pendientes = await this.perfilRepo.find({
      where: { usuario: { estadoCuenta: EstadoCuenta.REVISION } },
      relations: ['usuario', 'categorias', 'zonas'],
      order: { idPerfil: 'DESC' },
    });

    return pendientes.map((t) =>
      sanitizeTrabajador(t, { includeContact: true, includeAdminDocs: true }),
    );
  }

  // CU-05: Detalle completo para el Administrador (con documentos sensibles)
  async obtenerDetalleAdmin(id: number) {
    const t = await this.perfilRepo.findOne({
      where: { idPerfil: id },
      relations: ['usuario', 'categorias', 'zonas', 'horarios'],
    });

    if (!t) {
      throw new NotFoundException(`Perfil de trabajador no encontrado con ID: ${id}`);
    }

    return sanitizeTrabajador(t, {
      includeContact: true,
      includeQr: true,
      includeAdminDocs: true,
    });
  }

  // CU-05: Aprobar o rechazar documentos (Solo ADMIN)
  async verificarTrabajador(idPerfil: number, dto: VerificarTrabajadorDto) {
    const perfil = await this.perfilRepo.findOne({
      where: { idPerfil },
      relations: ['usuario'],
    });

    if (!perfil) {
      throw new NotFoundException(`Perfil de trabajador no encontrado con ID: ${idPerfil}`);
    }

    const usuario = perfil.usuario;
    if (usuario.rol !== RolUsuario.TRABAJADOR) {
      throw new BadRequestException('El perfil no corresponde a un trabajador');
    }

    // RN-07: Bloqueo permanente es irreversible
    if (usuario.estadoCuenta === EstadoCuenta.BLOQUEADO_PERMANENTE) {
      throw new BadRequestException(
        'La cuenta se encuentra bloqueada permanentemente por infracción grave (RN-07) y no puede reactivarse',
      );
    }

    if (dto.aprobar) {
      // No se puede aprobar a alguien que no presentó los documentos obligatorios
      if (!perfil.urlCi || !perfil.urlAntecedentes) {
        throw new BadRequestException(
          'No se puede aprobar: el trabajador no presentó el carnet de identidad y el certificado de antecedentes',
        );
      }
      perfil.observacionVerificacion = null;
    } else {
      // Al observar, el motivo es obligatorio porque el trabajador lo verá en su panel
      const motivo = dto.motivo?.trim();
      if (!motivo) {
        throw new BadRequestException('Indica el motivo de la observación para que el trabajador pueda corregirlo');
      }
      perfil.observacionVerificacion = motivo;
    }
    await this.perfilRepo.save(perfil);

    usuario.estadoCuenta = dto.aprobar ? EstadoCuenta.ACTIVO : EstadoCuenta.REVISION;
    await this.usuarioRepo.save(usuario);

    return {
      idPerfil,
      idUsuario: usuario.idUsuario,
      nombreCompleto: usuario.nombreCompleto,
      estadoCuenta: usuario.estadoCuenta,
      mensaje: dto.aprobar
        ? 'Trabajador verificado y activado exitosamente'
        : `Verificación observada/rechazada: ${dto.motivo || 'Documentación insuficiente'}`,
    };
  }

  // ---------- Documentos de verificación ----------

  // ADMIN: ve los archivos de un trabajador (se piden aparte para no cargarlos en cada listado)
  async documentos(idPerfil: number) {
    const perfil = await this.perfilRepo.findOne({ where: { idPerfil }, relations: ['usuario'] });
    if (!perfil) throw new NotFoundException(`Perfil de trabajador no encontrado con ID: ${idPerfil}`);
    return {
      idPerfil,
      nombreCompleto: perfil.usuario.nombreCompleto,
      ci: perfil.urlCi ?? null,
      antecedentes: perfil.urlAntecedentes ?? null,
      experiencia: perfil.urlExperiencia ?? null,
    };
  }

  // TRABAJADOR: estado de su verificación (sin devolver los archivos)
  async miVerificacion(usuario: Usuario) {
    const perfil = await this.perfilDe(usuario);
    return {
      estadoCuenta: usuario.estadoCuenta,
      observacion: perfil.observacionVerificacion ?? null,
      documentos: {
        ci: !!perfil.urlCi,
        antecedentes: !!perfil.urlAntecedentes,
        experiencia: !!perfil.urlExperiencia,
      },
    };
  }

  // TRABAJADOR: vuelve a subir documentos mientras su cuenta está en revisión
  async actualizarDocumentos(usuario: Usuario, dto: ActualizarDocumentosDto) {
    if (usuario.estadoCuenta !== EstadoCuenta.REVISION) {
      throw new BadRequestException('Solo puedes cambiar tus documentos mientras tu cuenta está en revisión');
    }
    if (!dto.urlCi && !dto.urlAntecedentes && !dto.urlExperiencia) {
      throw new BadRequestException('Sube al menos un documento');
    }
    const perfil = await this.perfilDe(usuario);
    if (dto.urlCi) perfil.urlCi = dto.urlCi;
    if (dto.urlAntecedentes) perfil.urlAntecedentes = dto.urlAntecedentes;
    if (dto.urlExperiencia) perfil.urlExperiencia = dto.urlExperiencia;
    // La observación anterior queda atendida; el administrador revisa de nuevo
    perfil.observacionVerificacion = null;
    await this.perfilRepo.save(perfil);
    return { mensaje: 'Documentos actualizados. El administrador los revisará nuevamente.' };
  }

  // TRABAJADOR: cambia sus especialidades y zonas
  async actualizarServicios(usuario: Usuario, dto: ActualizarServiciosDto) {
    const categoriasIds = [...new Set(dto.categoriasIds)];
    const zonasIds = [...new Set(dto.zonasIds)];
    const categorias = await this.categoriaRepo.findBy({ idCategoria: In(categoriasIds), activa: true });
    const zonas = await this.zonaRepo.findBy({ idZona: In(zonasIds), activa: true });
    if (categorias.length !== categoriasIds.length) {
      throw new BadRequestException('Alguna especialidad no existe o está desactivada');
    }
    if (zonas.length !== zonasIds.length) throw new BadRequestException('Alguna zona no existe o está desactivada');

    const perfil = await this.perfilRepo.findOne({
      where: { usuario: { idUsuario: usuario.idUsuario } },
      relations: ['categorias', 'zonas'],
    });
    if (!perfil) throw new NotFoundException('No tienes un perfil de trabajador');

    // Regla: no puede dejar una especialidad o zona en la que tiene trabajos aprobados o en proceso
    const enCurso = await this.solicitudRepo.find({
      where: {
        trabajador: { idPerfil: perfil.idPerfil },
        estado: In([EstadoSolicitud.APROBADO, EstadoSolicitud.EN_PROCESO]),
      },
      relations: ['categoria', 'zona'],
    });
    const conflicto = enCurso.find(
      (s) => !categoriasIds.includes(s.categoria.idCategoria) || !zonasIds.includes(s.zona.idZona),
    );
    if (conflicto) {
      throw new BadRequestException(
        `No puedes quitar ${conflicto.categoria.nombre} / ${conflicto.zona.nombre}: tienes un trabajo en curso ahí (solicitud #${conflicto.idSolicitud})`,
      );
    }

    perfil.categorias = categorias;
    perfil.zonas = zonas;
    await this.perfilRepo.save(perfil);
    return {
      mensaje: 'Especialidades y zonas actualizadas',
      categorias: categorias.map((c) => c.nombre),
      zonas: zonas.map((z) => z.nombre),
    };
  }

  // Calculadora de presupuesto: precio por hora del trabajador x horas estimadas
  async calcularPresupuesto(idPerfil: number, horas: number) {
    const perfil = await this.perfilRepo.findOne({
      where: { idPerfil, usuario: { estadoCuenta: EstadoCuenta.ACTIVO } },
      relations: ['usuario'],
    });
    if (!perfil) throw new NotFoundException(`Trabajador activo no encontrado con ID: ${idPerfil}`);
    if (perfil.tarifaHora === null) {
      throw new BadRequestException(
        'Este trabajador todavía no registró su precio por hora; publica tu pedido para recibir su cotización',
      );
    }
    try {
      return {
        idPerfil,
        trabajador: perfil.usuario.nombreCompleto,
        ...calcularPresupuesto(perfil.tarifaHora, horas),
      };
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
  }

  // TRABAJADOR: registra o cambia su precio por hora
  async actualizarTarifa(usuario: Usuario, tarifaHora: number) {
    const error = validarTarifa(tarifaHora);
    if (error) throw new BadRequestException(error);
    const perfil = await this.perfilDe(usuario);
    perfil.tarifaHora = tarifaHora;
    await this.perfilRepo.save(perfil);
    return { mensaje: 'Precio por hora actualizado', tarifaHora };
  }

  private async perfilDe(usuario: Usuario) {
    const perfil = await this.perfilRepo.findOne({ where: { usuario: { idUsuario: usuario.idUsuario } } });
    if (!perfil) throw new NotFoundException('No tienes un perfil de trabajador');
    return perfil;
  }

  // CU-07: Configurar margen de error, QR y horarios (Solo TRABAJADOR)
  async configurarAgendaQr(usuario: Usuario, dto: ConfigurarAgendaQrDto) {
    if (dto.horarios) {
      for (const h of dto.horarios) {
        if (horaAMinutos(h.horaFin) <= horaAMinutos(h.horaInicio)) {
          throw new BadRequestException(
            `Horario inválido para día ${h.diaSemana}: horaFin (${h.horaFin}) debe ser posterior a horaInicio (${h.horaInicio})`,
          );
        }
      }
    }

    const perfilActualizadoId = await this.dataSource.transaction(async (manager) => {
      const perfil = await manager.findOne(PerfilTrabajador, {
        where: { usuario: { idUsuario: usuario.idUsuario } },
        relations: ['horarios'],
      });

      if (!perfil) {
        throw new BadRequestException('El usuario no posee un perfil de trabajador');
      }

      if (dto.margenErrorMin !== undefined) {
        perfil.margenErrorMin = dto.margenErrorMin;
      }
      if (dto.qrImagenUrl !== undefined) {
        perfil.qrImagenUrl = dto.qrImagenUrl;
      }
      if (dto.qrVigenciaMin !== undefined) {
        perfil.qrVigenciaMin = dto.qrVigenciaMin;
      }

      await manager.save(PerfilTrabajador, perfil);

      if (dto.horarios !== undefined) {
        await manager.delete(HorarioAtencion, { perfilTrabajador: { idPerfil: perfil.idPerfil } });

        if (dto.horarios.length > 0) {
          const nuevosHorarios = dto.horarios.map((h) =>
            manager.create(HorarioAtencion, {
              perfilTrabajador: perfil,
              diaSemana: h.diaSemana,
              horaInicio: h.horaInicio,
              horaFin: h.horaFin,
            }),
          );
          await manager.save(HorarioAtencion, nuevosHorarios);
        }
      }

      return perfil.idPerfil;
    });

    const completo = await this.perfilRepo.findOne({
      where: { idPerfil: perfilActualizadoId },
      relations: ['usuario', 'categorias', 'zonas', 'horarios'],
    });

    return sanitizeTrabajador(completo, {
      includeContact: true,
      includeQr: true,
    });
  }

  // RF-17: Suspender temporalmente a un trabajador (Solo ADMIN)
  async suspender(idPerfil: number, dto: SuspenderTrabajadorDto, admin: Usuario) {
    const perfil = await this.perfilRepo.findOne({
      where: { idPerfil },
      relations: ['usuario'],
    });

    if (!perfil) {
      throw new NotFoundException(`Perfil de trabajador no encontrado con ID: ${idPerfil}`);
    }

    const usuario = perfil.usuario;
    if (usuario.rol !== RolUsuario.TRABAJADOR) {
      throw new BadRequestException('El usuario no corresponde a un perfil de trabajador');
    }

    if (usuario.estadoCuenta === EstadoCuenta.BLOQUEADO_PERMANENTE) {
      throw new BadRequestException('La cuenta se encuentra bloqueada permanentemente y no puede modificarse.');
    }

    const inicio = dto.fechaInicio ? new Date(dto.fechaInicio) : new Date();
    let fin: Date;

    if (dto.fechaFin) {
      fin = new Date(dto.fechaFin);
    } else {
      const dias = dto.dias && dto.dias > 0 ? dto.dias : 7;
      fin = new Date(inicio.getTime() + dias * 24 * 60 * 60 * 1000);
    }

    if (fin.getTime() <= inicio.getTime()) {
      throw new BadRequestException('La fecha de fin de la suspensión debe ser posterior a la fecha de inicio');
    }

    const duracionDias = Math.max(1, Math.ceil((fin.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)));

    // Desactivar suspensiones activas previas
    await this.suspensionRepo.update(
      { trabajador: { idPerfil: perfil.idPerfil }, activa: true },
      { activa: false, observacionLevantamiento: 'Superada por nueva suspensión aplicada por administración' },
    );

    // Crear registro en el historial de suspensiones
    const suspension = this.suspensionRepo.create({
      trabajador: perfil,
      motivo: dto.motivo,
      fechaInicio: inicio,
      fechaFin: fin,
      dias: duracionDias,
      activa: true,
      creadoPor: admin,
    });

    await this.suspensionRepo.save(suspension);

    // Actualizar estado y fecha en usuario
    usuario.estadoCuenta = EstadoCuenta.SUSPENDIDO;
    usuario.suspendidoHasta = fin;
    await this.usuarioRepo.save(usuario);

    return {
      mensaje: `Trabajador suspendido temporalmente por ${duracionDias} día(s).`,
      idSuspension: suspension.idSuspension,
      idPerfil,
      idUsuario: usuario.idUsuario,
      nombreTrabajador: usuario.nombreCompleto,
      estadoCuenta: usuario.estadoCuenta,
      motivo: suspension.motivo,
      fechaInicio: suspension.fechaInicio,
      fechaFin: suspension.fechaFin,
      dias: duracionDias,
      suspendidoPor: admin.nombreCompleto,
    };
  }

  // RF-17: Consultar historial de suspensiones (ADMIN o el propio TRABAJADOR)
  async consultarSuspensiones(idPerfil: number, usuarioActual: Usuario) {
    const perfil = await this.perfilRepo.findOne({
      where: { idPerfil },
      relations: ['usuario'],
    });

    if (!perfil) {
      throw new NotFoundException(`Perfil de trabajador no encontrado con ID: ${idPerfil}`);
    }

    // Permisos: Solo ADMIN o el mismo trabajador dueño de su perfil
    if (
      usuarioActual.rol !== RolUsuario.ADMIN &&
      usuarioActual.idUsuario !== perfil.usuario.idUsuario
    ) {
      throw new ForbiddenException('No tiene permisos para consultar el historial de suspensiones de este trabajador');
    }

    const ahora = new Date();
    // Auto-restaurar si el periodo de suspensión venció
    if (perfil.usuario.estadoCuenta === EstadoCuenta.SUSPENDIDO && perfil.usuario.suspendidoHasta) {
      if (ahora > new Date(perfil.usuario.suspendidoHasta)) {
        perfil.usuario.estadoCuenta = EstadoCuenta.ACTIVO;
        perfil.usuario.suspendidoHasta = null;
        await this.usuarioRepo.save(perfil.usuario);
        await this.suspensionRepo.update(
          { trabajador: { idPerfil }, activa: true },
          { activa: false },
        );
      }
    }

    const suspensiones = await this.suspensionRepo.find({
      where: { trabajador: { idPerfil } },
      relations: ['creadoPor', 'levantadoPor'],
      order: { fechaCreacion: 'DESC' },
    });

    return {
      idPerfil,
      nombreTrabajador: perfil.usuario.nombreCompleto,
      estadoCuentaActual: perfil.usuario.estadoCuenta,
      suspendidoHasta: perfil.usuario.suspendidoHasta,
      totalSuspensiones: suspensiones.length,
      historial: suspensiones.map((s) => {
        const esVigente = s.activa && ahora >= new Date(s.fechaInicio) && ahora <= new Date(s.fechaFin);
        return {
          idSuspension: s.idSuspension,
          motivo: s.motivo,
          fechaInicio: s.fechaInicio,
          fechaFin: s.fechaFin,
          dias: s.dias,
          activa: s.activa,
          esVigente,
          fechaCreacion: s.fechaCreacion,
          creadoPor: s.creadoPor ? s.creadoPor.nombreCompleto : 'Administración',
          fechaLevantamiento: s.fechaLevantamiento,
          observacionLevantamiento: s.observacionLevantamiento,
          levantadoPor: s.levantadoPor ? s.levantadoPor.nombreCompleto : null,
        };
      }),
    };
  }

  // RF-17: Levantar suspensión anticipadamente (Solo ADMIN)
  async levantarSuspension(idPerfil: number, dto: LevantarSuspensionDto, admin: Usuario) {
    const perfil = await this.perfilRepo.findOne({
      where: { idPerfil },
      relations: ['usuario'],
    });

    if (!perfil) {
      throw new NotFoundException(`Perfil de trabajador no encontrado con ID: ${idPerfil}`);
    }

    const usuario = perfil.usuario;
    if (usuario.estadoCuenta === EstadoCuenta.BLOQUEADO_PERMANENTE) {
      throw new BadRequestException('La cuenta está bloqueada permanentemente y no puede ser reactivada.');
    }

    await this.suspensionRepo.update(
      { trabajador: { idPerfil }, activa: true },
      {
        activa: false,
        fechaLevantamiento: new Date(),
        observacionLevantamiento: dto.motivo || 'Suspensión levantada manualmente por el administrador.',
        levantadoPor: admin,
      },
    );

    usuario.estadoCuenta = EstadoCuenta.ACTIVO;
    usuario.suspendidoHasta = null;
    await this.usuarioRepo.save(usuario);

    return {
      mensaje: 'Suspensión levantada con éxito. El trabajador se encuentra ACTIVO nuevamente.',
      idPerfil,
      idUsuario: usuario.idUsuario,
      nombreTrabajador: usuario.nombreCompleto,
      estadoCuenta: usuario.estadoCuenta,
    };
  }
}
