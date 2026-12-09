import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { LucideChefHat, LucideSend, LucideWallet, LucideWifiOff } from '@lucide/angular';
import { Marca } from '../../../../shared/ui/marca/marca';

/**
 * Lado de marca del login: degradado oceano, olas que derivan despacio, un plato de ceviche dibujado en linea
 * (ilustracion propia) con un halo detras en el tema cocina, y cuatro tarjetas de vidrio con lo que hace el sistema. Todo decorativo salvo el texto.
 * `compacto`: franja superior del celular, solo con el logo y las olas. Quien lo usa decide el display.
 * Lo proyectado (el boton de tema) va arriba a la derecha: junto al logo en la franja, en la esquina en el panel grande.
 */
@Component({
  selector: 'app-panel-oceano',
  imports: [Marca, LucideSend, LucideChefHat, LucideWallet, LucideWifiOff],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'relative isolate overflow-hidden bg-linear-to-br from-cabecera-desde via-cabecera-medio to-cabecera-hasta text-white',
  },
  template: `
    <!-- Olas: dos bandas del doble de ancho que derivan a distinta velocidad. -->
    <div class="pointer-events-none absolute inset-x-0 bottom-0 -z-10" aria-hidden="true">
      <svg
        class="block ancho-doble animate-deriva-lenta"
        [class]="compacto() ? 'h-14' : 'h-24 lg:h-40'"
        viewBox="0 0 1600 160"
        preserveAspectRatio="none"
      >
        <path
          d="M0 70c100 0 100-40 200-40s100 40 200 40 100-40 200-40 100 40 200 40 100-40 200-40 100 40 200 40 100-40 200-40 100 40 200 40v90H0Z"
          class="fill-ola-fondo"
        />
      </svg>
      <svg
        class="absolute bottom-0 block ancho-doble animate-deriva-media"
        [class]="compacto() ? 'h-10' : 'h-16 lg:h-28'"
        viewBox="0 0 1600 120"
        preserveAspectRatio="none"
      >
        <path
          d="M0 50c80 0 120-30 200-30s120 30 200 30 120-30 200-30 120 30 200 30 120-30 200-30 120 30 200 30 120-30 200-30 120 30 200 30v70H0Z"
          class="fill-ola-frente"
        />
        <!-- Cresta: solo se ve en el tema cocina (token transparente en claro). -->
        <path
          d="M0 50c80 0 120-30 200-30s120 30 200 30 120-30 200-30 120 30 200 30 120-30 200-30 120 30 200 30 120-30 200-30 120 30 200 30"
          class="fill-none stroke-ola-cresta"
          stroke-width="2"
          vector-effect="non-scaling-stroke"
        />
      </svg>
    </div>

    @if (compacto()) {
      <div class="flex items-center px-seguro pt-seguro pb-9">
        <app-marca [compacta]="true" />
      </div>
    } @else {
      <div class="flex h-full flex-col justify-center gap-8 px-10 py-12 xl:px-16">
        <div class="relative mx-auto">
          <!-- Halo turquesa tras el plato (solo en cocina). -->
          <div
            class="pointer-events-none absolute -inset-x-16 -inset-y-12 -z-10 halo"
            aria-hidden="true"
          ></div>
          <svg
            class="h-44 w-64 xl:h-52 xl:w-80"
            viewBox="0 0 320 210"
            fill="none"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <!-- Vapor del limon -->
            <path
              d="M120 40c-6-8 6-14 0-22M160 34c-6-8 6-14 0-22M200 40c-6-8 6-14 0-22"
              class="stroke-primary-200"
              stroke-width="3"
              opacity="0.6"
            />
            <!-- Plato hondo -->
            <ellipse cx="160" cy="96" rx="128" ry="26" class="stroke-white" stroke-width="3.5" />
            <path
              d="M32 96c4 52 58 84 128 84s124-32 128-84"
              class="stroke-white"
              stroke-width="3.5"
            />
            <path d="M120 186h80" class="stroke-white" stroke-width="3.5" />
            <!-- Pescado en trozos -->
            <rect
              x="104"
              y="74"
              width="22"
              height="18"
              rx="5"
              class="stroke-white"
              stroke-width="3"
            />
            <rect
              x="138"
              y="66"
              width="22"
              height="18"
              rx="5"
              class="stroke-white"
              stroke-width="3"
            />
            <rect
              x="176"
              y="72"
              width="22"
              height="18"
              rx="5"
              class="stroke-white"
              stroke-width="3"
            />
            <!-- Cebolla en pluma -->
            <path
              d="M84 84c10-14 30-16 42-8M196 70c14-8 32-4 40 8M150 92c10-6 24-6 32 0"
              class="stroke-coral-300"
              stroke-width="3"
            />
            <!-- Limon -->
            <path d="M224 66a18 18 0 0 1 34 10Z" class="stroke-accent-300" stroke-width="3" />
            <path d="M241 66v8M232 70l6 5M250 70l-6 5" class="stroke-accent-300" stroke-width="2" />
            <!-- Camote y cancha -->
            <ellipse cx="70" cy="100" rx="14" ry="7" class="stroke-coral-300" stroke-width="3" />
            <circle cx="248" cy="98" r="4" class="stroke-atencion-300" stroke-width="2.5" />
            <circle cx="260" cy="92" r="4" class="stroke-atencion-300" stroke-width="2.5" />
            <circle cx="236" cy="94" r="4" class="stroke-atencion-300" stroke-width="2.5" />
            <!-- Hojas de culantro -->
            <path
              d="M132 64c-4-8 2-14 8-12-2 6-4 10-8 12ZM186 62c2-8 10-10 14-6-4 4-8 6-14 6Z"
              class="stroke-esmeralda-300"
              stroke-width="2.5"
            />
          </svg>
        </div>

        <div class="mx-auto flex max-w-xl flex-col gap-6">
          <p class="text-center font-display text-3xl font-bold tracking-tight xl:text-4xl">
            Del salón a la cocina, sin papelitos.
          </p>
          <ul class="grid grid-cols-2 gap-3">
            <li class="vidrio">
              <svg lucideSend class="size-6 text-primary-200"></svg>
              <span class="font-semibold">Pedidos al instante</span>
              <span class="text-sm text-primary-100"
                >La comanda llega a cocina apenas el mozo la envía.</span
              >
            </li>
            <li class="vidrio">
              <svg lucideChefHat class="size-6 text-primary-200"></svg>
              <span class="font-semibold">Cocina conectada</span>
              <span class="text-sm text-primary-100"
                >Pedidos en orden de llegada y avisos de insumos.</span
              >
            </li>
            <li class="vidrio">
              <svg lucideWallet class="size-6 text-primary-200"></svg>
              <span class="font-semibold">Caja cuadrada</span>
              <span class="text-sm text-primary-100"
                >Efectivo y Yape, con el vuelto ya calculado.</span
              >
            </li>
            <li class="vidrio">
              <svg lucideWifiOff class="size-6 text-primary-200"></svg>
              <span class="font-semibold">Funciona sin internet</span>
              <span class="text-sm text-primary-100">Todo corre en la red del local.</span>
            </li>
          </ul>
        </div>
      </div>
    }

    <!-- Lo proyectado (boton de tema), arriba a la derecha. En la franja queda centrado con el sello de 36 px
         (48 px de alto, 6 px hacia arriba) sin agrandarla. Un solo ng-content: Angular proyecta en uno. -->
    <div class="absolute top-0 right-0 flex px-seguro pt-seguro lg:px-6 lg:pt-6">
      <div class="-mt-1.5 flex lg:mt-0"><ng-content /></div>
    </div>
  `,
})
export class PanelOceano {
  readonly compacto = input(false);
}
