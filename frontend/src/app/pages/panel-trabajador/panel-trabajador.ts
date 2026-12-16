import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Pedido, Suspension } from '../../models';
import { AuthService } from '../../services/auth.service';
import { DatosService } from '../../services/datos.service';
import { leerDocumento } from '../../archivos';
import { estrellas, fechaHora, fechaHoraLocal, fechaLocal, nombresEstado } from '../../formato';

type Pestana = 'disponibles' | 'trabajos' | 'agenda' | 'perfil';

@Component({
  selector: 'app-panel-trabajador',
  imports: [FormsModule],
  templateUrl: './panel-trabajador.html',
  styleUrl: './panel-trabajador.css',
})
export class PanelTrabajador {
  datos = inject(DatosService);
  auth = inject(AuthService);
  fechaHora = fechaHora;
  estrellas = estrellas;
  nombres = nombresEstado;

  pestana = signal<Pestana>('disponibles');

  // El perfil del trabajador que inició sesión
  trabajador = computed(() => this.datos.miPerfil(this.auth.usuario()));
  enRevision = computed(() => this.auth.usuario()?.estadoCuenta === 'REVISION' || this.trabajador()?.estado === 'REVISION');
  estaSuspendido = computed(() => this.auth.usuario()?.estadoCuenta === 'SUSPENDIDO' || this.trabajador()?.estado === 'SUSPENDIDO');
  suspendidoHasta = computed(() => this.trabajador()?.suspendidoHasta);

  // ---------- Verificación de documentos (mientras la cuenta está en revisión) ----------
  verificacion = signal<Awaited<ReturnType<DatosService['miVerificacion']>>>(null);
  nuevosDocumentos: { urlCi?: string; urlAntecedentes?: string; urlExperiencia?: string } = {};
  mensajeDocumentos = signal('');
  errorDocumentos = signal('');
  enviandoDocumentos = signal(false);

  constructor() {
    // Al entrar en revisión se consulta si el administrador dejó alguna observación
    effect(() => {
      if (this.enRevision()) this.cargarVerificacion();
    });
  }

  async cargarVerificacion() {
    try {
      this.verificacion.set(await this.datos.miVerificacion());
    } catch {
      this.verificacion.set(null);
    }
  }

  async elegirDocumento(campo: 'urlCi' | 'urlAntecedentes' | 'urlExperiencia', evento: Event) {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    delete this.nuevosDocumentos[campo];
    if (!archivo) return;
    try {
      this.nuevosDocumentos[campo] = await leerDocumento(archivo);
      this.errorDocumentos.set('');
    } catch (e) {
      input.value = '';
      this.errorDocumentos.set((e as Error).message);
    }
  }

  async enviarDocumentos() {
    this.mensajeDocumentos.set('');
    if (!Object.keys(this.nuevosDocumentos).length) {
      this.errorDocumentos.set('Elige al menos un documento para enviar.');
      return;
    }
    this.enviandoDocumentos.set(true);
    const error = await this.datos.actualizarDocumentos(this.nuevosDocumentos);
    this.enviandoDocumentos.set(false);
    if (error) {
      this.errorDocumentos.set(error);
      return;
    }
    this.nuevosDocumentos = {};
    this.errorDocumentos.set('');
    this.mensajeDocumentos.set('Documentos enviados. El administrador los revisará nuevamente.');
    await this.cargarVerificacion();
  }

  // Historial de suspensiones del propio trabajador (RF-17)
  viendoMisSuspensiones = signal(false);
  misSuspensiones = signal<Suspension[]>([]);
  cargandoMisSuspensiones = signal(false);

  async abrirMisSuspensiones() {
    const t = this.trabajador();
    if (!t) return;
    this.viendoMisSuspensiones.set(true);
    this.cargandoMisSuspensiones.set(true);
    const resp = await this.datos.consultarSuspensionesTrabajador(t.id);
    this.misSuspensiones.set(resp.historial || []);
    this.cargandoMisSuspensiones.set(false);
  }

  cerrarMisSuspensiones() {
    this.viendoMisSuspensiones.set(false);
  }

  disponibles = computed(() => (this.trabajador() ? this.datos.pedidosDisponibles(this.trabajador()!) : []));
  cotizados = computed(() => (this.trabajador() ? this.datos.pedidosCotizados(this.trabajador()!) : []));
  trabajos = computed(() => (this.trabajador() ? this.datos.trabajosDe(this.trabajador()!) : []));
  activos = computed(() => this.trabajos().filter((p) => p.estado === 'APROBADO' || p.estado === 'EN_PROCESO'));
  terminados = computed(() => this.trabajos().filter((p) => p.estado === 'FINALIZADO' || p.estado === 'CANCELADO'));
  agenda = computed(() => (this.trabajador() ? this.datos.agendaDe(this.trabajador()!.id) : []));

  // Formulario de cotización (uno abierto a la vez)
  cotizando = signal<number | null>(null);
  error = signal('');
  requiereVisita = false;
  costoVisita = 0;
  monto: number | null = null;
  incluyeMateriales = false;
  fechaInicio = '';
  ahora = () => fechaHoraLocal(); // mínimo del selector de fecha y hora
  duracionHoras = 2;

  abrirCotizacion(p: Pedido) {
    if (this.estaSuspendido()) {
      alert('Tu cuenta se encuentra suspendida temporalmente y no puedes presentar cotizaciones.');
      return;
    }
    this.cotizando.set(p.id);
    this.error.set('');
    this.requiereVisita = false;
    this.costoVisita = 0;
    this.monto = p.montoOfrecido || null;
    this.incluyeMateriales = false;
    // Por defecto la fecha que pidió el cliente a las 09:00; si ya pasó, mañana a las 09:00
    const manana = new Date();
    manana.setDate(manana.getDate() + 1);
    const sugerida = `${p.fecha}T09:00`;
    this.fechaInicio = sugerida > this.ahora() ? sugerida : `${fechaLocal(manana)}T09:00`;
    this.duracionHoras = 2;
  }

  async enviarCotizacion(p: Pedido) {
    if (this.estaSuspendido()) {
      this.error.set('Su cuenta se encuentra suspendida temporalmente. No puede enviar cotizaciones.');
      return;
    }
    const error = await this.datos.enviarCotizacion(p.id, this.trabajador()!, {
      requiereVisita: this.requiereVisita,
      costoVisita: this.requiereVisita ? this.costoVisita : 0,
      monto: this.monto ?? 0,
      incluyeMateriales: this.incluyeMateriales,
      fechaInicio: this.fechaInicio,
      duracionHoras: this.duracionHoras,
    });
    if (error) this.error.set(error);
    else this.cotizando.set(null);
  }

  miCotizacion(p: Pedido) {
    return p.cotizaciones.find((c) => c.trabajadorId === this.trabajador()?.id);
  }

  saldoPorConfirmar(p: Pedido) {
    return p.pagos.find((pg) => pg.tipo === 'SALDO_75' && !pg.confirmadoTrabajador);
  }

  horaFin(inicio: string, horas: number): string {
    const fin = new Date(new Date(inicio).getTime() + horas * 3600000);
    return fin.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  // Solo se muestra el nombre y la inicial del apellido del cliente
  nombreCorto(nombre: string): string {
    const partes = nombre.split(' ');
    return partes.length > 1 ? `${partes[0]} ${partes[1].charAt(0)}.` : nombre;
  }
}
