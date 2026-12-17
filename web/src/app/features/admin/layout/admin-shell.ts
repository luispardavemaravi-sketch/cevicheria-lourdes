import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  afterNextRender,
  inject,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideBanknote,
  LucideBellRing,
  LucideShield,
  LucideTrendingUp,
  LucideUtensils,
} from '@lucide/angular';
import { filter } from 'rxjs';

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
      #navAdmin
      aria-label="Secciones de administración"
      data-testid="nav-admin"
      class="sin-scrollbar -mx-seguro snap-x snap-mandatory overflow-x-auto px-seguro pb-1 lg:sticky lg:top-4 lg:mx-0 lg:w-56 lg:shrink-0 lg:overflow-visible lg:rounded-xl lg:bg-superficie lg:p-2 lg:ring-1 lg:ring-borde"
    >
      <ul class="flex gap-2 pr-4 lg:flex-col lg:gap-1 lg:pr-0">
        @for (seccion of secciones; track seccion.ruta) {
          <li class="shrink-0 snap-start lg:shrink">
            <a
              [routerLink]="seccion.ruta"
              routerLinkActive
              #rla="routerLinkActive"
              [routerLinkActiveOptions]="{ exact: seccion.exacto }"
              ariaCurrentWhenActive="page"
              class="press inline-flex min-h-toque items-center gap-2 rounded-xl px-4 font-semibold ring-1 lg:w-full"
              [class]="
                rla.isActive
                  ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
                  : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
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
  private readonly router = inject(Router);
  private readonly navAdmin = viewChild<ElementRef<HTMLElement>>('navAdmin');
  protected readonly secciones = SECCIONES_ADMIN;

  constructor() {
    afterNextRender(() => this.centrarActivo());
    const sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => queueMicrotask(() => this.centrarActivo()));
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
  }

  private centrarActivo(): void {
    const nav = this.navAdmin()?.nativeElement;
    if (!nav || nav.scrollWidth <= nav.clientWidth) {
      return;
    }
    const activo = nav.querySelector<HTMLElement>('a[aria-current="page"]');
    if (activo && typeof activo.scrollIntoView === 'function') {
      activo.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' });
    }
  }
}
