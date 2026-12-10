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
import {
  LucideArrowLeft,
  LucideBan,
  LucideCircleCheck,
  LucideRefreshCw,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { BadgeEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  RUTA_PLATOS_CARTA,
  RUTA_PORCIONES,
  combinarPorcionesYPlatos,
  leerPlatosCarta,
  leerPorciones,
  rutaDisponibilidad,
  type FilaPorciones,
} from '../data-access/porciones';

/**
 * F-14: porciones vendidas/pendientes del dia operativo (HU-17) y control de platos agotados o disponibles
 * (HU-06) dentro del kiosko oscuro de cocina.
 *
 * REST es la fuente de verdad: GET /cocina/porciones + GET /productos al entrar, al reconectar el tiempo
 * real y con cada evento en /topic/cocina.
 */
@Component({
  selector: 'app-porciones-page',
  imports: [
    RouterLink,
    BadgeEstado,
    Boton,
    EstadoVacio,
    LucideArrowLeft,
    LucideBan,
    LucideCircleCheck,
    LucideRefreshCw,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <a
          routerLink="/cocina"
          class="press inline-flex min-h-toque min-w-toque items-center justify-center gap-2 rounded-xl bg-superficie px-3 font-semibold text-texto shadow-tarjeta ring-1 ring-borde-fuerte hover:bg-superficie-alta hover:ring-enlace"
        >
          <svg lucideArrowLeft class="size-5 shrink-0" aria-hidden="true"></svg>
          <span>Cola</span>
        </a>
        <div class="flex flex-col">
          <h1 class="font-display text-3xl font-bold tracking-tight text-texto">
            Porciones del día
          </h1>
          @if (resumen(); as r) {
            <p class="text-lg text-texto-suave cifras" data-testid="fecha-porciones">
              Jornada {{ r.fecha }}
            </p>
          }
        </div>
      </div>

      <button appBoton type="button" variante="secundario" (click)="recargar()">
        <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
        Actualizar
      </button>
    </div>

    @if (error(); as e) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-5 ring-1 ring-trazo-peligro"
      >
        <p class="text-lg font-semibold text-tinta-peligro">{{ mensaje(e) }}</p>
        <button appBoton type="button" variante="secundario" (click)="recargar()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (datos(); as d) {
      <section
        aria-label="Totales del día"
        class="grid grid-cols-1 gap-3 sm:grid-cols-3"
        data-testid="totales-porciones"
      >
        <div class="flex flex-col gap-1 rounded-2xl bg-superficie p-4 shadow-tarjeta ring-1 ring-borde">
          <span class="text-base font-semibold text-texto-suave">Vendidas hoy</span>
          <span class="font-display text-3xl font-bold text-texto cifras">
            {{ d.resumen.totalVendidas }}
          </span>
        </div>
        <div class="flex flex-col gap-1 rounded-2xl bg-superficie p-4 shadow-tarjeta ring-1 ring-borde">
          <span class="text-base font-semibold text-texto-suave">Preparadas</span>
          <span class="font-display text-3xl font-bold text-tinta-exito cifras">
            {{ d.resumen.totalPreparadas }}
          </span>
        </div>
        <div
          class="flex flex-col gap-1 rounded-2xl p-4 shadow-tarjeta ring-1"
          [class]="
            d.resumen.totalPendientes > 0
              ? 'bg-tinte-atencion ring-trazo-atencion'
              : 'bg-superficie ring-borde'
          "
        >
          <span class="text-base font-semibold text-texto-suave">Pendientes</span>
          <span
            class="font-display text-3xl font-bold cifras"
            [class]="d.resumen.totalPendientes > 0 ? 'text-tinta-atencion' : 'text-texto'"
          >
            {{ d.resumen.totalPendientes }}
          </span>
        </div>
      </section>

      @if (d.filas.length === 0) {
        <app-estado-vacio
          titulo="No hay platos registrados"
          descripcion="Cuando existan platos activos o comandas del día aparecerán aquí."
        />
      } @else {
        <ul class="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="lista-porciones">
          @for (fila of d.filas; track fila.productoId) {
            <li
              class="flex flex-col justify-between gap-4 rounded-2xl p-4 shadow-tarjeta ring-1"
              [class]="
                fila.disponible
                  ? 'bg-superficie ring-borde'
                  : 'bg-tinte-peligro ring-trazo-peligro'
              "
              [attr.data-testid]="'plato-' + fila.productoId"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <h2 class="text-xl font-bold leading-snug text-texto">{{ fila.nombre }}</h2>
                <app-badge-estado [tono]="fila.disponible ? 'hecho' : 'peligro'">
                  {{ fila.disponible ? 'Disponible' : 'Agotado' }}
                </app-badge-estado>
              </div>

              <dl class="grid grid-cols-3 gap-2 rounded-xl bg-superficie-alta p-3 text-center">
                <div class="flex flex-col gap-0.5">
                  <dt class="text-sm text-texto-suave">Vendidas</dt>
                  <dd class="text-xl font-bold text-texto cifras">{{ fila.vendidas }}</dd>
                </div>
                <div class="flex flex-col gap-0.5">
                  <dt class="text-sm text-texto-suave">Preparadas</dt>
                  <dd class="text-xl font-bold text-tinta-exito cifras">{{ fila.preparadas }}</dd>
                </div>
                <div class="flex flex-col gap-0.5">
                  <dt class="text-sm text-texto-suave">Pendientes</dt>
                  <dd
                    class="text-xl font-bold cifras"
                    [class]="fila.pendientes > 0 ? 'text-tinta-atencion' : 'text-texto'"
                  >
                    {{ fila.pendientes }}
                  </dd>
                </div>
              </dl>

              @if (fila.activoEnCarta) {
                <button
                  appBoton
                  type="button"
                  [variante]="fila.disponible ? 'peligro' : 'exito'"
                  [cargando]="cambiando().has(fila.productoId)"
                  (click)="alternarDisponibilidad(fila)"
                >
                  @if (fila.disponible) {
                    <svg lucideBan class="size-5 shrink-0" aria-hidden="true"></svg>
                    Marcar agotado
                  } @else {
                    <svg lucideCircleCheck class="size-5 shrink-0" aria-hidden="true"></svg>
                    Marcar disponible
                  }
                  <span class="sr-only"> · {{ fila.nombre }}</span>
                </button>
              }
            </li>
          }
        </ul>
      }
    } @else {
      <div aria-busy="true" data-testid="cargando-porciones" class="flex flex-col gap-4">
        <p class="sr-only">Cargando porciones del día</p>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-hidden="true">
          @for (n of [1, 2, 3]; track n) {
            <div class="shimmer h-24 rounded-2xl bg-esqueleto"></div>
          }
        </div>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
          @for (n of [1, 2, 3, 4]; track n) {
            <div class="shimmer h-44 rounded-2xl bg-esqueleto"></div>
          }
        </div>
      </div>
    }
  `,
})
export class PorcionesPage {
  private readonly http = inject(HttpClient);
  private readonly tiempoReal = inject(TiempoRealService);
  private readonly toast = inject(ToastService);

  protected readonly porciones = httpResource(() => RUTA_PORCIONES, { parse: leerPorciones });
  protected readonly platos = httpResource(() => RUTA_PLATOS_CARTA, { parse: leerPlatosCarta });
  protected readonly cambiando = signal<ReadonlySet<number>>(new Set());

  protected readonly error = computed<unknown>(() => this.porciones.error() ?? this.platos.error());
  protected readonly resumen = computed(() =>
    this.porciones.hasValue() ? this.porciones.value() : undefined,
  );
  protected readonly datos = computed(() => {
    if (!this.porciones.hasValue() || !this.platos.hasValue()) {
      return undefined;
    }
    const r = this.porciones.value();
    return {
      resumen: r,
      filas: combinarPorcionesYPlatos(r, this.platos.value()),
    };
  });

  constructor() {
    const recargar = (): void => this.recargar();
    const dejarEvento = this.tiempoReal.escuchar('/topic/cocina', () => recargar());
    const dejarResync = this.tiempoReal.alResincronizar(recargar);
    inject(DestroyRef).onDestroy(() => {
      dejarEvento();
      dejarResync();
    });
  }

  protected recargar(): void {
    this.porciones.reload();
    this.platos.reload();
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected async alternarDisponibilidad(fila: FilaPorciones): Promise<void> {
    if (this.cambiando().has(fila.productoId)) {
      return;
    }
    const nuevoDisponible = !fila.disponible;
    this.marcarCambiando(fila.productoId, true);
    try {
      await firstValueFrom(
        this.http.patch(rutaDisponibilidad(fila.productoId), { disponible: nuevoDisponible }),
      );
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(
        nuevoDisponible ? `${fila.nombre}: disponible` : `${fila.nombre}: marcado agotado`,
      );
    } catch (error) {
      vibrar(VIBRACION.error);
      this.toast.error(mensajeDeError(error));
    } finally {
      this.marcarCambiando(fila.productoId, false);
      this.platos.reload();
    }
  }

  private marcarCambiando(id: number, activo: boolean): void {
    this.cambiando.update((actual) => {
      const copia = new Set(actual);
      if (activo) {
        copia.add(id);
      } else {
        copia.delete(id);
      }
      return copia;
    });
  }
}
