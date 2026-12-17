import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import {
  LucideBan,
  LucideCheck,
  LucideClock,
  LucideShoppingBag,
  LucideTriangleAlert,
} from '@lucide/angular';
import { Boton } from '../../../../../shared/ui/boton/boton';
import {
  destinoComanda,
  type ComandaCola,
  type NivelEspera,
} from '../../data-access/cola-cocina';

export interface ItemAnuladoEnComanda {
  readonly detalleId: number;
  readonly descripcion: string;
  readonly cantidad: number;
}

const ESTILO_ESPERA: Record<
  NivelEspera,
  { borde: string; insignia: string; etiqueta: string }
> = {
  ok: {
    borde: 'border-t-4 border-trazo-exito ring-1 ring-borde',
    insignia: 'bg-tinte-exito text-tinta-exito ring-trazo-exito',
    etiqueta: 'A tiempo',
  },
  media: {
    borde: 'border-t-4 border-trazo-atencion ring-1 ring-trazo-atencion',
    insignia: 'bg-tinte-atencion text-tinta-atencion ring-trazo-atencion',
    etiqueta: 'Demorando',
  },
  alta: {
    borde: 'border-t-4 border-trazo-peligro ring-2 ring-trazo-peligro',
    insignia: 'bg-tinte-peligro text-tinta-peligro ring-trazo-peligro',
    etiqueta: 'Urgente',
  },
};

/**
 * Comanda individual en la pantalla fija de cocina (HU-14, HU-15).
 * Tipografia de kiosko: n.o de mesa >= 56 px (`text-mesa`) y platos en 24 px (`text-cocina`).
 * La espera nunca depende solo del color: combina borde, icono, etiqueta y minutos en `tabular-nums`.
 */
@Component({
  selector: 'app-tarjeta-comanda',
  imports: [
    Boton,
    LucideBan,
    LucideCheck,
    LucideClock,
    LucideShoppingBag,
    LucideTriangleAlert,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <article
      class="flex h-full flex-col justify-between gap-4 overflow-hidden rounded-xl bg-superficie p-4"
      [class]="estilo().borde"
      [attr.data-nivel]="nivel()"
    >
      <div class="flex flex-col gap-3">
        <header class="flex items-start justify-between gap-3 border-b border-borde pb-3">
          <div class="min-w-0 flex-1">
            @if (comanda().mesa !== null) {
              <span class="block text-xs font-bold uppercase tracking-wider text-texto-suave">
                Mesa
              </span>
              <h2 class="font-display text-mesa leading-none font-extrabold text-texto cifras">
                {{ comanda().mesa }}
              </h2>
            } @else {
              <span
                class="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-tinta-info"
              >
                <svg lucideShoppingBag class="size-4 shrink-0" aria-hidden="true"></svg>
                Para llevar
              </span>
              <h2 class="mt-1 font-display text-2xl font-extrabold leading-tight break-words text-texto sm:text-3xl">
                {{ comanda().cliente ?? 'Cliente' }}
              </h2>
            }
          </div>

          <span
            class="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-bold whitespace-nowrap ring-1 cifras sm:text-base"
            [class]="estilo().insignia"
            data-testid="espera-comanda"
          >
            @if (nivel() === 'alta') {
              <svg lucideTriangleAlert class="size-4 shrink-0 sm:size-5" aria-hidden="true"></svg>
            } @else {
              <svg lucideClock class="size-4 shrink-0 sm:size-5" aria-hidden="true"></svg>
            }
            <span>{{ estilo().etiqueta }} · {{ minutos() }} min</span>
          </span>
        </header>

        <ul class="divide-y divide-borde" data-testid="items-comanda">
          @for (item of comanda().items; track item.detalleId) {
            <li class="flex flex-col gap-1.5 py-2.5 first:pt-0 last:pb-0">
              <div class="flex items-start gap-2.5">
                <span
                  class="min-w-12 shrink-0 rounded-lg bg-superficie-alta px-2 py-0.5 text-center font-display text-cocina leading-tight font-extrabold text-enlace ring-1 ring-borde cifras"
                >
                  {{ item.cantidad }}×
                </span>
                <span class="min-w-0 flex-1 text-cocina leading-snug font-semibold break-words text-texto">
                  {{ item.descripcion }}
                </span>
              </div>
              @if (item.sin.length > 0) {
                <p
                  class="self-start rounded-lg bg-tinte-atencion px-2.5 py-1 text-base font-semibold break-words text-tinta-atencion ring-1 ring-trazo-atencion sm:text-lg"
                >
                  Sin {{ item.sin.join(', ') }}
                </p>
              }
              @if (item.nota) {
                <p
                  class="self-start rounded-lg bg-tinte-info px-2.5 py-1 text-base font-semibold break-words text-tinta-info ring-1 ring-trazo-info sm:text-lg"
                >
                  Nota: {{ item.nota }}
                </p>
              }
            </li>
          }
        </ul>

        @if (anulados().length > 0) {
          <div
            role="status"
            class="flex flex-col gap-2 rounded-xl bg-tinte-peligro p-3 ring-1 ring-trazo-peligro"
            data-testid="items-anulados"
          >
            <div class="flex items-center justify-between gap-2">
              <p class="inline-flex items-center gap-1.5 text-base font-bold text-tinta-peligro">
                <svg lucideBan class="size-4 shrink-0" aria-hidden="true"></svg>
                Anulado (no preparar)
              </p>
              <button
                type="button"
                class="press inline-flex min-h-toque items-center rounded-lg px-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro hover:bg-superficie"
                (click)="descartarAnulados.emit()"
              >
                Entendido<span class="sr-only"> sobre anulados de {{ destino() }}</span>
              </button>
            </div>
            <ul class="flex flex-col gap-1">
              @for (it of anulados(); track it.detalleId) {
                <li class="text-lg font-semibold text-tinta-peligro line-through cifras">
                  {{ it.cantidad }}× {{ it.descripcion }}
                </li>
              }
            </ul>
          </div>
        }
      </div>

      <button
        appBoton
        type="button"
        variante="exito"
        tamano="grande"
        [bloque]="true"
        [cargando]="marcando()"
        [deshabilitado]="deshabilitado()"
        (click)="marcarListo.emit()"
      >
        <svg lucideCheck class="size-6 shrink-0" aria-hidden="true"></svg>
        Listo<span class="sr-only"> · {{ destino() }}</span>
      </button>
    </article>
  `,
})
export class TarjetaComanda {
  readonly comanda = input.required<ComandaCola>();
  readonly minutos = input.required<number>();
  readonly nivel = input.required<NivelEspera>();
  readonly marcando = input(false);
  readonly deshabilitado = input(false);
  readonly anulados = input<readonly ItemAnuladoEnComanda[]>([]);

  readonly marcarListo = output<void>();
  readonly descartarAnulados = output<void>();

  protected readonly estilo = computed(() => ESTILO_ESPERA[this.nivel()]);
  protected readonly destino = computed(() => destinoComanda(this.comanda()));
}
