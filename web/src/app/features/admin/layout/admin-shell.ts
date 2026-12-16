import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideBanknote,
  LucideBellRing,
  LucideShield,
  LucideTrendingUp,
  LucideUtensils,
} from '@lucide/angular';

export interface SeccionAdmin {
  readonly ruta: string;
  readonly texto: string;
  readonly exacto: boolean;
  readonly icono: 'reportes' | 'usuarios' | 'carta' | 'insumos' | 'gastos';
}

export const SECCIONES_ADMIN: readonly SeccionAdmin[] = [
  { ruta: '/admin/reportes', texto: 'Reportes', exacto: false, icono: 'reportes' },
  { ruta: '/admin/usuarios', texto: 'Usuarios', exacto: false, icono: 'usuarios' },
  { ruta: '/admin/carta', texto: 'Carta', exacto: false, icono: 'carta' },
  { ruta: '/admin/insumos', texto: 'Insumos', exacto: false, icono: 'insumos' },
  { ruta: '/admin/gastos', texto: 'Gastos', exacto: false, icono: 'gastos' },
];

/**
 * Contenedor de las pantallas de administracion (`/admin/*`). Desde `lg` las secciones van en un sidebar fijo a la
 * izquierda (`w-56`, sticky, una por fila); en celular y tablet vertical son pestanas horizontales desplazables
 * (>= 48 px). La lista `SECCIONES_ADMIN` es lo unico que hay que ampliar para sumar una seccion (Reportes).
 */
@Component({
  selector: 'app-admin-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideBanknote,
    LucideBellRing,
    LucideShield,
    LucideTrendingUp,
    LucideUtensils,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-4 lg:flex-row lg:items-start lg:gap-6' },
  template: `
    <nav
      aria-label="Secciones de administración"
      data-testid="nav-admin"
      class="-mx-seguro overflow-x-auto px-seguro pb-1 lg:sticky lg:top-4 lg:mx-0 lg:w-56 lg:shrink-0 lg:overflow-visible lg:rounded-2xl lg:bg-superficie lg:p-2 lg:shadow-tarjeta lg:ring-1 lg:ring-borde"
    >
      <ul class="flex gap-2 lg:flex-col lg:gap-1">
        @for (seccion of secciones; track seccion.ruta) {
          <li class="shrink-0 lg:shrink">
            <a
              [routerLink]="seccion.ruta"
              routerLinkActive
              #rla="routerLinkActive"
              [routerLinkActiveOptions]="{ exact: seccion.exacto }"
              ariaCurrentWhenActive="page"
              class="press inline-flex min-h-toque items-center gap-2 rounded-xl px-4 font-semibold ring-1 lg:w-full"
              [class]="
                rla.isActive
                  ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                  : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta hover:ring-enlace'
              "
            >
              @switch (seccion.icono) {
                @case ('reportes') {
                  <svg lucideTrendingUp class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @case ('carta') {
                  <svg lucideUtensils class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @case ('insumos') {
                  <svg lucideBellRing class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @case ('gastos') {
                  <svg lucideBanknote class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @default {
                  <svg lucideShield class="size-5 shrink-0" aria-hidden="true"></svg>
                }
              }
              <span>{{ seccion.texto }}</span>
            </a>
          </li>
        }
      </ul>
    </nav>

    <div class="flex min-w-0 flex-1 flex-col gap-5">
      <router-outlet />
    </div>
  `,
})
export class AdminShell {
  protected readonly secciones = SECCIONES_ADMIN;
}
