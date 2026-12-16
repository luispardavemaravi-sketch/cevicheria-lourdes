import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  numberAttribute,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCheck,
  LucideMinus,
  LucidePackage,
  LucidePlus,
  LucideQrCode,
  LucideRefreshCw,
  LucideTrash2,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../../core/auth/auth.store';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { AccionIdempotente, conAccion } from '../../../../core/http/idempotencia.interceptor';
import { recargaEnCola } from '../../../../core/http/recarga';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { HoraServidor, minutosDesde } from '../../../../core/tiempo/hora-servidor';
import { BadgeEstado, type TonoEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../shared/ui/dialogo/dialogo';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  CUERPO_MARCAR_ENTREGADO,
  rutaEstadoPedido,
} from '../../listos/data-access/pedidos-listos';
import type { PedidoRegistrado } from '../../pedido/data-access/carta';
import { CANTIDAD_MAXIMA } from '../../pedido/data-access/pedido';
import {
  leerCuenta,
  rutaCuenta,
  rutaTaper,
  type EstadoPedido,
  type ItemCuenta,
} from '../data-access/cuenta';
import {
  DialogoAnulacion,
  type ObjetivoAnulacion,
} from '../ui/dialogo-anulacion/dialogo-anulacion';
import { DialogoPrecuenta } from '../ui/dialogo-precuenta/dialogo-precuenta';

const ESTADO_PEDIDO: Record<EstadoPedido, { texto: string; tono: TonoEstado }> = {
  PENDIENTE: { texto: 'En cocina', tono: 'preparando' },
  LISTO: { texto: 'Listo para llevar', tono: 'listo' },
  ENTREGADO: { texto: 'Entregado', tono: 'hecho' },
  ANULADO: { texto: 'Anulado', tono: 'peligro' },
};

/**
 * F-09: la cuenta de una mesa (HU-10, HU-13) desde GET /cuentas/{id} (B-01). Muestra los pedidos con su estado,
 * los items vigentes con su importe y el total, todo calculado por el backend. Desde aqui se agregan platos (un
 * pedido nuevo en la misma cuenta) y taper.
 *
 * REST manda: recarga al resincronizar el tiempo real, con un cambio de estado de su mesa (/topic/mesas) y con un
 * aviso de pedido listo/entregado/anulado de esta cuenta (/topic/pedidos-listos).
 */
