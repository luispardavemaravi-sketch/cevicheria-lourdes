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
    borde: 'ring-trazo-exito',
    insignia: 'bg-tinte-exito text-tinta-exito ring-trazo-exito',
    etiqueta: 'A tiempo',
  },
  media: {
    borde: 'ring-trazo-atencion',
    insignia: 'bg-tinte-atencion text-tinta-atencion ring-trazo-atencion',
    etiqueta: 'Demorando',
  },
  alta: {
    borde: 'ring-trazo-peligro',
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
      class="flex h-full flex-col justify-between gap-4 rounded-2xl bg-superficie p-5 shadow-tarjeta ring-2"
      [class]="estilo().borde"
      [attr.data-nivel]="nivel()"
    >
      <div class="flex flex-col gap-4">
        <header class="flex items-start justify-between gap-3 border-b border-borde pb-3">
          <div class="min-w-0">
            @if (comanda().mesa !== null) {
              <span class="block text-sm font-semibold uppercase tracking-wider text-texto-suave">
                Mesa
              </span>
              <h2 class="font-display text-mesa font-extrabold text-texto cifras">
                {{ comanda().mesa }}
              </h2>
            } @else {
              <span
                class="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-tinta-info"
              >
                <svg lucideShoppingBag class="size-4 shrink-0" aria-hidden="true"></svg>
                Para llevar
              </span>
              <h2 class="mt-1 font-display text-3xl font-extrabold leading-tight text-texto">
                {{ comanda().cliente ?? 'Cliente' }}
              </h2>
            }
          </div>

          <span
            class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-base font-bold ring-1 cifras"
            [class]="estilo().insignia"
            data-testid="espera-comanda"
          >
            @if (nivel() === 'alta') {
              <svg lucideTriangleAlert class="size-5 shrink-0" aria-hidden="true"></svg>
            } @else {
              <svg lucideClock class="size-5 shrink-0" aria-hidden="true"></svg>
            }
            <span>{{ estilo().etiqueta }} · {{ minutos() }} min</span>
          </span>
        </header>

        <ul class="flex flex-col gap-3" data-testid="items-comanda">
          @for (item of comanda().items; track item.detalleId) {
            <li class="flex flex-col gap-1.5">
              <div class="flex items-baseline gap-2.5">
                <span class="shrink-0 font-display text-cocina font-extrabold text-enlace cifras">
                  {{ item.cantidad }}×
                </span>
                <span class="text-cocina font-semibold text-texto">{{ item.descripcion }}</span>
              </div>
              @if (item.sin.length > 0) {
                <p
                  class="self-start rounded-lg bg-tinte-atencion px-2.5 py-1 text-lg font-semibold text-tinta-atencion ring-1 ring-trazo-atencion"
                >
                  Sin {{ item.sin.join(', ') }}
                </p>
              }
              @if (item.nota) {
                <p
                  class="self-start rounded-lg bg-tinte-info px-2.5 py-1 text-lg font-semibold text-tinta-info ring-1 ring-trazo-info"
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
