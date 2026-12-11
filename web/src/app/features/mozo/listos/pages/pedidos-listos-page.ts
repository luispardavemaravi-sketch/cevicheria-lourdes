import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideRefreshCw } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { recargaEnCola } from '../../../../core/http/recarga';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { HoraServidor, minutosDesde } from '../../../../core/tiempo/hora-servidor';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  CUERPO_MARCAR_ENTREGADO,
  RUTA_PEDIDOS_LISTOS,
  destinoDe,
  leerPedidosListos,
  rutaEstadoPedido,
  type PedidoListo,
} from '../data-access/pedidos-listos';
import { TarjetaPedidoListo } from '../ui/tarjeta-pedido-listo/tarjeta-pedido-listo';

/**
 * F-11: pedidos listos por llevar y marcar ENTREGADO (HU-16).
 *
 * REST es la fuente de verdad: carga desde GET /cuentas?conPedidoListo=true (B-02) al entrar, al reconectar el
 * tiempo real y con cada evento de /topic/pedidos-listos (PEDIDO_LISTO, PEDIDO_LISTO_DESHECHO, PEDIDO_ENTREGADO,
 * PEDIDO_ANULADO). Incluye tanto mesas ABIERTA como para llevar PAGADA (RN-03).
 */
@Component({
  selector: 'app-pedidos-listos-page',
  imports: [
    RouterLink,
    Boton,
    EstadoVacio,
    TarjetaPedidoListo,
    LucideArrowLeft,
    LucideRefreshCw,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex items-center gap-3">
      <a
        routerLink="/mozo"
        class="press inline-flex min-h-toque min-w-toque items-center justify-center rounded-xl text-enlace ring-1 ring-borde hover:bg-superficie-alta"
      >
        <svg lucideArrowLeft class="size-5" aria-hidden="true"></svg>
        <span class="sr-only">Volver a las mesas</span>
      </a>
      <div class="flex flex-col">
        <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Pedidos listos</h1>
        @if (lista(); as items) {
          <p class="text-texto-suave cifras" aria-live="polite" data-testid="resumen-listos">
            @if (items.length === 0) {
              Todo entregado
            } @else if (items.length === 1) {
              1 pedido por llevar
            } @else {
              {{ items.length }} pedidos por llevar
            }
          </p>
        }
      </div>
    </div>

    @if (listos.error(); as error) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
        <button appBoton type="button" variante="secundario" (click)="listos.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (lista(); as items) {
      @if (items.length === 0) {
        <app-estado-vacio
          titulo="No hay pedidos listos"
          descripcion="Cuando cocina marque un pedido listo aparecerá aquí para llevarlo."
        />
      } @else {
        <ul class="flex flex-col gap-3" data-testid="lista-pedidos-listos">
          @for (p of items; track p.pedidoId) {
            <li>
              <app-tarjeta-pedido-listo
                [pedido]="p"
                [minutos]="minutos(p.listoEn)"
                [entregando]="entregando() === p.pedidoId"
                [deshabilitado]="entregando() !== null && entregando() !== p.pedidoId"
                (entregar)="marcarEntregado(p)"
              />
            </li>
          }
        </ul>
      }
    } @else {
      <div aria-busy="true" data-testid="cargando-listos" class="flex flex-col gap-3">
        <p class="sr-only">Cargando pedidos listos</p>
        @for (n of [1, 2, 3]; track n) {
          <div class="shimmer h-24 rounded-2xl bg-esqueleto" aria-hidden="true"></div>
        }
      </div>
    }
  `,
})
export class PedidosListosPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly hora = inject(HoraServidor);
  private readonly tiempoReal = inject(TiempoRealService);

  protected readonly listos = httpResource(() => RUTA_PEDIDOS_LISTOS, {
    parse: leerPedidosListos,
  });
  protected readonly entregando = signal<number | null>(null);

  /** Durante una recarga se conserva la lista anterior (sin parpadear al esqueleto). */
  protected readonly lista = computed<PedidoListo[] | undefined>(() =>
    this.listos.hasValue() ? this.listos.value() : undefined,
  );

  constructor() {
    const recargar = recargaEnCola(this.listos);
    const dejarEvento = this.tiempoReal.escuchar('/topic/pedidos-listos', (m) => {
      if (m.tipo === 'PEDIDO_LISTO') {
        vibrar(VIBRACION.confirmacion);
      }
      recargar();
    });
    const dejarResync = this.tiempoReal.alResincronizar(recargar);
    inject(DestroyRef).onDestroy(() => {
      dejarEvento();
      dejarResync();
    });
  }

  protected minutos(iso: string): number {
    return minutosDesde(iso, this.hora.ahora());
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected async marcarEntregado(pedido: PedidoListo): Promise<void> {
    if (this.entregando() !== null) {
      return;
    }
    this.entregando.set(pedido.pedidoId);
    try {
      await firstValueFrom(
        this.http.patch(rutaEstadoPedido(pedido.pedidoId), CUERPO_MARCAR_ENTREGADO),
      );
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(`${destinoDe(pedido)}: entregado`);
      this.listos.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
      // Si otro mozo ya lo entrego (409 PEDIDO_NO_LISTO) o cocina deshizo el LISTO, refresca la lista.
      this.listos.reload();
    } finally {
      this.entregando.set(null);
    }
  }
}
