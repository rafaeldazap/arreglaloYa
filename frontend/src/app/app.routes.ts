import { Routes } from '@angular/router';
import { Inicio } from './pages/inicio/inicio';
import { Login } from './pages/login/login';
import { Registro } from './pages/registro/registro';
import { Buscar } from './pages/buscar/buscar';
import { PerfilTrabajador } from './pages/perfil-trabajador/perfil-trabajador';
import { NuevaSolicitud } from './pages/nueva-solicitud/nueva-solicitud';
import { MisPedidos } from './pages/mis-pedidos/mis-pedidos';
import { DetallePedido } from './pages/detalle-pedido/detalle-pedido';
import { PanelTrabajador } from './pages/panel-trabajador/panel-trabajador';

import { Escalamiento } from './pages/escalamiento/escalamiento';
import { rolGuard } from './services/rol.guard';
import { MiCuenta } from './pages/mi-cuenta/mi-cuenta';

export const routes: Routes = [
  { path: '', component: Inicio },
  { path: 'login', component: Login },
  { path: 'registro', component: Registro },
  { path: 'buscar', component: Buscar },
  { path: 'trabajador/:id', component: PerfilTrabajador },
  { path: 'nueva-solicitud', component: NuevaSolicitud, canActivate: [rolGuard('CLIENTE')] },
  { path: 'mis-pedidos', component: MisPedidos, canActivate: [rolGuard('CLIENTE')] },
  { path: 'pedido/:id', component: DetallePedido, canActivate: [rolGuard('CLIENTE')] },
  { path: 'panel-trabajador', component: PanelTrabajador, canActivate: [rolGuard('TRABAJADOR')] },

  { path: 'admin/escalamiento', component: Escalamiento, canActivate: [rolGuard('ADMIN')] },
  // Carga diferida: el panel de admin (con Chart.js) solo se descarga cuando entra un administrador
  {
    path: 'admin',
    loadComponent: () => import('./pages/admin/admin').then((m) => m.Admin),
    canActivate: [rolGuard('ADMIN')],
  },
  { path: 'mi-cuenta', component: MiCuenta, canActivate: [rolGuard('CLIENTE', 'TRABAJADOR', 'ADMIN')] },
  { path: '**', redirectTo: '' },
];
