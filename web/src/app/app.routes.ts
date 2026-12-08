import type { Route, Routes } from '@angular/router';
import { destinoInicial, invitadoGuard, rolGuard } from './core/auth/guards';
import type { Rol } from './core/auth/sesion';
import type { Area } from './core/layout/layout-panel';
import { RUTAS_DESARROLLO } from './rutas-desarrollo';

/**
 * Panel de un rol: layout comun (cabecera, menu de ADMIN) y su contenido. ADMIN entra a todos (RN-16).
 * El contenido es provisional hasta la F-HU de cada area (F-07 mozo, F-13 cocina, F-15 caja, F-21 admin).
 */
function panel(area: Area, rol: Rol, titulo: string, descripcion: string): Route {
  return {
    path: area,
    canActivate: [rolGuard(rol)],
    loadComponent: () => import('./core/layout/layout-panel').then((m) => m.LayoutPanel),
    data: { area },
    children: [
      {
        path: '',
        title: `${titulo} · Cevichería Lourdes`,
        loadComponent: () =>
          import('./core/layout/panel-provisional').then((m) => m.PanelProvisional),
        data: { titulo, descripcion },
      },
    ],
  };
}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: () => destinoInicial() },
  {
    path: 'login',
    title: 'Ingresar · Cevichería Lourdes',
    canActivate: [invitadoGuard],
    loadComponent: () => import('./features/login/pages/login-page').then((m) => m.LoginPage),
  },
  panel('mozo', 'MOZO', 'Mesas', 'Aquí verás las 14 mesas y tomarás pedidos.'),
  panel('cocina', 'COCINA', 'Cola de cocina', 'Aquí llegarán los pedidos en orden de llegada.'),
  panel('caja', 'ADMIN', 'Caja', 'Aquí abrirás la caja del día y cobrarás las cuentas.'),
  panel('admin', 'ADMIN', 'Administración', 'Aquí gestionarás usuarios, carta e insumos.'),
  ...RUTAS_DESARROLLO,
  { path: '**', redirectTo: () => destinoInicial() },
];
