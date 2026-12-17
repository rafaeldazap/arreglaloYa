import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../services/auth.service';
import { DatosService } from '../../services/datos.service';

// Pantalla "Mi cuenta": datos personales, contraseña y (si es trabajador) especialidades y zonas
@Component({
  selector: 'app-mi-cuenta',
  imports: [FormsModule],
  templateUrl: './mi-cuenta.html',
  styleUrl: './mi-cuenta.css',
})
export class MiCuenta implements OnInit {
  auth = inject(AuthService);
  datos = inject(DatosService);

  // Datos personales
  nombre = '';
  telefono = '';
  correo = '';
  mensajeDatos = signal('');
  errorDatos = signal('');

  // Contraseña
  passwordActual = '';
  passwordNueva = '';
  passwordConfirmar = '';
  mensajePassword = signal('');
  errorPassword = signal('');

  // Servicios del trabajador
  especialidades: string[] = [];
  zonas: string[] = [];
  mensajeServicios = signal('');
  errorServicios = signal('');

  // Precio por hora del trabajador (lo usa la calculadora de presupuesto)
  tarifaHora: number | null = null;
  mensajeTarifa = signal('');
  errorTarifa = signal('');

  cargando = signal(true);
  guardando = signal(false);

  async ngOnInit() {
    if (this.datos.esDemo) {
      const u = this.auth.usuario()!;
      this.nombre = u.nombre;
      this.correo = u.correo;
      this.cargando.set(false);
      return;
    }
    try {
      const p = await this.auth.miPerfil();
      this.nombre = p.nombreCompleto;
      this.telefono = p.telefono ?? '';
      this.correo = p.correo;
      const t = this.datos.miPerfil(this.auth.usuario());
      if (t) {
        this.especialidades = [...t.especialidades];
        this.zonas = [...t.zonas];
        this.tarifaHora = t.tarifaHora ?? null;
      }
    } catch (e) {
      this.errorDatos.set(this.auth.mensajeError(e as HttpErrorResponse));
    } finally {
      this.cargando.set(false);
    }
  }

  esTrabajador() {
    return this.auth.usuario()?.rol === 'TRABAJADOR';
  }

  async guardarDatos() {
    this.mensajeDatos.set('');
    this.errorDatos.set('');
    if (this.nombre.trim().length < 3) {
      this.errorDatos.set('El nombre debe tener al menos 3 caracteres.');
      return;
    }
    if (this.telefono && !/^[0-9+\s-]{7,20}$/.test(this.telefono)) {
      this.errorDatos.set('El teléfono solo puede tener números, espacios, + o - (7 a 20 caracteres).');
      return;
    }
    this.guardando.set(true);
    try {
      await this.auth.actualizarPerfil({ nombreCompleto: this.nombre.trim(), telefono: this.telefono.trim() });
      this.mensajeDatos.set('Datos actualizados.');
      await this.datos.recargar();
    } catch (e) {
      this.errorDatos.set(this.auth.mensajeError(e as HttpErrorResponse));
    } finally {
      this.guardando.set(false);
    }
  }

  async cambiarPassword() {
    this.mensajePassword.set('');
    this.errorPassword.set('');
    if (!this.passwordActual || !this.passwordNueva) {
      this.errorPassword.set('Completa la contraseña actual y la nueva.');
      return;
    }
    if (this.passwordNueva.length < 6) {
      this.errorPassword.set('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (this.passwordNueva !== this.passwordConfirmar) {
      this.errorPassword.set('La confirmación no coincide con la nueva contraseña.');
      return;
    }
    this.guardando.set(true);
    try {
      const r = await this.auth.cambiarPassword(this.passwordActual, this.passwordNueva);
      this.mensajePassword.set(r.mensaje);
      this.passwordActual = this.passwordNueva = this.passwordConfirmar = '';
    } catch (e) {
      this.errorPassword.set(this.auth.mensajeError(e as HttpErrorResponse));
    } finally {
      this.guardando.set(false);
    }
  }

  marcar(lista: string[], valor: string) {
    const i = lista.indexOf(valor);
    if (i >= 0) lista.splice(i, 1);
    else lista.push(valor);
  }

  async guardarTarifa() {
    this.mensajeTarifa.set('');
    this.errorTarifa.set('');
    this.guardando.set(true);
    const error = await this.datos.actualizarTarifa(Number(this.tarifaHora ?? NaN));
    this.guardando.set(false);
    if (error) this.errorTarifa.set(error);
    else this.mensajeTarifa.set('Precio por hora guardado. Los clientes ya pueden calcular su presupuesto.');
  }

  async guardarServicios() {
    this.mensajeServicios.set('');
    this.errorServicios.set('');
    this.guardando.set(true);
    const error = await this.datos.actualizarServicios(this.especialidades, this.zonas);
    this.guardando.set(false);
    if (error) this.errorServicios.set(error);
    else this.mensajeServicios.set('Especialidades y zonas actualizadas.');
  }
}
