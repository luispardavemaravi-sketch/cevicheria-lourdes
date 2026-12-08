import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Tonos con significado de negocio (tokens de CLAUDE.md):
 * - mesas: libre, ocupada, listo (PEDIDO_LISTO, con pulso);
 * - avisos de insumo: pendiente, preparando, hecho (LISTO), urgente (prioridad URGENTE, coral);
 * - generales: peligro, neutro.
 */
export type TonoEstado =
  | 'libre'
  | 'ocupada'
  | 'listo'
  | 'pendiente'
  | 'preparando'
  | 'hecho'
  | 'urgente'
  | 'peligro'
  | 'neutro';

const TONOS: Record<TonoEstado, string> = {
  libre: 'bg-mesa-libre text-sobre-mesa-libre',
  ocupada: 'bg-mesa-ocupada text-sobre-mesa-ocupada',
  listo: 'bg-mesa-listo text-sobre-mesa-listo',
  pendiente: 'bg-aviso-pendiente text-sobre-aviso-pendiente',
  preparando: 'bg-aviso-preparando text-sobre-aviso-preparando',
  hecho: 'bg-aviso-listo text-sobre-aviso-listo',
  urgente: 'bg-coral-500 text-neutral-900',
  peligro: 'bg-peligro-600 text-white',
  neutro: 'bg-superficie-alta text-texto',
};

/**
 * Etiqueta de estado: color + texto siempre (el color nunca es la unica senal).
 *
 *   <app-badge-estado tono="listo" [pulso]="true">Pedido listo</app-badge-estado>
 */
@Component({
  selector: 'app-badge-estado',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'clases()' },
  template: `<span
      class="size-2 shrink-0 rounded-full bg-current opacity-80"
      aria-hidden="true"
    ></span
    ><ng-content />`,
})
export class BadgeEstado {
  readonly tono = input.required<TonoEstado>();
  /** Pulso de atencion (p. ej. PEDIDO_LISTO). Se apaga con prefers-reduced-motion. */
  readonly pulso = input(false);

  protected readonly clases = computed(() =>
    [
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold',
      TONOS[this.tono()],
      this.pulso() ? 'animate-pulso' : '',
    ].join(' '),
  );
}
