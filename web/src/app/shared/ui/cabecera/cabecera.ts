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
    class: 'relative isolate block border-b border-borde bg-cabecera-medio text-white',
  },
  template: `
    <div
      class="flex w-full items-center justify-between gap-2 px-seguro pt-seguro pb-3 sm:gap-3 sm:px-6 lg:px-8"
    >
      <div class="flex min-w-0 shrink items-center gap-2.5 overflow-hidden sm:gap-3.5">
        <app-marca />
        @if (subtitulo(); as texto) {
          <span class="hidden h-7 w-px shrink-0 bg-primary-500 md:block" aria-hidden="true"></span>
          <span class="hidden truncate text-base font-medium text-primary-100 md:block">{{
            texto
          }}</span>
        }
      </div>
      <div class="hidden min-w-0 flex-1 justify-center xl:flex"><ng-content select="[cabeceraNav]" /></div>
      <div class="flex shrink-0 items-center gap-1.5 sm:gap-2"><ng-content /></div>
    </div>
  `,
})
export class Cabecera {
  readonly subtitulo = input<string>();
  /** Sin limite de ancho (kiosko de cocina). Por defecto el contenido se limita a max-w-7xl y se centra. */
  readonly completo = input(false);
}
