import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { LucidePrinter } from '@lucide/angular';
import { ConfigService } from '../../../../../core/config/config.service';
import { HoraServidor } from '../../../../../core/tiempo/hora-servidor';
import { Boton } from '../../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../../shared/ui/dialogo/dialogo';
import { formatearSoles } from '../../../../../shared/util/formato-dinero';
import type { CobroRealizado } from '../../../../caja/data-access/caja';
import type { Cuenta, ItemCuenta } from '../../data-access/cuenta';

const FORMATO_LIMA = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * F-25: vista de Precuenta / Constancia interna con QR de Yape, utilizable en pantalla desde el celular o tablet
 * y lista para ticketera termica de 80 mm via `@media print`. Reutiliza los totales exactos del backend sin
 * ningun calculo de dinero en el frontend (CLAUDE.md, regla 3).
 */
@Component({
  selector: 'app-dialogo-precuenta',
  imports: [Dialogo, Boton, LucidePrinter],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      [titulo]="tituloDialogo()"
      [descripcion]="descripcionDialogo()"
      modo="hoja"
      [(abierto)]="abierto"
    >
      @if (cuenta(); as c) {
        <article
          class="ticket-imprimible flex flex-col gap-4 rounded-2xl bg-white p-5 text-black ring-1 ring-neutral-300"
          data-testid="ticket-precuenta"
        >
          <header class="flex flex-col items-center gap-1 border-b border-dashed border-neutral-400 pb-3 text-center">
            <p class="font-display text-lg font-extrabold tracking-wide uppercase text-black">
              CEVICHERÍA LOURDES
            </p>
            <p class="text-xs text-neutral-700 cifras" data-testid="precuenta-fecha">
              {{ fechaHoraLima() }} · Cuenta #{{ c.id }}
            </p>
            <p
              class="mt-1 font-display text-2xl font-extrabold tracking-tight uppercase text-black"
              data-testid="precuenta-destino"
            >
              {{ destino(c) }}
            </p>
          </header>

          @if (itemsVigentes().length === 0) {
            <p class="py-2 text-center text-sm text-neutral-700">Sin ítems vigentes.</p>
          } @else {
            <table class="w-full border-collapse text-sm text-black">
              <thead>
                <tr class="border-b border-neutral-300 text-left text-xs font-bold uppercase text-neutral-700">
                  <th scope="col" class="w-12 py-1.5 pr-2">Cant.</th>
                  <th scope="col" class="py-1.5 pr-2">Descripción</th>
                  <th scope="col" class="py-1.5 text-right">Importe</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-neutral-200">
                @for (item of itemsVigentes(); track item.id) {
                  <tr>
                    <td class="py-2 pr-2 align-top font-bold cifras">{{ item.cantidad }}</td>
                    <td class="py-2 pr-2 align-top">
                      <p class="font-medium text-black">{{ item.descripcion }}</p>
                      @if (detalle(item); as det) {
                        <p class="text-xs text-neutral-700">{{ det }}</p>
                      }
                    </td>
                    <td class="py-2 text-right align-top font-semibold whitespace-nowrap cifras">
                      {{ soles(item.importe) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }

          <section
            aria-label="Resumen de monto"
            class="flex flex-col gap-1.5 border-y border-dashed border-neutral-400 py-3"
            data-testid="precuenta-total"
          >
            <div class="flex items-baseline justify-between gap-2">
              <span class="text-sm font-extrabold tracking-wide uppercase text-black">
                {{ esPagada() ? 'TOTAL PAGADO' : 'TOTAL A PAGAR' }}
              </span>
              <span class="font-display text-3xl font-extrabold text-black cifras">
                {{ soles(totalMostrado()) }}
              </span>
            </div>

            @if (pago(); as p) {
              <dl class="mt-1 flex flex-col gap-1 text-xs text-neutral-800" data-testid="precuenta-pagos">
                <div class="flex justify-between gap-2">
                  <dt>Método de pago</dt>
                  <dd class="font-semibold">
                    {{ p.metodo === 'EFECTIVO' ? 'Efectivo' : p.metodo === 'YAPE' ? 'Yape' : 'Mixto (Efectivo + Yape)' }}
                  </dd>
                </div>
                @if (p.pagos && p.pagos.length > 1) {
                  @for (sub of p.pagos; track sub.id) {
                    <div class="flex justify-between gap-2">
                      <dt>{{ sub.metodo === 'EFECTIVO' ? 'Efectivo' : 'Yape' }}</dt>
                      <dd class="font-semibold cifras">{{ soles(sub.monto) }}</dd>
                    </div>
                  }
                }
                @if ((p.metodo === 'EFECTIVO' || p.metodo === 'MIXTO') && p.recibido !== null) {
                  <div class="flex justify-between gap-2">
                    <dt>Recibido (efectivo)</dt>
                    <dd class="font-semibold cifras">{{ soles(p.recibido) }}</dd>
                  </div>
                  <div class="flex justify-between gap-2">
                    <dt>Vuelto</dt>
                    <dd class="font-bold cifras">{{ soles(p.vuelto ?? 0) }}</dd>
                  </div>
                }
                @if (p.nroOperacion) {
                  <div class="flex justify-between gap-2">
                    <dt>Nro. de operación</dt>
                    <dd class="font-semibold cifras">{{ p.nroOperacion }}</dd>
                  </div>
                }
              </dl>
            }
          </section>

          @if (!esPagada()) {
            <section
              aria-label="Pago con Yape"
              class="flex flex-col items-center gap-2 pt-1 text-center"
              data-testid="precuenta-yape"
            >
              <p class="text-sm font-bold text-black">¿Pagas con Yape? Escanea aquí</p>
              @if (!qrConError() && yapeQrRuta()) {
                <img
                  [src]="yapeQrRuta()"
                  alt="Código QR de Yape"
                  width="192"
                  height="192"
                  class="ticket-qr size-48 rounded-xl bg-white p-2 ring-1 ring-neutral-300"
                  data-testid="precuenta-qr"
                  (error)="qrConError.set(true)"
                />
              }
              @if (yapeTitular()) {
                <p class="text-sm font-bold text-black" data-testid="precuenta-yape-titular">
                  {{ yapeTitular() }}
                </p>
              }
              @if (yapeNumero()) {
                <p class="text-sm font-semibold text-neutral-800 cifras" data-testid="precuenta-yape-numero">
                  Yape: {{ yapeNumero() }}
                </p>
              }
            </section>
          }

          <footer class="border-t border-neutral-200 pt-2 text-center">
            <p class="text-xs text-neutral-700" data-testid="precuenta-pie-legal">
              Ticket de control interno — No válido como comprobante de pago
            </p>
          </footer>
        </article>
      }

      <ng-container acciones>
        <button appBoton type="button" variante="secundario" (click)="abierto.set(false)">
          Cerrar
        </button>
        <button
          appBoton
          type="button"
          variante="primario"
          [deshabilitado]="!cuenta()"
          (click)="imprimir()"
        >
          <svg lucidePrinter class="size-5 shrink-0" aria-hidden="true"></svg>
          Imprimir ticket
        </button>
      </ng-container>
    </app-dialogo>
  `,
})
export class DialogoPrecuenta {
  readonly abierto = model(false);
  readonly cuenta = input<Cuenta | null>(null);
  /** Resultado del pago (POST /cuentas/{id}/pagos) si se abre como constancia tras cobrar. */
  readonly pago = input<CobroRealizado | null>(null);

  private readonly config = inject(ConfigService);
  private readonly hora = inject(HoraServidor);
  private readonly ventana = inject(DOCUMENT).defaultView;

  protected readonly qrConError = signal(false);

  protected readonly yapeTitular = computed(() => this.config.config().yapeTitular);
  protected readonly yapeNumero = computed(() => this.config.config().yapeNumero);
  protected readonly yapeQrRuta = computed(() => this.config.config().yapeQrRuta);

  protected readonly esPagada = computed(
    () => this.pago() !== null || this.cuenta()?.estado === 'PAGADA',
  );
  protected readonly tituloDialogo = computed(() =>
    this.esPagada() ? 'Constancia de pago' : 'Precuenta / QR Yape',
  );
  protected readonly descripcionDialogo = computed(() =>
    this.esPagada()
      ? 'Resumen interno del cobro realizado.'
      : 'Muéstralo al cliente o imprímelo en ticketera de 80 mm.',
  );
  protected readonly totalMostrado = computed(
    () => this.pago()?.total ?? this.cuenta()?.total ?? 0,
  );
  protected readonly itemsVigentes = computed<ItemCuenta[]>(() => {
    const c = this.cuenta();
    if (!c) {
      return [];
    }
    return c.pedidos.filter((p) => p.estado !== 'ANULADO').flatMap((p) => p.items);
  });
  protected readonly fechaHoraLima = computed(() => {
    // Re-evalua al abrir el dialogo con la hora del servidor en America/Lima.
    const instante = this.abierto() ? this.hora.ahora() : this.hora.ahora();
    return FORMATO_LIMA.format(new Date(instante));
  });

  constructor() {
    effect(() => {
      // Si se vuelve a abrir o cambia la ruta del QR, reintenta mostrar la imagen.
      this.abierto();
      this.yapeQrRuta();
      this.qrConError.set(false);
    });
  }

  protected destino(c: Cuenta): string {
    if (c.mesa !== null) {
      return `MESA ${c.mesa}`;
    }
    return c.cliente ? `PARA LLEVAR: ${c.cliente}` : 'PARA LLEVAR';
  }

  protected detalle(item: ItemCuenta): string {
    const partes: string[] = [];
    if (item.sin.length > 0) {
      partes.push(`sin ${item.sin.join(', ')}`);
    }
    if (item.nota) {
      partes.push(item.nota);
    }
    return partes.join(' · ');
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected imprimir(): void {
    this.ventana?.print?.();
  }
}
