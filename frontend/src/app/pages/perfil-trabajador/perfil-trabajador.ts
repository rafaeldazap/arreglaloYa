import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DatosService } from '../../services/datos.service';
import { HORAS_MAXIMAS, HORAS_MINIMAS, PASO_HORAS, Presupuesto } from '../../presupuesto';

@Component({
  selector: 'app-perfil-trabajador',
  imports: [RouterLink, FormsModule],
  templateUrl: './perfil-trabajador.html',
  styleUrl: './perfil-trabajador.css',
})
export class PerfilTrabajador {
  private datos = inject(DatosService);
  private ruta = inject(ActivatedRoute);
  private id = Number(this.ruta.snapshot.paramMap.get('id'));
  // computed: si los datos llegan después desde el backend, la pantalla se actualiza sola
  trabajador = computed(() => this.datos.obtenerTrabajador(this.id));

  // Calculadora de presupuesto
  readonly horasMinimas = HORAS_MINIMAS;
  readonly horasMaximas = HORAS_MAXIMAS;
  readonly pasoHoras = PASO_HORAS;
  readonly horasRapidas = [1, 2, 4, 8];
  horas: number | null = 2;
  presupuesto = signal<Presupuesto | null>(null);
  errorPresupuesto = signal('');
  calculando = signal(false);

  estrellas(n: number): string {
    return '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
  }

  elegirHoras(h: number) {
    this.horas = h;
    this.calcular();
  }

  // Si el cliente cambia las horas, el resultado anterior deja de valer
  limpiarResultado() {
    this.presupuesto.set(null);
    this.errorPresupuesto.set('');
  }

  async calcular() {
    const t = this.trabajador();
    if (!t) return;
    this.limpiarResultado();
    this.calculando.set(true);
    const r = await this.datos.calcularPresupuesto(t, Number(this.horas ?? NaN));
    this.calculando.set(false);
    if (r.error) this.errorPresupuesto.set(r.error);
    else this.presupuesto.set(r.presupuesto ?? null);
  }
}