@Component({
  selector: 'app-cuenta-mesa-page',
  imports: [
    RouterLink,
    BadgeEstado,
    Boton,
    Dialogo,
    DialogoAnulacion,
    DialogoPrecuenta,
    LucideArrowLeft,
    LucideCheck,
    LucideMinus,
    LucidePackage,
    LucidePlus,
    LucideQrCode,
    LucideRefreshCw,
    LucideTrash2,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 pb-44 sm:pb-28' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <a
          routerLink="/mozo"
          class="press inline-flex min-h-toque min-w-toque items-center justify-center rounded-xl text-enlace ring-1 ring-borde hover:bg-superficie-alta"
        >
          <svg lucideArrowLeft class="size-5" aria-hidden="true"></svg>
          <span class="sr-only">Volver a las mesas</span>
        </a>
        <h1 class="font-display text-2xl font-bold tracking-tight text-texto">{{ titulo() }}</h1>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        @if (puedeVerPrecuenta()) {
          <button
            appBoton
            type="button"
            variante="secundario"
            (click)="precuentaAbierta.set(true)"
          >
            <svg lucideQrCode class="size-5 shrink-0" aria-hidden="true"></svg>
            Precuenta / QR
          </button>
        }
        @if (esAdmin() && cuentaAbierta()) {
          <button appBoton type="button" variante="peligro-suave" (click)="abrirAnularCuenta()">
            <svg lucideTrash2 class="size-5 shrink-0" aria-hidden="true"></svg>
            Anular cuenta
          </button>
        }
      </div>
    </div>

    @if (cuenta.error(); as error) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
        <button appBoton type="button" variante="secundario" (click)="cuenta.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (!cuenta.hasValue()) {
      <div aria-busy="true" data-testid="cargando-cuenta" class="flex flex-col gap-3">
        <p class="sr-only">Cargando la cuenta</p>
        @for (n of [1, 2]; track n) {
          <div class="shimmer h-28 rounded-2xl bg-esqueleto" aria-hidden="true"></div>
        }
      </div>
    } @else {
      @let c = cuenta.value();
      @if (c.estado !== 'ABIERTA') {
        <p
          role="status"
          class="rounded-2xl bg-tinte-neutro p-4 font-semibold text-tinta-neutro ring-1 ring-trazo-neutro"
        >
          {{ c.estado === 'PAGADA' ? 'Esta cuenta ya está pagada.' : 'Esta cuenta fue anulada.' }}
          No admite cambios.
        </p>
      }

      @if (c.pedidos.length === 0) {
        <p class="text-texto-suave">La cuenta aún no tiene pedidos.</p>
      }
      <ol class="flex flex-col gap-3" data-testid="pedidos-cuenta">
        @for (p of c.pedidos; track p.id; let i = $index) {
          <li class="rounded-2xl bg-superficie p-4 shadow-tarjeta ring-1 ring-borde">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-semibold text-texto">
                Pedido {{ i + 1 }}
                <span class="font-normal text-texto-suave cifras"
                  >· hace {{ minutos(p.creadoEn) }} min</span
                >
              </h2>
              <app-badge-estado [tono]="estadoDe(p.estado).tono" [pulso]="p.estado === 'LISTO'">
                {{ estadoDe(p.estado).texto }}
              </app-badge-estado>
            </div>
            @if (p.items.length === 0) {
              <p class="text-sm text-texto-suave">Sin ítems vigentes.</p>
            }
            <ul class="flex flex-col divide-y divide-borde">
              @for (it of p.items; track it.id) {
                <li class="flex items-start justify-between gap-3 py-2">
                  <div class="min-w-0">
                    <p class="text-texto">
                      <span class="font-bold cifras">{{ it.cantidad }}×</span> {{ it.descripcion }}
                    </p>
                    @if (detalle(it); as d) {
                      <p class="text-sm text-texto-suave">{{ d }}</p>
                    }
                  </div>
                  <div class="flex shrink-0 items-center gap-2">
                    <span class="text-texto cifras">{{ soles(it.importe) }}</span>
                    @if (esAdmin() && cuentaAbierta()) {
                      <button
                        type="button"
                        class="press grid min-h-toque min-w-toque place-items-center rounded-xl text-tinta-peligro ring-1 ring-trazo-peligro hover:bg-tinte-peligro"
                        [attr.aria-label]="'Anular ' + it.descripcion + ' (Pedido ' + (i + 1) + ')'"
                        (click)="abrirAnularItem(p.id, it)"
                      >
                        <svg lucideTrash2 class="size-5" aria-hidden="true"></svg>
                      </button>
                    }
                  </div>
                </li>
              }
            </ul>
            @if (p.estado === 'LISTO' && c.estado !== 'ANULADA') {
              <div class="mt-3 flex justify-end border-t border-borde pt-3">
                <button
                  appBoton
                  type="button"
                  variante="exito"
                  [cargando]="entregando() === p.id"
                  [deshabilitado]="entregando() !== null && entregando() !== p.id"
                  (click)="marcarEntregado(p.id, i + 1)"
                >
                  <svg lucideCheck class="size-5 shrink-0" aria-hidden="true"></svg>
                  Marcar entregado<span class="sr-only"> Pedido {{ i + 1 }}</span>
                </button>
              </div>
            }
          </li>
        }
      </ol>
    }

    <!-- Barra fija: total del backend y las acciones a mano. -->
    <div
      class="fixed inset-x-0 bottom-0 z-10 border-t border-borde bg-superficie/95 px-seguro pt-3 pb-seguro shadow-elevada backdrop-blur"
    >
      <!-- Celular: total arriba y las dos acciones a lo ancho; tablet en adelante, una sola fila. -->
      <div class="mx-auto grid max-w-3xl grid-cols-2 items-center gap-3 sm:flex">
        <p class="col-span-2 flex items-baseline gap-2 text-texto sm:flex-1" aria-live="polite">
          @if (cuenta.hasValue()) {
            <span class="text-texto-suave">Total</span>
            <span class="text-xl font-bold cifras" data-testid="total-cuenta">{{
              soles(cuenta.value().total)
            }}</span>
          }
        </p>
        @if (abierta()) {
          <button
            appBoton
            type="button"
            variante="secundario"
            tamano="grande"
            (click)="abrirTaper()"
          >
            <svg lucidePackage class="size-5 shrink-0" aria-hidden="true"></svg>
            Táper
          </button>
          <button appBoton type="button" tamano="grande" (click)="agregarPlatos()">
            <svg lucidePlus class="size-5 shrink-0" aria-hidden="true"></svg>
            Agregar platos
          </button>
        }
      </div>
    </div>

    <app-dialogo
      modo="hoja"
      titulo="Agregar táper"
      descripcion="Se cobra con la cuenta de la mesa."
      [abierto]="taperAbierto()"
      (abiertoChange)="!$event && taperAbierto.set(false)"
    >
      <div class="flex items-center justify-center gap-3">
        <button
          type="button"
          class="press grid min-h-toque min-w-toque place-items-center rounded-xl text-texto ring-1 ring-borde hover:bg-superficie-alta"
          [disabled]="tapers() <= 1 || agregandoTaper()"
          (click)="tapers.set(tapers() - 1)"
        >
          <svg lucideMinus class="size-5" aria-hidden="true"></svg>
          <span class="sr-only">Un táper menos</span>
        </button>
        <span class="min-w-12 text-center text-3xl font-bold text-texto cifras" aria-live="polite"
          >{{ tapers()
          }}<span class="sr-only"> {{ tapers() === 1 ? 'táper' : 'tápers' }}</span></span
        >
        <button
          type="button"
          class="press grid min-h-toque min-w-toque place-items-center rounded-xl text-texto ring-1 ring-borde hover:bg-superficie-alta"
          [disabled]="tapers() >= cantidadMaxima || agregandoTaper()"
          (click)="tapers.set(tapers() + 1)"
        >
          <svg lucidePlus class="size-5" aria-hidden="true"></svg>
          <span class="sr-only">Un táper más</span>
        </button>
      </div>
      <ng-container acciones>
        <button appBoton type="button" variante="secundario" (click)="taperAbierto.set(false)">
          Cancelar
        </button>
        <button appBoton type="button" [cargando]="agregandoTaper()" (click)="agregarTaper()">
          Agregar
        </button>
      </ng-container>
    </app-dialogo>

    <app-dialogo-anulacion
      [objetivo]="anulacionObjetivo()"
      [(abierto)]="anulacionAbierta"
      (anulado)="alAnular()"
    />

    <app-dialogo-precuenta
      [cuenta]="cuenta.hasValue() ? cuenta.value() : null"
      [(abierto)]="precuentaAbierta"
    />
  `,
})
export class CuentaMesaPage {
  /** De la ruta (/mozo/cuenta/:cuentaId). */
  readonly cuentaId = input.required({ transform: numberAttribute });

  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly hora = inject(HoraServidor);
  private readonly tiempoReal = inject(TiempoRealService);
  private accionTaper = new AccionIdempotente();

  protected readonly cantidadMaxima = CANTIDAD_MAXIMA;
  protected readonly cuenta = httpResource(() => rutaCuenta(this.cuentaId()), {
    parse: leerCuenta,
  });
  protected readonly taperAbierto = signal(false);
  protected readonly tapers = signal(1);
  protected readonly agregandoTaper = signal(false);
  protected readonly entregando = signal<number | null>(null);
  protected readonly anulacionObjetivo = signal<ObjetivoAnulacion | null>(null);
  protected readonly anulacionAbierta = signal(false);
  protected readonly precuentaAbierta = signal(false);

  protected readonly esAdmin = computed(() => this.auth.sesion()?.rol === 'ADMIN');
  protected readonly cuentaAbierta = computed(
    () => this.cuenta.hasValue() && this.cuenta.value().estado === 'ABIERTA',
  );
  protected readonly puedeVerPrecuenta = computed(
    () => this.cuenta.hasValue() && this.cuenta.value().estado !== 'ANULADA',
  );
  protected readonly mesa = computed(() =>
    this.cuenta.hasValue() ? this.cuenta.value().mesa : null,
  );
  protected readonly abierta = computed(
    () =>
      this.cuenta.hasValue() &&
      this.cuenta.value().estado === 'ABIERTA' &&
      this.cuenta.value().tipo === 'MESA',
  );
  protected readonly titulo = computed(() => {
    if (!this.cuenta.hasValue()) {
      return 'Cuenta';
    }
    const c = this.cuenta.value();
    return c.mesa !== null ? `Mesa ${c.mesa}` : `Para llevar · ${c.cliente ?? ''}`;
  });

  constructor() {
    const recargar = recargaEnCola(this.cuenta);
    const dejarMesas = this.tiempoReal.escuchar('/topic/mesas', (m) => {
      if (m.mesa === this.mesa()) {
        recargar();
      }
    });
    const dejarListos = this.tiempoReal.escuchar('/topic/pedidos-listos', (m) => {
      if (m.cuentaId === this.cuentaId()) {
        recargar();
      }
    });
    const dejarResync = this.tiempoReal.alResincronizar(recargar);
    inject(DestroyRef).onDestroy(() => {
      dejarMesas();
      dejarListos();
      dejarResync();
    });
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected estadoDe(estado: EstadoPedido): { texto: string; tono: TonoEstado } {
    return ESTADO_PEDIDO[estado];
  }

  protected minutos(iso: string): number {
    return minutosDesde(iso, this.hora.ahora());
  }

  protected detalle(it: ItemCuenta): string {
    const sin = it.sin.length > 0 ? `Sin ${it.sin.map((s) => s.toLowerCase()).join(', ')}` : '';
    return [sin, it.nota ?? ''].filter(Boolean).join(' · ');
  }

  /** 2.o y 3.er toque como en F-08: la misma pantalla de platos, que envia a esta cuenta. */
  protected agregarPlatos(): void {
    void this.router.navigate(['/mozo/cuenta', this.cuentaId(), 'agregar'], {
      queryParams: { numero: this.mesa() },
    });
  }

  protected abrirTaper(): void {
    this.tapers.set(1);
    this.accionTaper = new AccionIdempotente(); // una accion por apertura; se reusa si reintenta lo mismo
    this.taperAbierto.set(true);
  }

  protected async agregarTaper(): Promise<void> {
    if (this.agregandoTaper()) {
      return;
    }
    this.agregandoTaper.set(true);
    try {
      const r = await firstValueFrom(
        this.http.post<PedidoRegistrado>(
          rutaTaper(this.cuentaId()),
          { cantidad: this.tapers() },
          { context: conAccion(this.accionTaper) },
        ),
      );
      this.taperAbierto.set(false);
      this.toast.exito(`Táper agregado. Total ${formatearSoles(r.totalCuenta)}`);
      this.cuenta.reload();
    } catch (error) {
      this.toast.error(mensajeDeError(error));
    } finally {
      this.agregandoTaper.set(false);
    }
  }

  protected async marcarEntregado(pedidoId: number, orden: number): Promise<void> {
    if (this.entregando() !== null) {
      return;
    }
    this.entregando.set(pedidoId);
    try {
      await firstValueFrom(this.http.patch(rutaEstadoPedido(pedidoId), CUERPO_MARCAR_ENTREGADO));
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(`Pedido ${orden} marcado como entregado`);
      this.cuenta.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
      this.cuenta.reload();
    } finally {
      this.entregando.set(null);
    }
  }

  protected abrirAnularCuenta(): void {
    if (!this.cuenta.hasValue()) {
      return;
    }
    const c = this.cuenta.value();
    this.anulacionObjetivo.set({
      tipo: 'CUENTA',
      cuentaId: c.id,
      etiqueta: this.titulo(),
      total: c.total,
    });
    this.anulacionAbierta.set(true);
  }

  protected abrirAnularItem(pedidoId: number, it: ItemCuenta): void {
    this.anulacionObjetivo.set({
      tipo: 'ITEM',
      pedidoId,
      itemId: it.id,
      descripcion: `${it.cantidad}× ${it.descripcion}`,
      importe: it.importe,
    });
    this.anulacionAbierta.set(true);
  }

  protected alAnular(): void {
    this.cuenta.reload();
  }
}
