import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  type LucideIcon,
  LucideBellRing,
  LucideCircleCheck,
  LucideClock,
  LucideDynamicIcon,
  LucideUtensils,
} from '@lucide/angular';
import { formatearSoles } from '../../../../shared/util/formato-dinero';

/** Estados de mesa del backend (HU-11, /topic/mesas). */
export type EstadoMesa = 'LIBRE' | 'OCUPADA' | 'PEDIDO_LISTO';

interface EstiloMesa {
  readonly etiqueta: string;
  readonly icono: LucideIcon;
  readonly tarjeta: string;
  readonly insignia: string;
}

/** Tinte de fondo + borde fuerte por estado; la insignia lleva icono y texto (el color no es la unica senal). */
const ESTILOS: Record<EstadoMesa, EstiloMesa> = {
  LIBRE: {
    etiqueta: 'Libre',
    icono: LucideCircleCheck,
    tarjeta:
      'bg-superficie border-l-4 border-trazo-exito ring-1 ring-borde hover:ring-trazo-exito',
    insignia: 'text-tinta-exito',
  },
  OCUPADA: {
    etiqueta: 'Ocupada',
    icono: LucideUtensils,
    tarjeta:
      'bg-tinte-atencion border-l-4 border-trazo-atencion ring-1 ring-borde hover:ring-trazo-atencion',
    insignia: 'text-tinta-atencion',
  },
  PEDIDO_LISTO: {
    etiqueta: 'Pedido listo',
    icono: LucideBellRing,
    tarjeta: 'brillo-info bg-tinte-info border-l-4 border-trazo-info ring-2 ring-trazo-info',
    insignia: 'text-tinta-info',
  },
};

/**
 * Tarjeta de una mesa en el mapa del mozo: numero grande, estado (color + icono + texto), total de la cuenta
 * y minutos desde que se abrio. El total y los minutos llegan calculados (backend y hora del servidor).
 *
 * El nombre accesible sale del texto visible ("Mesa 4 Ocupada S/ 42.50 18 min"), como pide WCAG 2.5.3.
 *
 *   <app-tarjeta-mesa [numero]="4" estado="OCUPADA" total="42.50" [minutos]="18" (seleccionar)="abrir(4)" />
 */
@Component({
  selector: 'app-tarjeta-mesa',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full', '[style.--i]': 'indice()', '[class.cascada]': 'indice() !== null' },
  template: `
    <button type="button" [class]="clases()" (click)="seleccionar.emit()">
      <span class="flex items-start justify-between gap-2">
        <span class="font-display text-4xl leading-none font-extrabold tracking-tight text-texto cifras sm:text-5xl"
          ><span class="sr-only">Mesa </span>{{ numero() }}&ngsp;</span
        >
        <span
          class="grid size-8 shrink-0 place-items-center rounded-full bg-superficie-alta ring-1 ring-current/25 sm:size-9"
          [class]="estilo().insignia"
        >
          <span class="inline-flex" [class.animate-pulso]="estado() === 'PEDIDO_LISTO'"
            ><svg [lucideIcon]="estilo().icono" class="size-4 sm:size-5" [strokeWidth]="2.5"></svg
          ></span>
        </span>
      </span>
      <span class="text-xs font-bold tracking-wide uppercase sm:text-sm" [class]="estilo().insignia">{{
        estilo().etiqueta
      }}</span>&ngsp;
      <span
        class="mt-auto flex flex-wrap items-end justify-between gap-x-2 gap-y-0.5 pt-2 text-xs text-texto-suave cifras sm:text-sm"
      >
        @if (estado() === 'LIBRE') {
          <span>Toca para abrir</span>
        } @else {
          <span class="text-sm font-semibold whitespace-nowrap text-texto sm:text-base">{{
            totalFormateado()
          }}</span>
          @if (minutos() !== null) {
            <span class="inline-flex items-center gap-1 whitespace-nowrap"
              ><svg [lucideIcon]="reloj" class="size-3.5 shrink-0"></svg>{{ minutos() }} min</span
            >
          }
        }
      </span>
    </button>
  `,
})
export class TarjetaMesa {
  readonly numero = input.required<number>();
  readonly estado = input.required<EstadoMesa>();
  /** Total de la cuenta abierta tal como lo da el backend ("42.50" o 42.5): solo se formatea. */
  readonly total = input<string | number | null>(null);
  /** Minutos desde que se abrio la cuenta (calculados con la hora del servidor). */
  readonly minutos = input<number | null>(null);
  readonly indice = input<number | null>(null);

  readonly seleccionar = output<void>();

  protected readonly reloj = LucideClock;
  protected readonly estilo = computed(() => ESTILOS[this.estado()]);
  protected readonly totalFormateado = computed(() => {
    const total = this.total();
    return total === null ? '' : formatearSoles(total);
  });

  protected readonly clases = computed(() =>
    [
      'press elevable flex h-full min-h-32 w-full flex-col gap-1 rounded-xl p-3 text-left sm:p-3.5',
      this.estilo().tarjeta,
    ].join(' '),
  );
}
