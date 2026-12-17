import { httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideExternalLink,
  LucideReceipt,
  LucideRefreshCw,
  LucideWallet,
} from '@lucide/angular';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { BadgeEstado, type TonoEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../shared/ui/dialogo/dialogo';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import {
  leerCuenta,
  rutaCuenta,
  type Cuenta,
  type EstadoPedido,
  type ItemCuenta,
  type PedidoCuenta,
} from '../../../mozo/cuenta/data-access/cuenta';
import { DialogoPrecuenta } from '../../../mozo/cuenta/ui/dialogo-precuenta/dialogo-precuenta';
import {
  etiquetaCuenta,
  formatearHoraApertura,
  type CuentaPorCobrar,
} from '../../data-access/caja';

const ESTADO_PEDIDO_UI: Record<EstadoPedido, { texto: string; tono: TonoEstado }> = {
  PENDIENTE: { texto: 'En cocina', tono: 'ocupada' },
  LISTO: { texto: 'Listo', tono: 'listo' },
  ENTREGADO: { texto: 'Entregado', tono: 'libre' },
  ANULADO: { texto: 'Anulado', tono: 'neutro' },
};

/**
 * Modal de detalle rapido de una cuenta desde /caja: evita sacar al cajero hacia /mozo/cuenta/:id.
 * Muestra pedidos vigentes, anulados colapsados, total del backend y acciones rapidas (Precuenta / QR,
 * Cobrar y enlace secundario "Ver en mozo").
 */
