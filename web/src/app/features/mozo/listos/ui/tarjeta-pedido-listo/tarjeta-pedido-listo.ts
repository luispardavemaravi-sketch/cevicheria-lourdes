import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideCheck, LucideShoppingBag, LucideUtensils } from '@lucide/angular';
import { BadgeEstado } from '../../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../../shared/ui/boton/boton';
import { destinoDe, type PedidoListo } from '../../data-access/pedidos-listos';

/**
 * Tarjeta presentacional de un pedido LISTO esperando entrega (HU-16).
 * El color indigo nunca va solo: lleva icono (mesa o para llevar), badge "Listo" y minutos con hora del servidor.
 */
@Component({
  selector: 'app-tarjeta-pedido-listo',
  imports: [RouterLink, BadgeEstado, Boton, LucideCheck, LucideShoppingBag, LucideUtensils],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <article
      class="brillo-info flex flex-col gap-3 rounded-2xl bg-tinte-info p-4 ring-1 ring-trazo-info sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="flex min-w-0 items-start gap-3">
        <span
          class="grid size-11 shrink-0 place-items-center rounded-xl bg-mesa-listo text-sobre-mesa-listo"
          aria-hidden="true"
        >
          @if (pedido().tipo === 'PARA_LLEVAR') {
            <svg lucideShoppingBag class="size-5"></svg>
          } @else {
            <svg lucideUtensils class="size-5"></svg>
          }
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="font-display text-xl font-bold tracking-tight text-texto">
              {{ destino() }}
            </h2>
            <app-badge-estado tono="listo" [pulso]="true">Listo</app-badge-estado>
          </div>
          <p class="mt-0.5 text-sm font-semibold text-tinta-info cifras">
            Listo hace {{ minutos() }} min
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 sm:shrink-0">
        <a
          [routerLink]="['/mozo/cuenta', pedido().cuentaId]"
          class="press inline-flex min-h-toque items-center justify-center rounded-xl bg-superficie px-4 font-semibold text-enlace ring-1 ring-borde-fuerte hover:bg-superficie-alta"
        >
          Ver cuenta<span class="sr-only"> de {{ destino() }}</span>
        </a>
        <button
          appBoton
          type="button"
          variante="exito"
          [cargando]="entregando()"
          [deshabilitado]="deshabilitado()"
          (click)="entregar.emit()"
        >
          <svg lucideCheck class="size-5 shrink-0" aria-hidden="true"></svg>
          Entregado<span class="sr-only"> · {{ destino() }}</span>
        </button>
      </div>
    </article>
  `,
})
export class TarjetaPedidoListo {
  readonly pedido = input.required<PedidoListo>();
  readonly minutos = input.required<number>();
  readonly entregando = input(false);
  readonly deshabilitado = input(false);

  readonly entregar = output<void>();

  protected readonly destino = computed(() => destinoDe(this.pedido()));
}
