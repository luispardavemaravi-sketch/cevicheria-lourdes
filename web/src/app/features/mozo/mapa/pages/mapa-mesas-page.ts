import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { LucideBellRing, LucideRefreshCw, LucideShoppingBag } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { recargaEnCola } from '../../../../core/http/recarga';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { HoraServidor, minutosDesde } from '../../../../core/tiempo/hora-servidor';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import { CuadriculaAvisos } from '../../../avisos/pages/cuadricula-avisos';
import {
  CUERPO_MARCAR_ENTREGADO,
  RUTA_PEDIDOS_LISTOS,
  destinoDe,
  leerPedidosListos,
  rutaEstadoPedido,
  type PedidoListo,
} from '../../listos/data-access/pedidos-listos';
import { TarjetaPedidoListo } from '../../listos/ui/tarjeta-pedido-listo/tarjeta-pedido-listo';
import { TarjetaMesa } from '../../ui/tarjeta-mesa/tarjeta-mesa';
import { leerMesas, RUTA_MESAS, type Mesa } from '../data-access/mesas';

const CASILLAS = Array.from({ length: 14 }, (_, i) => i + 1);

/**
 * F-07 / F-11: mapa de las 14 mesas del mozo (HU-11) y franja en vivo de pedidos listos por llevar (HU-16).
 * Primer toque del pedido en 3 toques (mesa -> platos -> Enviar).
 *
 * REST es la fuente de verdad: GET /mesas y GET /cuentas?conPedidoListo=true al entrar, al (re)conectar el
 * tiempo real (alResincronizar) y con cada evento de /topic/mesas o /topic/pedidos-listos.
 */
