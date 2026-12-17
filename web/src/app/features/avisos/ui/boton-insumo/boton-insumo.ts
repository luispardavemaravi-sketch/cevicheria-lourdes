import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  LucideChefHat,
  LucideCircleCheck,
  LucideCircleDot,
  LucideClock,
  LucideFlame,
} from '@lucide/angular';
import type { EstadoBoton, VistaInsumo } from '../../data-access/avisos';

interface Estilo {
  readonly clases: string;
  readonly texto: string;
}

/** Colores solo por token (aviso-*): gris, rojo, ambar y verde, cada uno con su texto AA. */
const ESTILOS: Record<EstadoBoton, Estilo> = {
  nada: { clases: 'bg-aviso-nada text-sobre-aviso-nada', texto: 'Sin aviso' },
  pendiente: { clases: 'bg-aviso-pendiente text-sobre-aviso-pendiente', texto: 'Pedido a cocina' },
  preparando: {
    clases: 'bg-aviso-preparando text-sobre-aviso-preparando',
    texto: 'Cocina preparando',
  },
  listo: { clases: 'bg-aviso-listo text-sobre-aviso-listo', texto: 'Listo' },
};

/**
 * Boton de un insumo (CLAUDE.md, Avisos de insumo). El estado se dice con texto e icono, nunca solo con el
 * color. Un aviso URGENTE lleva el chip coral URGENTE; si ademas esta PENDIENTE, el chip y el icono parpadean
 * (el boton queda quieto para no bajar el contraste del texto). Con prefers-reduced-motion no parpadea.
 */
@Component({
  selector: 'app-boton-insumo',
  imports: [LucideChefHat, LucideCircleCheck, LucideCircleDot, LucideClock, LucideFlame],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <button
      type="button"
      class="press flex h-full min-h-24 w-full flex-col items-start justify-between gap-2 rounded-xl p-3 text-left ring-1 ring-borde disabled:cursor-wait"
      [class]="estilo().clases"
      [disabled]="bloqueado()"
      [attr.aria-busy]="bloqueado() || null"
      (click)="tocar.emit()"
    >
      <span class="flex w-full flex-wrap items-start justify-between gap-2">
        <span class="min-w-0 text-lg font-bold leading-tight">{{ nombre() }}</span>
        @if (vista().urgente && vista().estado !== 'listo' && vista().estado !== 'nada') {
          <span
            class="inline-flex shrink-0 items-center gap-1 rounded-full bg-coral-500 px-2 py-0.5 text-sm font-bold text-neutral-900"
            [class.animate-parpadeo]="vista().estado === 'pendiente'"
            data-testid="chip-urgente"
          >
            <svg lucideFlame class="size-4" aria-hidden="true"></svg>
            URGENTE
          </span>
        }
      </span>
      <span class="inline-flex items-center gap-1.5 text-base font-semibold">
        @switch (vista().estado) {
          @case ('pendiente') {
            <svg lucideClock class="size-5 shrink-0" aria-hidden="true"></svg>
          }
          @case ('preparando') {
            <svg lucideChefHat class="size-5 shrink-0" aria-hidden="true"></svg>
          }
          @case ('listo') {
            <svg lucideCircleCheck class="size-5 shrink-0" aria-hidden="true"></svg>
          }
          @default {
            <svg lucideCircleDot class="size-5 shrink-0" aria-hidden="true"></svg>
          }
        }
        {{ estilo().texto }}
      </span>
    </button>
  `,
})
export class BotonInsumo {
  readonly nombre = input.required<string>();
  readonly vista = input.required<VistaInsumo>();
  /** Mientras espera la respuesta del backend: no admite otro toque. */
  readonly bloqueado = input(false);

  readonly tocar = output<void>();

  protected readonly estilo = computed(() => ESTILOS[this.vista().estado]);
}
