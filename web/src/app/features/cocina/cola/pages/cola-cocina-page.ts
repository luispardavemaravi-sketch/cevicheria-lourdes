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
import { LucideBan, LucideBellRing, LucideClipboardList, LucideRefreshCw } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '../../../../core/config/config.service';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { recargaEnCola } from '../../../../core/http/recarga';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { HoraServidor, minutosDesde } from '../../../../core/tiempo/hora-servidor';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import { SonidoService } from '../../../../shared/util/sonido';
import { CuadriculaAvisos } from '../../../avisos/pages/cuadricula-avisos';
import {
  CUERPO_DESHACER_LISTO,
  CUERPO_MARCAR_LISTO,
  RUTA_COLA_COCINA,
  destinoComanda,
  duracionDeshacerMs,
  leerColaCocina,
  nivelEspera,
  rutaEstadoPedido,
  type ComandaCola,
  type EstadoPedidoCambiado,
  type NivelEspera,
} from '../data-access/cola-cocina';
import {
  TarjetaComanda,
  type ItemAnuladoEnComanda,
} from '../ui/tarjeta-comanda/tarjeta-comanda';

interface PedidoAnuladoAviso {
  readonly pedidoId: number;
  readonly destino: string;
}

/**
 * F-13 / F-14: kiosko de cocina con la cola en orden de llegada (HU-14), marcar LISTO con ventana de deshacer
 * de 10 s (HU-15), avisos de pedidos/platos anulados (HU-12, HU-31), cuadricula de avisos en modo atender
 * siempre visible (HU-29) y enlace a porciones del dia y agotados (HU-17, HU-06).
 *
 * REST es la fuente de verdad: GET /cocina/cola al entrar, al reconectar el tiempo real y con cada evento de
 * /topic/cocina. Los umbrales de espera (verde/ambar/rojo) salen de /config.json y los minutos de HoraServidor.
 */
