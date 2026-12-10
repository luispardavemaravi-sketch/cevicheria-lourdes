import type { Route, Routes } from '@angular/router';
import { destinoInicial, invitadoGuard, rolGuard } from './core/auth/guards';
import type { Rol } from './core/auth/sesion';
import type { Area } from './core/layout/layout-panel';
import { RUTAS_DESARROLLO } from './rutas-desarrollo';

/**
 * Panel de un rol: layout comun (cabecera, menu de ADMIN) y su contenido. ADMIN entra a todos (RN-16).
 * El contenido es provisional hasta la F-HU de cada area (F-13 cocina, F-15 caja, F-21 admin); mozo tiene su mapa (F-07).
 */
function provisional(path: string, titulo: string, descripcion: string): Route {
  return {
    path,
    title: `${titulo} · Cevichería Lourdes`,
    loadComponent: () => import('./core/layout/panel-provisional').then((m) => m.PanelProvisional),
    data: { titulo, descripcion },
  };
}

function panel(area: Area, rol: Rol, children: Routes): Route {
  return {
    path: area,
    canActivate: [rolGuard(rol)],
    loadComponent: () => import('./core/layout/layout-panel').then((m) => m.LayoutPanel),
    data: { area },
    children,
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
  panel('mozo', 'MOZO', [
    {
      path: '',
      title: 'Mesas · Cevichería Lourdes',
      loadComponent: () =>
        import('./features/mozo/mapa/pages/mapa-mesas-page').then((m) => m.MapaMesasPage),
    },
    {
      path: 'mesa/:numero',
      title: 'Pedido de mesa · Cevichería Lourdes',
      loadComponent: () =>
        import('./features/mozo/pedido/pages/pedido-mesa-page').then((m) => m.PedidoMesaPage),
    },
    {
      path: 'para-llevar',
      title: 'Para llevar · Cevichería Lourdes',
      data: { paraLlevar: true },
      loadComponent: () =>
        import('./features/mozo/pedido/pages/pedido-mesa-page').then((m) => m.PedidoMesaPage),
    },
    {
      path: 'listos',
      title: 'Pedidos listos · Cevichería Lourdes',
      loadComponent: () =>
        import('./features/mozo/listos/pages/pedidos-listos-page').then((m) => m.PedidosListosPage),
    },
    {
      path: 'cuenta/:cuentaId',
      title: 'Cuenta de mesa · Cevichería Lourdes',
      loadComponent: () =>
        import('./features/mozo/cuenta/pages/cuenta-mesa-page').then((m) => m.CuentaMesaPage),
    },
    {
      path: 'cuenta/:cuentaId/agregar',
      title: 'Agregar a la cuenta · Cevichería Lourdes',
      loadComponent: () =>
        import('./features/mozo/pedido/pages/pedido-mesa-page').then((m) => m.PedidoMesaPage),
    },
  ]),
  panel('cocina', 'COCINA', [
    {
      path: '',
      title: 'Cola de cocina · Cevichería Lourdes',
      loadComponent: () =>
        import('./features/cocina/cola/pages/cola-cocina-page').then((m) => m.ColaCocinaPage),
    },
    {
      path: 'porciones',
      title: 'Porciones del día · Cevichería Lourdes',
      loadComponent: () =>
        import('./features/cocina/porciones/pages/porciones-page').then((m) => m.PorcionesPage),
    },
  ]),
  panel('caja', 'ADMIN', [
    {
      path: '',
      title: 'Caja · Cevichería Lourdes',
      loadComponent: () => import('./features/caja/pages/caja-page').then((m) => m.CajaPage),
    },
  ]),
  panel('admin', 'ADMIN', [
    provisional('', 'Administración', 'Aquí gestionarás usuarios, carta e insumos.'),
  ]),
  ...RUTAS_DESARROLLO,
  { path: '**', redirectTo: () => destinoInicial() },
];
