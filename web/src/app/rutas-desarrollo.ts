import type { Routes } from '@angular/router';

/**
 * Rutas solo de desarrollo: el catalogo del design system. En el build de produccion angular.json reemplaza este
 * archivo por rutas-desarrollo.prod.ts (vacio), asi que su codigo ni siquiera llega al bundle.
 */
export const RUTAS_DESARROLLO: Routes = [
  {
    path: 'ui',
    title: 'Catálogo de componentes',
    loadComponent: () =>
      import('./features/catalogo-ui/pages/catalogo-ui-page').then((m) => m.CatalogoUiPage),
  },
];
