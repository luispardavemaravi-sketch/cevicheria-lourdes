import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { LucideRefreshCw, LucideShoppingBag } from '@lucide/angular';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { HoraServidor, minutosDesde } from '../../../../core/tiempo/hora-servidor';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { TarjetaMesa } from '../../ui/tarjeta-mesa/tarjeta-mesa';
import { leerMesas, RUTA_MESAS, type Mesa } from '../data-access/mesas';

const CASILLAS = Array.from({ length: 14 }, (_, i) => i + 1);

/**
 * F-07: mapa de las 14 mesas del mozo (HU-11). Primer toque del pedido en 3 toques (mesa -> platos -> Enviar).
 *
 * REST es la fuente de verdad: GET /mesas al entrar, al (re)conectar el tiempo real (alResincronizar) y con cada
 * MESA_ESTADO_CAMBIADO de /topic/mesas. El evento no se aplica a mano: trae el estado pero no el total ni la hora,
 * y son solo 14 filas. Los minutos usan la hora del servidor.
 */
@Component({
  selector: 'app-mapa-mesas-page',
  imports: [TarjetaMesa, EstadoVacio, Boton, LucideRefreshCw, LucideShoppingBag],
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
      <!-- HU-08: el pedido para llevar no ocupa mesa. -->
      <button appBoton type="button" variante="secundario" (click)="paraLlevar()">
        <svg lucideShoppingBag class="size-5 shrink-0" aria-hidden="true"></svg>
        Para llevar
      </button>
    </div>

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
          class="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7"
          aria-label="Mesas del local"
        >
          @for (mesa of lista; track mesa.numero; let i = $index) {
            <li>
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
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7" aria-hidden="true">
          @for (n of casillas; track n) {
            <div class="shimmer aspect-4/3 min-h-36 rounded-3xl bg-esqueleto"></div>
          }
        </div>
      </div>
    }
  `,
})
export class MapaMesasPage {
  private readonly router = inject(Router);
  private readonly hora = inject(HoraServidor);
  private readonly tiempoReal = inject(TiempoRealService);

  protected readonly casillas = CASILLAS;
  /** La cascada de entrada solo la primera vez: en cada recarga por un evento seria ruido. */
  protected primeraCarga = true;

  protected readonly mesas = httpResource(() => RUTA_MESAS, { parse: leerMesas });

  /** Durante una recarga se sigue mostrando el mapa anterior (sin parpadeo a skeleton). */
  protected readonly lista = computed<Mesa[] | undefined>(() =>
    this.mesas.hasValue() ? this.mesas.value() : undefined,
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
    const recargar = (): void => {
      this.primeraCarga = false;
      this.mesas.reload();
    };
    const dejarEvento = this.tiempoReal.escuchar('/topic/mesas', recargar);
    const dejarResync = this.tiempoReal.alResincronizar(recargar);
    inject(DestroyRef).onDestroy(() => {
      dejarEvento();
      dejarResync();
    });
  }

  protected minutos(mesa: Mesa): number | null {
    return mesa.abiertaEn === null ? null : minutosDesde(mesa.abiertaEn, this.hora.ahora());
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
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
}
