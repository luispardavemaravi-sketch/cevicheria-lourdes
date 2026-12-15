import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideBanknote, LucideBellRing, LucideShield, LucideUtensils } from '@lucide/angular';

export interface SeccionAdmin {
  readonly ruta: string;
  readonly texto: string;
  readonly exacto: boolean;
  readonly icono: 'usuarios' | 'carta' | 'insumos' | 'gastos';
}

export const SECCIONES_ADMIN: readonly SeccionAdmin[] = [
  { ruta: '/admin', texto: 'Usuarios', exacto: true, icono: 'usuarios' },
  { ruta: '/admin/carta', texto: 'Carta', exacto: false, icono: 'carta' },
  { ruta: '/admin/insumos', texto: 'Insumos', exacto: false, icono: 'insumos' },
  { ruta: '/admin/gastos', texto: 'Gastos', exacto: false, icono: 'gastos' },
];

/**
 * Contenedor de las pantallas de administracion (`/admin/*`):
 * barra tactil de secciones (>= 48 px, sin desborde en celular) y `<router-outlet />`.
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
    LucideUtensils,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <nav aria-label="Secciones de administración" data-testid="nav-admin">
      <ul class="flex flex-wrap gap-2">
        @for (seccion of secciones; track seccion.ruta) {
          <li>
            <a
              [routerLink]="seccion.ruta"
              routerLinkActive
              #rla="routerLinkActive"
              [routerLinkActiveOptions]="{ exact: seccion.exacto }"
              ariaCurrentWhenActive="page"
              class="press inline-flex min-h-toque items-center gap-2 rounded-xl px-4 font-semibold ring-1"
              [class]="
                rla.isActive
                  ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                  : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta hover:ring-enlace'
              "
            >
              @switch (seccion.icono) {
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

    <router-outlet />
  `,
})
export class AdminShell {
  protected readonly secciones = SECCIONES_ADMIN;
}
