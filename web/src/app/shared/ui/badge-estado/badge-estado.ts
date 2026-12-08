import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  type LucideIcon,
  LucideBellRing,
  LucideChefHat,
  LucideCircleAlert,
  LucideCircleCheck,
  LucideCircleDot,
  LucideClock,
  LucideDynamicIcon,
  LucideFlame,
  LucideUtensils,
} from '@lucide/angular';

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

interface EstiloTono {
  readonly clases: string;
  readonly icono: LucideIcon;
}

/** Fondo suave (tinte) + borde y texto fuertes: legible (AA) y sin bloques saturados. */
const TONOS: Record<TonoEstado, EstiloTono> = {
  libre: { clases: 'bg-tinte-exito text-tinta-exito ring-trazo-exito', icono: LucideCircleCheck },
  ocupada: {
    clases: 'bg-tinte-atencion text-tinta-atencion ring-trazo-atencion',
    icono: LucideUtensils,
  },
  listo: {
    clases: 'bg-tinte-info text-tinta-info ring-trazo-info shadow-brillo-info',
    icono: LucideBellRing,
  },
  pendiente: {
    clases: 'bg-tinte-peligro text-tinta-peligro ring-trazo-peligro',
    icono: LucideClock,
  },
  preparando: {
    clases: 'bg-tinte-atencion text-tinta-atencion ring-trazo-atencion',
    icono: LucideChefHat,
  },
  hecho: { clases: 'bg-tinte-exito text-tinta-exito ring-trazo-exito', icono: LucideCircleCheck },
  urgente: {
    clases: 'bg-tinte-coral text-tinta-coral ring-trazo-coral shadow-brillo-coral',
    icono: LucideFlame,
  },
  peligro: {
    clases: 'bg-tinte-peligro text-tinta-peligro ring-trazo-peligro',
    icono: LucideCircleAlert,
  },
  neutro: { clases: 'bg-tinte-neutro text-tinta-neutro ring-trazo-neutro', icono: LucideCircleDot },
};

/**
 * Etiqueta de estado: icono + texto siempre (el color nunca es la unica senal).
 *
 *   <app-badge-estado tono="listo" [pulso]="true">Pedido listo</app-badge-estado>
 */
@Component({
  selector: 'app-badge-estado',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class]': 'clases()' },
  template: `<span
      class="inline-flex shrink-0"
      [class.animate-pulso]="pulso()"
      [attr.data-pulso]="pulso() || null"
      ><svg [lucideIcon]="estilo().icono" class="size-4" [strokeWidth]="2.5"></svg></span
    ><ng-content />`,
})
export class BadgeEstado {
  readonly tono = input.required<TonoEstado>();
  /** Pulso de atencion en el icono (p. ej. PEDIDO_LISTO). Se apaga con prefers-reduced-motion. */
  readonly pulso = input(false);

  protected readonly estilo = computed(() => TONOS[this.tono()]);

  protected readonly clases = computed(() =>
    [
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ring-1 ring-inset',
      this.estilo().clases,
    ].join(' '),
  );
}
