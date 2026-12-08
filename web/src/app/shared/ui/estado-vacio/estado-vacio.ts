import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** 'plato': no hay pedidos ni cuentas. 'campana': no hay avisos ni pedidos listos. */
export type IlustracionVacia = 'plato' | 'campana';

/**
 * Pantalla vacia: ilustracion propia (SVG en linea, sin recursos externos), que paso y que hacer.
 * La accion (un boton) va como contenido.
 *
 *   <app-estado-vacio titulo="Sin pedidos en cola" descripcion="Los pedidos nuevos aparecen aqui.">
 *     <button appBoton type="button">Tomar pedido</button>
 *   </app-estado-vacio>
 */
@Component({
  selector: 'app-estado-vacio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-col items-center gap-3 px-4 py-6 text-center' },
  template: `
    @switch (ilustracion()) {
      @case ('campana') {
        <svg class="h-28 w-36" viewBox="0 0 144 112" fill="none" aria-hidden="true">
          <ellipse cx="72" cy="100" rx="52" ry="7" class="fill-esqueleto" />
          <path
            d="M40 84h64c-6-6-9-14-9-26V48c0-13-10-23-23-23S49 35 49 48v10c0 12-3 20-9 26Z"
            class="fill-tinte-info stroke-trazo-info"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <path
            d="M64 90a8 8 0 0 0 16 0"
            class="stroke-trazo-info"
            stroke-width="3"
            stroke-linecap="round"
          />
          <circle cx="72" cy="21" r="4" class="fill-trazo-info" />
          <path
            d="M112 34c4 4 6 9 6 15M32 34c-4 4-6 9-6 15"
            class="stroke-primary-300"
            stroke-width="3"
            stroke-linecap="round"
          />
          <path
            d="M58 52c3-6 8-9 14-9"
            class="stroke-white"
            stroke-width="3"
            stroke-linecap="round"
            opacity="0.7"
          />
        </svg>
      }
      @default {
        <svg class="h-28 w-36" viewBox="0 0 144 112" fill="none" aria-hidden="true">
          <ellipse cx="72" cy="100" rx="56" ry="7" class="fill-esqueleto" />
          <path
            d="M18 56h108c0 22-20 38-54 38S18 78 18 56Z"
            class="fill-superficie stroke-primary-700"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <path
            d="M30 66c14 6 30 9 42 9s28-3 42-9"
            class="stroke-primary-300"
            stroke-width="3"
            stroke-linecap="round"
          />
          <path
            d="M56 44c6-8 18-10 28-4l8-6v14l-8-4c-10 6-22 4-28-4Z"
            class="fill-tinte-exito stroke-trazo-exito"
            stroke-width="3"
            stroke-linejoin="round"
          />
          <circle cx="64" cy="43" r="2" class="fill-trazo-exito" />
          <path
            d="M40 30c0-6 6-6 6-12M100 30c0-6 6-6 6-12"
            class="stroke-primary-300"
            stroke-width="3"
            stroke-linecap="round"
          />
        </svg>
      }
    }
    <h3 class="text-xl font-semibold text-texto">{{ titulo() }}</h3>
    @if (descripcion(); as texto) {
      <p class="max-w-xs text-texto-suave">{{ texto }}</p>
    }
    <div class="mt-1 empty:hidden"><ng-content /></div>
  `,
})
export class EstadoVacio {
  readonly titulo = input.required<string>();
  readonly descripcion = input<string>();
  readonly ilustracion = input<IlustracionVacia>('plato');
}
