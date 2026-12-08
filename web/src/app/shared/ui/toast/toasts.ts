import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import {
  LucideCircleAlert,
  LucideCircleCheck,
  LucideInfo,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { CapaSuperiorService } from '../dialogo/capa-superior.service';
import { ToastService, type TipoToast } from './toast.service';

/** Franja de color a la izquierda y color del icono: el tipo se ve sin depender del texto. */
const ACENTO: Record<TipoToast, string> = {
  exito: 'border-accent-400 text-accent-400',
  error: 'border-peligro-400 text-peligro-400',
  info: 'border-primary-300 text-primary-300',
  aviso: 'border-coral-400 text-coral-400',
};

const ETIQUETA: Record<TipoToast, string> = {
  exito: 'Listo',
  error: 'Error',
  info: 'Aviso',
  aviso: 'Atención',
};

/**
 * Contenedor de toasts. Uno en la raiz (`dialogo` sin valor) y uno dentro de cada <app-dialogo>: con un dialogo
 * modal abierto, el navegador deja inerte lo de fuera, asi que los toasts se muestran en el dialogo de arriba
 * (CapaSuperiorService). Mismo estilo solido en todas las pantallas: fondo mar profundo, texto claro (AA).
 * Abajo y centrado en el celular; arriba a la derecha desde tablet.
 */
@Component({
  selector: 'app-toasts',
  imports: [LucideCircleCheck, LucideCircleAlert, LucideInfo, LucideTriangleAlert, LucideX],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-seguro pb-seguro sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-auto sm:items-end sm:pt-seguro',
    role: 'region',
    'aria-label': 'Notificaciones',
  },
  template: `
    @if (activo()) {
      @for (toast of servicio.toasts(); track toast.id) {
        <div
          class="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border-l-4 bg-primary-950 py-2 pr-2 pl-3 shadow-toast"
          [class]="acento[toast.tipo]"
          [attr.role]="toast.tipo === 'error' ? 'alert' : 'status'"
          animate.enter="animate-entrada"
          animate.leave="animate-salida"
        >
          @switch (toast.tipo) {
            @case ('exito') {
              <svg lucideCircleCheck class="size-6 shrink-0"></svg>
            }
            @case ('error') {
              <svg lucideCircleAlert class="size-6 shrink-0"></svg>
            }
            @case ('aviso') {
              <svg lucideTriangleAlert class="size-6 shrink-0"></svg>
            }
            @default {
              <svg lucideInfo class="size-6 shrink-0"></svg>
            }
          }
          <p class="min-w-0 flex-1 py-1.5 text-base font-medium text-neutral-50">
            <span class="sr-only">{{ etiqueta[toast.tipo] }}: </span>{{ toast.mensaje }}
          </p>
          @if (toast.accion; as accion) {
            <button
              type="button"
              class="press min-h-toque shrink-0 rounded-xl px-3 font-semibold text-primary-200 hover:bg-primary-900"
              (click)="servicio.ejecutarAccion(toast.id)"
            >
              {{ accion.texto }}
            </button>
          }
          <button
            type="button"
            class="press grid size-toque shrink-0 place-items-center rounded-xl text-neutral-300 hover:bg-primary-900"
            aria-label="Cerrar notificación"
            (click)="servicio.cerrar(toast.id)"
          >
            <svg lucideX class="size-5"></svg>
          </button>
        </div>
      }
    }
  `,
})
export class Toasts {
  /** Id del <app-dialogo> que lo contiene; sin valor, es el contenedor de la raiz. */
  readonly dialogo = input<number | null>(null);

  protected readonly servicio = inject(ToastService);
  private readonly capa = inject(CapaSuperiorService);
  protected readonly acento = ACENTO;
  protected readonly etiqueta = ETIQUETA;

  /** Solo un contenedor muestra los toasts: el del dialogo de arriba, o el de la raiz si no hay dialogos. */
  protected readonly activo = computed(() => this.capa.superior() === this.dialogo());
}