@Component({
  selector: 'app-cola-cocina-page',
  imports: [
    RouterLink,
    Boton,
    EstadoVacio,
    TarjetaComanda,
    CuadriculaAvisos,
    LucideBan,
    LucideBellRing,
    LucideClipboardList,
    LucideRefreshCw,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-4' },
  template: `
    <header
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-superficie px-4 py-3 ring-1 ring-borde"
    >
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Cola de cocina</h1>
        @if (lista(); as items) {
          <p
            class="rounded-full bg-superficie-alta px-3 py-0.5 text-sm font-semibold text-texto-suave ring-1 ring-borde cifras"
            aria-live="polite"
            data-testid="resumen-cola"
          >
            @if (items.length === 0) {
              Sin pedidos pendientes
            } @else if (items.length === 1) {
              1 pedido en cola
            } @else {
              {{ items.length }} pedidos en cola
            }
          </p>
        }
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          appBoton
          type="button"
          variante="secundario"
          [attr.aria-expanded]="avisosVisibles()"
          aria-controls="panel-avisos-cocina"
          (click)="avisosVisibles.set(!avisosVisibles())"
        >
          <svg lucideBellRing class="size-5 shrink-0" aria-hidden="true"></svg>
          <span>{{ avisosVisibles() ? 'Ocultar avisos' : 'Avisos de insumo' }}</span>
        </button>

        <a
          appBoton
          variante="secundario"
          routerLink="/cocina/porciones"
          data-testid="enlace-porciones"
        >
          <svg lucideClipboardList class="size-5 shrink-0" aria-hidden="true"></svg>
          <span>Porciones del día</span>
        </a>
      </div>
    </header>

    <div class="flex flex-col gap-5 lg:flex-row lg:items-start">
      <div class="flex min-w-0 flex-1 flex-col gap-4">
        @if (pedidosAnulados().length > 0) {
          <section
            role="alert"
            class="flex flex-col gap-3 rounded-xl bg-tinte-peligro p-4 ring-2 ring-trazo-peligro"
            data-testid="avisos-anulados"
          >
            <h2 class="inline-flex items-center gap-2 text-xl font-bold text-tinta-peligro">
              <svg lucideBan class="size-6 shrink-0" aria-hidden="true"></svg>
              Pedido anulado — no preparar
            </h2>
            <ul class="flex flex-col gap-2">
              @for (aviso of pedidosAnulados(); track aviso.pedidoId) {
                <li class="flex flex-wrap items-center justify-between gap-3">
                  <span class="text-cocina font-bold text-texto">{{ aviso.destino }}</span>
                  <button
                    appBoton
                    type="button"
                    variante="secundario"
                    (click)="descartarPedidoAnulado(aviso.pedidoId)"
                  >
                    Entendido<span class="sr-only"> · {{ aviso.destino }}</span>
                  </button>
                </li>
              }
            </ul>
          </section>
        }

        @if (cola.error(); as error) {
          <div
            role="alert"
            class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-5 ring-1 ring-trazo-peligro"
          >
            <p class="text-lg font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
            <button appBoton type="button" variante="secundario" (click)="cola.reload()">
              <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
              Reintentar
            </button>
          </div>
        } @else if (lista(); as items) {
          @if (items.length === 0) {
            <app-estado-vacio
              titulo="Sin pedidos en cola"
              descripcion="Cuando entre una comanda nueva aparecerá aquí al instante."
            />
          } @else {
            <ol
              class="grid grid-cols-1 gap-4 md:grid-cols-2"
              [class]="avisosVisibles() ? 'xl:grid-cols-3' : 'lg:grid-cols-3 2xl:grid-cols-4'"
              data-testid="cola-cocina"
            >
              @for (comanda of items; track comanda.pedidoId) {
                <li>
                  <app-tarjeta-comanda
                    [comanda]="comanda"
                    [minutos]="minutos(comanda.llegoEn)"
                    [nivel]="nivelDe(comanda.llegoEn)"
                    [marcando]="marcando() === comanda.pedidoId"
                    [deshabilitado]="marcando() !== null && marcando() !== comanda.pedidoId"
                    [anulados]="anuladosDe(comanda.pedidoId)"
                    (marcarListo)="marcarListo(comanda)"
                    (descartarAnulados)="descartarItemsAnulados(comanda.pedidoId)"
                  />
                </li>
              }
            </ol>
          }
        } @else {
          <div aria-busy="true" data-testid="cargando-cola">
            <p class="sr-only">Cargando cola de cocina</p>
            <div
              class="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3"
              aria-hidden="true"
            >
              @for (n of [1, 2, 3, 4]; track n) {
                <div class="shimmer h-72 rounded-2xl bg-esqueleto"></div>
              }
            </div>
          </div>
        }
      </div>

      <aside
        id="panel-avisos-cocina"
        aria-labelledby="t-avisos"
        class="w-full shrink-0 rounded-xl bg-superficie p-4 ring-1 ring-borde lg:sticky lg:top-4 lg:w-80 xl:w-88"
        [class.hidden]="!avisosVisibles()"
      >
        <app-cuadricula-avisos modo="atender" />
      </aside>
    </div>
  `,
})
export class ColaCocinaPage {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);
  private readonly hora = inject(HoraServidor);
  private readonly tiempoReal = inject(TiempoRealService);
  private readonly toast = inject(ToastService);
  private readonly sonido = inject(SonidoService);

  protected readonly cola = httpResource(() => RUTA_COLA_COCINA, { parse: leerColaCocina });
  protected readonly avisosVisibles = signal(true);
  protected readonly marcando = signal<number | null>(null);
  protected readonly pedidosAnulados = signal<readonly PedidoAnuladoAviso[]>([]);
  private readonly itemsAnulados = signal<Readonly<Record<number, readonly ItemAnuladoEnComanda[]>>>(
    {},
  );

  /** Durante una recarga conserva la cola anterior (sin parpadear al esqueleto). */
  protected readonly lista = computed<ComandaCola[] | undefined>(() =>
    this.cola.hasValue() ? this.cola.value() : undefined,
  );

  constructor() {
    const recargar = recargaEnCola(this.cola);
    const dejarEvento = this.tiempoReal.escuchar('/topic/cocina', (m) => {
      if (!('tipo' in m) || m.tipo === undefined) {
        this.sonido.sonar('comanda');
        recargar();
        return;
      }
      switch (m.tipo) {
        case 'PEDIDO_ANULADO': {
          this.sonido.sonar('anulado');
          const existente = this.lista()?.find((c) => c.pedidoId === m.pedidoId);
          const destino = existente
            ? destinoComanda(existente)
            : destinoComanda({ mesa: m.mesa ?? null, cliente: null });
          this.registrarPedidoAnulado(m.pedidoId, destino);
          this.descartarItemsAnulados(m.pedidoId);
          recargar();
          break;
        }
        case 'ITEM_ANULADO': {
          this.sonido.sonar('anulado');
          const comanda = this.lista()?.find((c) => c.pedidoId === m.pedidoId);
          const item = comanda?.items.find((i) => i.detalleId === m.itemId);
          this.registrarItemAnulado(m.pedidoId, {
            detalleId: m.itemId,
            descripcion: item?.descripcion ?? 'Plato anulado',
            cantidad: item?.cantidad ?? 1,
          });
          const destino = comanda
            ? destinoComanda(comanda)
            : destinoComanda({ mesa: m.mesa ?? null, cliente: null });
          this.toast.aviso(`${destino}: plato anulado — revisa la comanda`);
          recargar();
          break;
        }
        case 'PRODUCTO_AGOTADO':
          this.toast.info(`${m.nombre}: marcado agotado`);
          break;
        case 'PRODUCTO_DISPONIBLE':
          this.toast.info(`${m.nombre}: disponible otra vez`);
          break;
        case 'MESA_CAMBIADA':
          this.toast.info(`Mesa ${m.mesaOrigen} cambió a Mesa ${m.mesaDestino}`);
          recargar();
          break;
      }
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

  protected nivelDe(iso: string): NivelEspera {
    const cfg = this.config.config();
    return nivelEspera(this.minutos(iso), cfg.cocinaEsperaAmbarMin, cfg.cocinaEsperaRojoMin);
  }

  protected anuladosDe(pedidoId: number): readonly ItemAnuladoEnComanda[] {
    return this.itemsAnulados()[pedidoId] ?? [];
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected descartarPedidoAnulado(pedidoId: number): void {
    this.pedidosAnulados.update((actuales) => actuales.filter((a) => a.pedidoId !== pedidoId));
  }

  protected descartarItemsAnulados(pedidoId: number): void {
    this.itemsAnulados.update((mapa) => {
      if (!(pedidoId in mapa)) {
        return mapa;
      }
      const copia = { ...mapa };
      delete copia[pedidoId];
      return copia;
    });
  }

  protected async marcarListo(comanda: ComandaCola): Promise<void> {
    if (this.marcando() !== null) {
      return;
    }
    this.marcando.set(comanda.pedidoId);
    const destino = destinoComanda(comanda);
    try {
      const respuesta = await firstValueFrom(
        this.http.patch<EstadoPedidoCambiado>(
          rutaEstadoPedido(comanda.pedidoId),
          CUERPO_MARCAR_LISTO,
        ),
      );
      vibrar(VIBRACION.confirmacion);
      this.descartarItemsAnulados(comanda.pedidoId);
      const duracionMs = duracionDeshacerMs(respuesta.deshacerHasta, this.hora.ahora());
      this.toast.exito(`${destino}: marcado listo`, {
        duracionMs,
        accion: { texto: 'Deshacer', ejecutar: () => void this.deshacerListo(comanda) },
      });
      this.cola.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
      this.cola.reload();
    } finally {
      this.marcando.set(null);
    }
  }

  private async deshacerListo(comanda: ComandaCola): Promise<void> {
    const destino = destinoComanda(comanda);
    try {
      await firstValueFrom(
        this.http.patch<EstadoPedidoCambiado>(
          rutaEstadoPedido(comanda.pedidoId),
          CUERPO_DESHACER_LISTO,
        ),
      );
      vibrar(VIBRACION.toque);
      this.toast.info(`${destino}: volvió a la cola`);
      this.cola.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
      this.cola.reload();
    }
  }

  private registrarPedidoAnulado(pedidoId: number, destino: string): void {
    this.pedidosAnulados.update((actuales) =>
      actuales.some((a) => a.pedidoId === pedidoId) ? actuales : [...actuales, { pedidoId, destino }],
    );
  }

  private registrarItemAnulado(pedidoId: number, item: ItemAnuladoEnComanda): void {
    this.itemsAnulados.update((mapa) => {
      const previos = mapa[pedidoId] ?? [];
      if (previos.some((i) => i.detalleId === item.detalleId)) {
        return mapa;
      }
      return { ...mapa, [pedidoId]: [...previos, item] };
    });
  }
}
