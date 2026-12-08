import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService, type TipoToast } from './toast.service';

const ICONO: Record<TipoToast, string> = {
  exito: 'text-accent-400',
  error: 'text-peligro-400',
  info: 'text-primary-300',
  aviso: 'text-coral-400',
};

const ETIQUETA: Record<TipoToast, string> = {
  exito: 'Listo',
  error: 'Error',
  info: 'Aviso',
  aviso: 'Atención',
};

/**
 * Contenedor unico de toasts (en la raiz de la app). Abajo y centrado en el celular, arriba a la derecha en
 * pantallas anchas. Los errores se anuncian con role="alert"; el resto con role="status".
 */
@Component({
  selector: 'app-toasts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 pb-seguro sm:inset-x-auto sm:top-0 sm:right-0 sm:bottom-auto sm:items-end',
    'aria-label': 'Notificaciones',
    role: 'region',
  },
  template: `
    @for (toast of servicio.toasts(); track toast.id) {
      <div
        class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-neutral-900 py-3 pr-2 pl-4 text-neutral-50 shadow-lg"
        [attr.role]="toast.tipo === 'error' ? 'alert' : 'status'"
        animate.enter="animate-entrada"
        animate.leave="animate-salida"
      >
        <span
          class="size-2.5 shrink-0 rounded-full bg-current"
          [class]="icono[toast.tipo]"
          aria-hidden="true"
        ></span>
        <p class="min-w-0 flex-1 text-base">
          <span class="sr-only">{{ etiqueta[toast.tipo] }}: </span>{{ toast.mensaje }}
        </p>
        @if (toast.accion; as accion) {
          <button
            type="button"
            class="press min-h-toque shrink-0 rounded-xl px-3 font-semibold text-primary-200 hover:bg-neutral-800"
            (click)="servicio.ejecutarAccion(toast.id)"
          >
            {{ accion.texto }}
          </button>
        }
        <button
          type="button"
          class="press grid size-toque shrink-0 place-items-center rounded-xl text-neutral-300 hover:bg-neutral-800"
          aria-label="Cerrar notificación"
          (click)="servicio.cerrar(toast.id)"
        >
          <svg class="size-5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="m5 5 10 10M15 5 5 15"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </div>
    }
  `,
})
export class Toasts {
  protected readonly servicio = inject(ToastService);
  protected readonly icono = ICONO;
  protected readonly etiqueta = ETIQUETA;
}
