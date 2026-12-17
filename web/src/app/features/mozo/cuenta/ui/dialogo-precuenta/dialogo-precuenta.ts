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
      modo="hoja"
      [(abierto)]="abierto"
    >
      @if (cuenta(); as c) {
        <article
          class="ticket-imprimible mx-auto flex w-full max-w-sm flex-col gap-3 border border-neutral-300 bg-white p-4 font-mono text-xs leading-snug text-black"
          data-testid="ticket-precuenta"
        >
          <header class="flex flex-col items-center gap-1 border-b border-dashed border-neutral-500 pb-3 text-center">
            <p class="text-base font-extrabold tracking-widest uppercase text-black">
              CEVICHERÍA LOURDES
            </p>
            <p class="text-xs tracking-wider uppercase text-neutral-700">
              {{ esPagada() ? 'CONSTANCIA DE PAGO' : 'PRECUENTA' }}
            </p>
            <p
              class="mt-1.5 w-full border-y border-dashed border-neutral-400 py-1.5 text-xl font-extrabold tracking-wide break-words uppercase text-black"
              data-testid="precuenta-destino"
            >
              {{ destino(c) }}
            </p>
            <dl
              class="mt-1 grid w-full grid-cols-2 gap-x-2 gap-y-0.5 text-left text-xs text-neutral-800 cifras"
              data-testid="precuenta-fecha"
            >
              <div>
                <dt class="inline font-semibold">Fecha:</dt>
                <dd class="inline"> {{ fechaHoraLima() }}</dd>
              </div>
              <div class="text-right">
                <dt class="inline font-semibold">Cuenta</dt>
                <dd class="inline"> #{{ c.id }}</dd>
              </div>
            </dl>
          </header>

          @if (itemsVigentes().length === 0) {
            <p class="py-2 text-center text-xs text-neutral-700">Sin ítems vigentes.</p>
          } @else {
            <table class="w-full border-collapse text-xs text-black">
              <thead>
                <tr class="border-b border-dashed border-neutral-500 text-left font-bold uppercase text-neutral-800">
                  <th scope="col" class="w-10 py-1 pr-1.5">CANT</th>
                  <th scope="col" class="py-1 pr-1.5">DESCRIPCIÓN</th>
                  <th scope="col" class="py-1 text-right">IMPORTE</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-dotted divide-neutral-300">
                @for (item of itemsVigentes(); track item.id) {
                  <tr>
                    <td class="py-1.5 pr-1.5 align-top font-bold cifras">{{ item.cantidad }}</td>
                    <td class="py-1.5 pr-1.5 align-top">
                      <p class="font-semibold break-words text-black">{{ item.descripcion }}</p>
                      @if (detalle(item); as det) {
                        <p class="break-words text-neutral-700">{{ det }}</p>
                      }
                    </td>
                    <td class="py-1.5 text-right align-top font-semibold whitespace-nowrap cifras">
                      {{ soles(item.importe) }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }

          <section
            aria-label="Resumen de monto"
            class="flex flex-col gap-1 border-y border-dashed border-neutral-500 py-2.5"
            data-testid="precuenta-total"
          >
            <div class="flex items-baseline justify-between gap-2 text-xs text-neutral-800">
              <span>SubTotal</span>
              <span class="whitespace-nowrap cifras">{{ soles(totalMostrado()) }}</span>
            </div>
            <div class="flex items-baseline justify-between gap-2 pt-0.5">
              <span class="text-sm font-extrabold tracking-wide uppercase text-black">
                {{ esPagada() ? 'TOTAL PAGADO' : 'TOTAL A PAGAR' }}
              </span>
              <span class="text-xl font-extrabold whitespace-nowrap text-black cifras">
                {{ soles(totalMostrado()) }}
              </span>
            </div>

            @if (pago(); as p) {
              <dl
                class="mt-1.5 flex flex-col gap-0.5 border-t border-dotted border-neutral-400 pt-1.5 text-xs text-neutral-800"
                data-testid="precuenta-pagos"
              >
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
                      <dd class="font-semibold whitespace-nowrap cifras">{{ soles(sub.monto) }}</dd>
                    </div>
                  }
                }
                @if ((p.metodo === 'EFECTIVO' || p.metodo === 'MIXTO') && p.recibido !== null) {
                  <div class="flex justify-between gap-2">
                    <dt>Recibido (efectivo)</dt>
                    <dd class="font-semibold whitespace-nowrap cifras">{{ soles(p.recibido) }}</dd>
                  </div>
                  <div class="flex justify-between gap-2">
                    <dt>Vuelto</dt>
                    <dd class="font-bold whitespace-nowrap cifras">{{ soles(p.vuelto ?? 0) }}</dd>
                  </div>
                }
                @if (p.nroOperacion) {
                  <div class="flex justify-between gap-2">
                    <dt>Nro. de operación</dt>
                    <dd class="font-semibold whitespace-nowrap cifras">{{ p.nroOperacion }}</dd>
                  </div>
                }
              </dl>
            }
          </section>

          @if (!esPagada()) {
            <section
              aria-label="Pago con Yape"
              class="flex flex-col items-center gap-1.5 pt-0.5 text-center"
              data-testid="precuenta-yape"
            >
              <p class="text-xs font-bold uppercase text-black">¿Pagas con Yape? Escanea aquí</p>
              @if (!qrConError() && yapeQrRuta()) {
                <img
                  [src]="yapeQrRuta()"
                  alt="Código QR de Yape"
                  width="176"
                  height="176"
                  class="ticket-qr size-44 border border-neutral-300 bg-white p-1.5"
                  data-testid="precuenta-qr"
                  (error)="qrConError.set(true)"
                />
              }
              @if (yapeTitular()) {
                <p class="font-bold text-black" data-testid="precuenta-yape-titular">
                  {{ yapeTitular() }}
                </p>
              }
              @if (yapeNumero()) {
                <p class="font-semibold text-neutral-800 cifras" data-testid="precuenta-yape-numero">
                  Yape: {{ yapeNumero() }}
                </p>
              }
            </section>
          }

          <footer class="border-t border-dashed border-neutral-400 pt-2 text-center text-neutral-700">
            <p data-testid="precuenta-pie-legal">
              Ticket de control interno — No válido como comprobante de pago
            </p>
            <p class="mt-0.5 cifras">Impreso: {{ fechaHoraLima() }}</p>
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
