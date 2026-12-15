import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Marca } from '../marca/marca';

/**
 * Cabecera de marca: degradado oceano con un patron de olas sutil (SVG en linea, local) y el logo.
 * A la derecha, lo que se proyecte (estado de conexion, usuario, acciones). Respeta la muesca del iPhone.
 *
 *   <app-cabecera subtitulo="Mozo · Mesas">
 *     <button appBoton variante="fantasma">Salir</button>
 *   </app-cabecera>
 */
@Component({
  selector: 'app-cabecera',
  imports: [Marca],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'relative isolate block overflow-hidden border-b border-borde bg-linear-to-br from-cabecera-desde via-cabecera-medio to-cabecera-hasta text-white',
  },
  template: `
    <svg class="absolute inset-0 -z-10 size-full" aria-hidden="true">
      <defs>
        <pattern id="cabecera-olas" width="64" height="20" patternUnits="userSpaceOnUse">
          <path
            d="M0 10c8 0 8-6 16-6s8 6 16 6 8-6 16-6 8 6 16 6"
            fill="none"
            class="stroke-primary-300"
            stroke-width="1.5"
            opacity="0.18"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#cabecera-olas)" />
    </svg>
    <div
      class="flex items-center justify-between gap-4 px-seguro pt-seguro pb-3 lg:px-8"
      [class]="completo() ? '' : 'mx-auto w-full max-w-7xl'"
    >
      <div class="flex min-w-0 items-center gap-4">
        <app-marca />
        @if (subtitulo(); as texto) {
          <span class="hidden h-8 w-px bg-primary-500 sm:block" aria-hidden="true"></span>
          <span class="hidden truncate text-base font-medium text-primary-100 sm:block">{{
            texto
          }}</span>
        }
      </div>
      <div class="flex min-w-0 flex-1 justify-center"><ng-content select="[cabeceraNav]" /></div>
      <div class="flex shrink-0 items-center gap-2"><ng-content /></div>
    </div>
  `,
})
export class Cabecera {
  readonly subtitulo = input<string>();
  /** Sin limite de ancho (kiosko de cocina). Por defecto el contenido se limita a max-w-7xl y se centra. */
  readonly completo = input(false);
}
