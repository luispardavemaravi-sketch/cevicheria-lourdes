import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LucideClipboardList, LucideSettings, LucideWallet } from '@lucide/angular';

type IconoPanel = 'caja' | 'mozo' | 'admin';

/** Menu de ADMIN (mama en la tablet de caja): entra por Caja y cambia a Mozo o Admin. */
const PANELES_ADMIN: readonly { ruta: string; texto: string; icono: IconoPanel }[] = [
  { ruta: '/caja', texto: 'Caja', icono: 'caja' },
  { ruta: '/mozo', texto: 'Mozo', icono: 'mozo' },
  { ruta: '/admin', texto: 'Admin', icono: 'admin' },
];

/**
 * Pestanas de area para ADMIN (Caja | Mozo | Admin). Dos variantes con el mismo marcado:
 *  - `cabecera` (lg+): integradas en la cabecera de marca, sobre el degradado.
 *  - `barra` (< lg): una barra compacta bajo la cabecera, con targets >= 48 px.
 */
@Component({
  selector: 'app-nav-paneles',
  imports: [RouterLink, RouterLinkActive, LucideWallet, LucideClipboardList, LucideSettings],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav
      aria-label="Paneles"
      [class]="
        variante() === 'barra'
          ? 'border-b border-borde bg-superficie shadow-tarjeta'
          : ''
      "
    >
      <ul [class]="variante() === 'barra' ? 'flex gap-1 px-seguro' : 'flex items-center gap-1'">
        @for (panel of paneles; track panel.ruta) {
          <li [class]="variante() === 'barra' ? 'flex-1' : ''">
            <a
              [routerLink]="panel.ruta"
              routerLinkActive
              #rla="routerLinkActive"
              ariaCurrentWhenActive="page"
              class="press flex min-h-toque items-center justify-center gap-2 font-semibold"
              [class]="clases(rla.isActive)"
            >
              @switch (panel.icono) {
                @case ('caja') {
                  <svg lucideWallet class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @case ('mozo') {
                  <svg lucideClipboardList class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @default {
                  <svg lucideSettings class="size-5 shrink-0" aria-hidden="true"></svg>
                }
              }
              {{ panel.texto }}
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class NavPaneles {
  readonly variante = input<'cabecera' | 'barra'>('barra');
  protected readonly paneles = PANELES_ADMIN;

  protected clases(activo: boolean): string {
    if (this.variante() === 'barra') {
      return activo
        ? 'border-b-3 border-enlace px-4 text-enlace'
        : 'border-b-3 border-transparent px-4 text-texto-suave hover:text-texto';
    }
    return activo
      ? 'rounded-xl bg-vidrio px-4 text-white ring-1 ring-vidrio-borde'
      : 'rounded-xl px-4 text-primary-100 hover:bg-vidrio hover:text-white';
  }
}