@Component({
  selector: 'app-dialogo-detalle-cuenta',
  imports: [
    RouterLink,
    BadgeEstado,
    Boton,
    Dialogo,
    DialogoPrecuenta,
    LucideExternalLink,
    LucideReceipt,
    LucideRefreshCw,
    LucideWallet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      [titulo]="titulo()"
      [descripcion]="subtitulo()"
      modo="hoja"
      [(abierto)]="abierto"
    >
      @if (detalle.error(); as err) {
        <div
          role="alert"
          class="flex flex-col items-start gap-3 rounded-xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
        >
          <p class="font-semibold text-tinta-peligro">{{ mensaje(err) }}</p>
          <button appBoton type="button" variante="secundario" (click)="detalle.reload()">
            <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
            Reintentar
          </button>
        </div>
      } @else if (detalleCuenta(); as c) {
        <div class="flex flex-col gap-4" data-testid="detalle-rapido-cuenta">
          @if (pedidosVigentes().length === 0) {
            <p class="rounded-xl bg-superficie-alta p-4 text-center text-sm text-texto-suave">
              Esta cuenta no tiene pedidos vigentes.
            </p>
          } @else {
            <div class="flex flex-col gap-3">
              @for (pedido of pedidosVigentes(); track pedido.id; let idx = $index) {
                <section
                  class="overflow-hidden rounded-xl bg-superficie-alta ring-1 ring-borde"
                  [attr.aria-label]="'Pedido ' + (idx + 1)"
                >
                  <header
                    class="flex flex-wrap items-center justify-between gap-2 border-b border-borde px-3.5 py-2"
                  >
                    <span class="text-xs font-semibold tracking-wide text-texto-suave uppercase cifras">
                      Pedido #{{ idx + 1 }} · {{ hora(pedido.creadoEn) }}
                    </span>
                    <app-badge-estado [tono]="estadoUi(pedido.estado).tono">
                      {{ estadoUi(pedido.estado).texto }}
                    </app-badge-estado>
                  </header>
                  <ul class="divide-y divide-borde bg-superficie">
                    @for (item of pedido.items; track item.id) {
                      <li class="flex items-start justify-between gap-3 px-3.5 py-2.5">
                        <div class="flex min-w-0 flex-1 items-baseline gap-2">
                          <span class="shrink-0 font-display text-base font-bold text-enlace cifras">
                            {{ item.cantidad }}×
                          </span>
                          <div class="min-w-0 flex-1">
                            <p class="font-medium break-words text-texto">{{ item.descripcion }}</p>
                            @if (notaItem(item); as nota) {
                              <p class="text-xs break-words text-texto-suave">{{ nota }}</p>
                            }
                          </div>
                        </div>
                        <span class="shrink-0 font-semibold whitespace-nowrap text-texto cifras">
                          {{ soles(item.importe) }}
                        </span>
                      </li>
                    }
                  </ul>
                </section>
              }
            </div>
          }

          @if (pedidosAnulados().length > 0) {
            <details class="rounded-xl bg-superficie-alta px-3.5 py-2.5 ring-1 ring-borde">
              <summary class="cursor-pointer text-xs font-semibold text-texto-suave select-none">
                Ver {{ pedidosAnulados().length }}
                {{ pedidosAnulados().length === 1 ? 'pedido anulado' : 'pedidos anulados' }}
              </summary>
              <ul class="mt-2 flex flex-col gap-1.5 border-t border-borde pt-2 text-xs text-texto-suave">
                @for (p of pedidosAnulados(); track p.id) {
                  @for (item of p.items; track item.id) {
                    <li class="flex items-baseline justify-between gap-2 line-through">
                      <span class="min-w-0 break-words">{{ item.cantidad }}× {{ item.descripcion }}</span>
                      <span class="shrink-0 whitespace-nowrap cifras">{{ soles(item.importe) }}</span>
                    </li>
                  }
                }
              </ul>
            </details>
          }

          <div
            class="flex items-baseline justify-between gap-3 rounded-xl bg-superficie-alta px-4 py-3 ring-1 ring-borde-fuerte"
          >
            <span class="text-sm font-semibold tracking-wide text-texto-suave uppercase">Total</span>
            <span class="font-display text-2xl font-extrabold text-texto cifras">
              {{ soles(c.total) }}
            </span>
          </div>
        </div>
      } @else {
        <div aria-busy="true" class="flex flex-col gap-3">
          <p class="sr-only">Cargando detalle de la cuenta</p>
          <div class="shimmer h-28 rounded-xl bg-esqueleto" aria-hidden="true"></div>
          <div class="shimmer h-14 rounded-xl bg-esqueleto" aria-hidden="true"></div>
        </div>
      }

      <ng-container acciones>
        @if (cuenta(); as c) {
          <a
            appBoton
            variante="fantasma"
            [routerLink]="['/mozo/cuenta', c.id]"
            (click)="abierto.set(false)"
          >
            <svg lucideExternalLink class="size-4 shrink-0" aria-hidden="true"></svg>
            Ver en mozo
          </a>
          <button
            appBoton
            type="button"
            variante="secundario"
            [deshabilitado]="!detalleCuenta()"
            (click)="precuentaAbierta.set(true)"
          >
            <svg lucideReceipt class="size-4 shrink-0" aria-hidden="true"></svg>
            Precuenta / QR
          </button>
          <button appBoton type="button" variante="primario" (click)="irACobrar(c)">
            <svg lucideWallet class="size-4 shrink-0" aria-hidden="true"></svg>
            Cobrar
          </button>
        }
      </ng-container>
    </app-dialogo>

    <app-dialogo-precuenta [cuenta]="detalleCuenta() ?? null" [(abierto)]="precuentaAbierta" />
  `,
})
export class DialogoDetalleCuenta {
  readonly cuenta = input<CuentaPorCobrar | null>(null);
  readonly abierto = model(false);
  readonly cobrar = output<CuentaPorCobrar>();

  protected readonly precuentaAbierta = signal(false);

  protected readonly detalle = httpResource(
    () => {
      const c = this.cuenta();
      return this.abierto() && c ? rutaCuenta(c.id) : undefined;
    },
    { parse: leerCuenta },
  );

  protected readonly detalleCuenta = computed<Cuenta | undefined>(() =>
    this.detalle.hasValue() ? this.detalle.value() : undefined,
  );
  protected readonly pedidosVigentes = computed<PedidoCuenta[]>(() =>
    (this.detalleCuenta()?.pedidos ?? []).filter((p) => p.estado !== 'ANULADO'),
  );
  protected readonly pedidosAnulados = computed<PedidoCuenta[]>(() =>
    (this.detalleCuenta()?.pedidos ?? []).filter((p) => p.estado === 'ANULADO'),
  );
  protected readonly titulo = computed(() => {
    const c = this.cuenta();
    return c ? etiquetaCuenta(c) : 'Detalle de cuenta';
  });
  protected readonly subtitulo = computed(() => {
    const c = this.cuenta();
    return c ? `Cuenta #${c.id} · Abierta a las ${formatearHoraApertura(c.abiertaEn)}` : '';
  });

  protected irACobrar(c: CuentaPorCobrar): void {
    this.abierto.set(false);
    this.cobrar.emit(c);
  }

  protected estadoUi(estado: EstadoPedido): { texto: string; tono: TonoEstado } {
    return ESTADO_PEDIDO_UI[estado];
  }

  protected notaItem(item: ItemCuenta): string {
    const partes: string[] = [];
    if (item.sin.length > 0) {
      partes.push(`Sin ${item.sin.join(', ')}`);
    }
    if (item.nota) {
      partes.push(item.nota);
    }
    return partes.join(' · ');
  }

  protected hora(iso: string): string {
    return formatearHoraApertura(iso);
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }
}