@Component({
  selector: 'app-mapa-mesas-page',
  imports: [
    TarjetaMesa,
    TarjetaPedidoListo,
    CuadriculaAvisos,
    EstadoVacio,
    Boton,
    LucideBellRing,
    LucideRefreshCw,
    LucideShoppingBag,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-4' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="flex flex-col gap-1">
        <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Mesas</h1>
        @if (resumen(); as r) {
          <p class="text-texto-suave cifras" data-testid="resumen-mesas">
            {{ r.libres }} libres · {{ r.ocupadas }} ocupadas · {{ r.listas }} con pedido listo
          </p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <!-- HU-16: acceso directo a pedidos listos (incluye para llevar, que no ocupan mesa). -->
        <button appBoton type="button" variante="secundario" (click)="pedidosListos()">
          <svg lucideBellRing class="size-5 shrink-0" aria-hidden="true"></svg>
          Pedidos listos
          @if (listosLista().length > 0) {
            <span
              class="grid min-w-6 place-items-center rounded-full bg-mesa-listo px-1.5 text-sm font-bold text-sobre-mesa-listo cifras"
              data-testid="contador-listos"
              >{{ listosLista().length }}</span
            >
          }
        </button>
        <!-- HU-08: el pedido para llevar no ocupa mesa. -->
        <button appBoton type="button" variante="secundario" (click)="paraLlevar()">
          <svg lucideShoppingBag class="size-5 shrink-0" aria-hidden="true"></svg>
          Para llevar
        </button>
      </div>
    </div>

    @if (listosLista().length > 0) {
      <section
        class="flex flex-col gap-3"
        aria-labelledby="t-listos"
        data-testid="barra-pedidos-listos"
      >
        <div class="flex items-center justify-between gap-2">
          <h2 id="t-listos" class="text-lg font-semibold text-tinta-info">
            Listos para llevar ({{ listosLista().length }})
          </h2>
        </div>
        <ul class="flex flex-col gap-2">
          @for (p of listosLista(); track p.pedidoId) {
            <li>
              <app-tarjeta-pedido-listo
                [pedido]="p"
                [minutos]="minutosDesdeIso(p.listoEn)"
                [entregando]="entregando() === p.pedidoId"
                [deshabilitado]="entregando() !== null && entregando() !== p.pedidoId"
                (entregar)="marcarEntregado(p)"
              />
            </li>
          }
        </ul>
      </section>
    }

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
    <div class="flex min-w-0 flex-col gap-4 xl:col-span-8">
    @if (mesas.error(); as error) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
        <button appBoton type="button" variante="secundario" (click)="mesas.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (lista(); as lista) {
      @if (lista.length === 0) {
        <app-estado-vacio
          titulo="No llegaron las mesas"
          descripcion="Vuelve a intentarlo en unos segundos."
        />
      } @else {
        <ul
          class="grid grid-cols-2 gap-3 sm:grid-cols-4"
          aria-label="Mesas del local"
        >
          @for (mesa of lista; track mesa.numero; let i = $index) {
            <li class="h-full">
              <app-tarjeta-mesa
                [numero]="mesa.numero"
                [estado]="mesa.estado"
                [total]="mesa.total"
                [minutos]="minutos(mesa)"
                [indice]="primeraCarga ? i : null"
                (seleccionar)="abrir(mesa)"
              />
            </li>
          }
        </ul>
      }
    } @else {
      <div aria-busy="true" data-testid="cargando-mesas">
        <p class="sr-only">Cargando mesas</p>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden="true">
          @for (n of casillas; track n) {
            <div class="shimmer aspect-4/3 min-h-32 rounded-2xl bg-esqueleto"></div>
          }
        </div>
      </div>
    }
    </div>

    <!-- HU-28: avisar a cocina que falta un insumo. En xl va al costado, siempre a la vista. -->
    <aside
      aria-label="Avisar a cocina"
      class="rounded-2xl bg-superficie p-4 ring-1 ring-borde xl:sticky xl:top-4 xl:col-span-4"
    >
      <app-cuadricula-avisos />
    </aside>
    </div>
  `,
})
export class MapaMesasPage {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly hora = inject(HoraServidor);
  private readonly tiempoReal = inject(TiempoRealService);

  protected readonly casillas = CASILLAS;
  /** La cascada de entrada solo la primera vez: en cada recarga por un evento seria ruido. */
  protected primeraCarga = true;

  protected readonly mesas = httpResource(() => RUTA_MESAS, { parse: leerMesas });
  protected readonly listos = httpResource(() => RUTA_PEDIDOS_LISTOS, {
    parse: leerPedidosListos,
  });
  protected readonly entregando = signal<number | null>(null);

  /** Durante una recarga se sigue mostrando el mapa anterior (sin parpadeo a skeleton). */
  protected readonly lista = computed<Mesa[] | undefined>(() =>
    this.mesas.hasValue() ? this.mesas.value() : undefined,
  );

  protected readonly listosLista = computed<PedidoListo[]>(() =>
    this.listos.hasValue() ? this.listos.value() : [],
  );

  protected readonly resumen = computed(() => {
    const lista = this.lista();
    if (!lista || lista.length === 0) {
      return null;
    }
    const contar = (estado: Mesa['estado']): number =>
      lista.filter((m) => m.estado === estado).length;
    return { libres: contar('LIBRE'), ocupadas: contar('OCUPADA'), listas: contar('PEDIDO_LISTO') };
  });

  constructor() {
    const colaMesas = recargaEnCola(this.mesas);
    const recargarMesas = (): void => {
      this.primeraCarga = false;
      colaMesas();
    };
    const recargarListos = recargaEnCola(this.listos);
    const dejarMesas = this.tiempoReal.escuchar('/topic/mesas', recargarMesas);
    const dejarListos = this.tiempoReal.escuchar('/topic/pedidos-listos', (m) => {
      if (m.tipo === 'PEDIDO_LISTO') {
        vibrar(VIBRACION.confirmacion);
      }
      recargarListos();
    });
    const dejarResync = this.tiempoReal.alResincronizar(() => {
      recargarMesas();
      recargarListos();
    });
    inject(DestroyRef).onDestroy(() => {
      dejarMesas();
      dejarListos();
      dejarResync();
    });
  }

  protected minutos(mesa: Mesa): number | null {
    return mesa.abiertaEn === null ? null : minutosDesde(mesa.abiertaEn, this.hora.ahora());
  }

  protected minutosDesdeIso(iso: string): number {
    return minutosDesde(iso, this.hora.ahora());
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected pedidosListos(): void {
    void this.router.navigateByUrl('/mozo/listos');
  }

  protected paraLlevar(): void {
    void this.router.navigateByUrl('/mozo/para-llevar');
  }

  protected abrir(mesa: Mesa): void {
    // Libre: pedido nuevo (abre la cuenta). Ocupada o con pedido listo: su cuenta (F-09).
    void this.router.navigate(
      mesa.cuentaId === null ? ['/mozo/mesa', mesa.numero] : ['/mozo/cuenta', mesa.cuentaId],
    );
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
      this.primeraCarga = false;
      this.listos.reload();
      this.mesas.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
      this.primeraCarga = false;
      this.listos.reload();
      this.mesas.reload();
    } finally {
      this.entregando.set(null);
    }
  }
}
