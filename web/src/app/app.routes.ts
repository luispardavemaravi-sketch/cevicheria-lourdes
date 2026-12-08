import type { Routes } from '@angular/router';

/** Rutas lazy por area (CLAUDE.md). Login y las areas por rol se agregan desde F-04. */
export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Cevichería Lourdes',
    loadComponent: () => import('./features/inicio/pages/inicio-page').then((m) => m.InicioPage),
  },
  { path: '**', redirectTo: '' },
];
