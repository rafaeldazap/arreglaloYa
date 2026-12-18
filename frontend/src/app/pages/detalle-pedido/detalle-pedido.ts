import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ServicioRelacionado } from '../../models';
import { DatosService } from '../../services/datos.service';
import { fechaHora, nombresEstado } from '../../formato';

// Detalle de un pedido del cliente + "Servicios relacionados" (hasta 3 de la misma categoría)
@Component({
  selector: 'app-detalle-pedido',
  imports: [RouterLink],
  templateUrl: './detalle-pedido.html',
  styleUrl: './detalle-pedido.css',
})
export class DetallePedido {
  private ruta = inject(ActivatedRoute);
  datos = inject(DatosService);
  nombres = nombresEstado;
  fechaHora = fechaHora;

  // El id viene de la URL (/pedido/:id) y se actualiza si el cliente navega a otro servicio relacionado
  private id = signal(Number(this.ruta.snapshot.paramMap.get('id')));

  pedido = computed(() => this.datos.pedidos().find((p) => p.id === this.id()));

  relacionados = signal<ServicioRelacionado[]>([]);
  cargando = signal(false);
  error = signal('');

  constructor() {
    this.ruta.paramMap.subscribe((m) => this.id.set(Number(m.get('id'))));
    // Cada vez que cambia el servicio consultado se vuelven a pedir los relacionados
    effect(() => {
      const id = this.id();
      if (!Number.isInteger(id) || id <= 0) return;
      untracked(() => this.cargarRelacionados(id));
    });
  }

  private async cargarRelacionados(id: number) {
    this.cargando.set(true);
    this.error.set('');
    this.relacionados.set([]);
    const r = await this.datos.serviciosRelacionados(id);
    // Si el cliente ya navegó a otro servicio, se descarta esta respuesta
    if (id !== this.id()) return;
    this.cargando.set(false);
    if (r.error) this.error.set(r.error);
    else this.relacionados.set(r.datos);
  }
}
