import { isDevMode } from '@angular/core';
import type { Routes } from '@angular/router';

/** Catalogo del design system: solo en desarrollo (no existe en el build de produccion). */
const rutasDesarrollo: Routes = isDevMode()
  ? [
      {
        path: 'ui',
        title: 'Catálogo de componentes',
        loadComponent: () =>
          import('./features/catalogo-ui/pages/catalogo-ui-page').then((m) => m.CatalogoUiPage),
      },
      {
        path: 'ui/login',
        title: 'Maqueta del login',
        loadComponent: () =>
          import('./features/catalogo-ui/pages/login-maqueta-page').then((m) => m.LoginMaquetaPage),
      },
    ]
  : [];

/** Rutas lazy por area (CLAUDE.md). Login y las areas por rol se agregan desde F-04. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Cevichería Lourdes',
    loadComponent: () => import('./features/inicio/pages/inicio-page').then((m) => m.InicioPage),
  },
  ...rutasDesarrollo,
  { path: '**', redirectTo: '' },
];
