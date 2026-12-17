import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideBell, LucideInbox } from '@lucide/angular';

/** 'plato': no hay pedidos ni cuentas. 'campana': no hay avisos ni pedidos listos. */
export type IlustracionVacia = 'plato' | 'campana';

/**
 * Pantalla vacia sobria: icono discreto, que paso y que hacer.
 * La accion (un boton) va como contenido.
 */
@Component({
  selector: 'app-estado-vacio',
  imports: [LucideBell, LucideInbox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'flex flex-col items-center justify-center gap-2.5 rounded-xl bg-superficie px-6 py-8 text-center ring-1 ring-borde',
  },
  template: `
    <span
      class="grid size-12 place-items-center rounded-xl bg-superficie-alta text-texto-suave ring-1 ring-borde"
      aria-hidden="true"
    >
      @if (ilustracion() === 'campana') {
        <svg lucideBell class="size-6" aria-hidden="true"></svg>
      } @else {
        <svg lucideInbox class="size-6" aria-hidden="true"></svg>
      }
    </span>
    <h3 class="font-display text-lg font-semibold tracking-tight text-texto">{{ titulo() }}</h3>
    @if (descripcion(); as texto) {
      <p class="max-w-sm text-sm text-texto-suave">{{ texto }}</p>
    }
    <div class="mt-1 empty:hidden"><ng-content /></div>
  `,
})
export class EstadoVacio {
  readonly titulo = input.required<string>();
  readonly descripcion = input<string>();
  readonly ilustracion = input<IlustracionVacia>('plato');
}
