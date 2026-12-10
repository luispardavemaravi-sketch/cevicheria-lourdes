import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { LucideRefreshCw, LucideWallet } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../core/errores/mensajes';
import { TiempoRealService } from '../../../core/realtime/tiempo-real.service';
import { BadgeEstado } from '../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../shared/ui/boton/boton';
import { TecladoNumerico } from '../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../shared/util/formato-dinero';
import { VIBRACION, vibrar } from '../../../shared/util/haptica';
import { CuadriculaAvisos } from '../../avisos/pages/cuadricula-avisos';
import {
  RUTA_APERTURA_CAJA,
  RUTA_CAJA_ACTUAL,
  agregarTeclaMonto,
  borrarTeclaMonto,
  esCajaCerradaHoy,
  esSinCajaAbierta,
  formatearHoraApertura,
  leerCajaActual,
  montoNumerico,
  type CajaActual,
} from '../data-access/caja';

/**
 * F-15: panel de Caja (ADMIN). Consulta GET /cajas/actual (B-03):
 *  - Con caja abierta: muestra el resumen del dia operativo (sencillo inicial, ventas por metodo, efectivo
 *    esperado y hora de apertura). F-16 y F-17 acoplaran cobros y cierre aqui.
 *  - Sin caja abierta (404): muestra la apertura con teclado numerico para el sencillo inicial (HU-18).
 * Mantiene siempre visible la cuadricula de avisos de insumo en modo pedir (F-12, HU-28).
 */
@Component({
  selector: 'app-caja-page',
  imports: [
    BadgeEstado,
    Boton,
    CuadriculaAvisos,
    TecladoNumerico,
    LucideRefreshCw,
    LucideWallet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-6' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Caja</h1>
      <button appBoton type="button" variante="secundario" (click)="caja.reload()">
        <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
        Actualizar
      </button>
    </div>

    @if (cajaActual(); as actual) {
      <section
        aria-label="Caja abierta del día"
        class="flex flex-col gap-4 rounded-2xl bg-superficie p-5 shadow-tarjeta ring-1 ring-borde"
        data-testid="estado-caja-abierta"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-col gap-0.5">
            <h2 class="font-display text-xl font-bold text-texto">Caja del {{ actual.fecha }}</h2>
            <p class="text-sm text-texto-suave cifras">
              Abierta a las {{ hora(actual.abiertaEn) }}
            </p>
          </div>
          <app-badge-estado tono="libre">Abierta</app-badge-estado>
        </div>

        <dl class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="flex flex-col gap-1 rounded-xl bg-superficie-alta p-3.5">
            <dt class="text-sm font-medium text-texto-suave">Sencillo inicial</dt>
            <dd class="font-display text-2xl font-bold text-texto cifras">
              {{ soles(actual.montoInicial) }}
            </dd>
          </div>
          <div class="flex flex-col gap-1 rounded-xl bg-superficie-alta p-3.5">
            <dt class="text-sm font-medium text-texto-suave">Ventas del día</dt>
            <dd class="font-display text-2xl font-bold text-texto cifras">
              {{ soles(actual.totalVentas) }}
            </dd>
            <dd class="text-sm text-texto-suave cifras">
              Efectivo {{ soles(actual.efectivo) }} · Yape {{ soles(actual.yape) }}
            </dd>
          </div>
          <div class="flex flex-col gap-1 rounded-xl bg-superficie-alta p-3.5">
            <dt class="text-sm font-medium text-texto-suave">Efectivo esperado</dt>
            <dd class="font-display text-2xl font-bold text-tinta-exito cifras">
              {{ soles(actual.efectivoEsperado) }}
            </dd>
          </div>
        </dl>
      </section>
    } @else if (sinCaja()) {
      <section
        aria-label="Abrir caja del día"
        class="flex flex-col gap-4 rounded-2xl bg-superficie p-5 shadow-tarjeta ring-1 ring-borde"
        data-testid="apertura-caja"
      >
        <div class="flex flex-col gap-1">
          <h2 class="font-display text-xl font-bold text-texto">Abrir caja del día</h2>
          <p class="text-texto-suave">
            Ingresa el sencillo inicial de hoy (puede ser S/ 0.00) para habilitar los cobros.
          </p>
        </div>

        @if (cerradaHoy()) {
          <div
            role="alert"
            class="rounded-xl bg-tinte-peligro p-3.5 font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
            data-testid="aviso-caja-cerrada"
          >
            La caja de hoy ya se cerró y no se puede volver a abrir (RN-11).
          </div>
        }

        <div class="mx-auto flex w-full max-w-teclado flex-col gap-4">
          <div
            class="flex min-h-18 items-center justify-between gap-3 rounded-2xl bg-superficie-alta px-4 py-3 ring-1 ring-borde"
          >
            <div class="flex flex-col">
              <span class="text-sm font-medium text-texto-suave">Sencillo inicial</span>
              <output
                aria-live="polite"
                class="font-display text-3xl font-bold text-texto cifras"
                data-testid="display-sencillo"
              >
                {{ displayMonto() }}
              </output>
            </div>
            @if (entrada() !== '') {
              <button
                appBoton
                type="button"
                variante="fantasma"
                [deshabilitado]="abriendo()"
                (click)="limpiar()"
              >
                Limpiar
              </button>
            }
          </div>

          <app-teclado-numerico
            [conPunto]="true"
            [deshabilitado]="abriendo()"
            (digito)="agregar($event)"
            (borrar)="borrar()"
          />

          <button
            appBoton
            type="button"
            variante="primario"
            tamano="grande"
            [cargando]="abriendo()"
            [deshabilitado]="montoValido() === null"
            (click)="abrirCaja()"
          >
            <svg lucideWallet class="size-5 shrink-0" aria-hidden="true"></svg>
            Abrir caja
          </button>
        </div>
      </section>
    } @else if (errorReal(); as err) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(err) }}</p>
        <button appBoton type="button" variante="secundario" (click)="caja.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else {
      <div aria-busy="true" data-testid="cargando-caja">
        <p class="sr-only">Cargando estado de caja</p>
        <div class="shimmer h-52 rounded-2xl bg-esqueleto" aria-hidden="true"></div>
      </div>
    }

    <app-cuadricula-avisos />
  `,
})
export class CajaPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly tiempoReal = inject(TiempoRealService);

  protected readonly caja = httpResource(() => RUTA_CAJA_ACTUAL, { parse: leerCajaActual });
  protected readonly entrada = signal('');
  protected readonly abriendo = signal(false);
  protected readonly cerradaHoy = signal(false);

  protected readonly sinCaja = computed(() => !this.caja.hasValue() && esSinCajaAbierta(this.caja.error()));
  protected readonly cajaActual = computed<CajaActual | undefined>(() =>
    this.caja.hasValue() ? this.caja.value() : undefined,
  );
  protected readonly errorReal = computed<unknown>(() => {
    const err = this.caja.error();
    return err && !esSinCajaAbierta(err) ? err : undefined;
  });
  protected readonly montoValido = computed(() => montoNumerico(this.entrada()));
  protected readonly displayMonto = computed(() => {
    const t = this.entrada();
    if (t === '') {
      return 'S/ —';
    }
    const n = montoNumerico(t);
    return t.endsWith('.') || /\.\d$/.test(t) ? `S/ ${t}` : formatearSoles(n ?? 0);
  });

  constructor() {
    const dejarResync = this.tiempoReal.alResincronizar(() => this.caja.reload());
    inject(DestroyRef).onDestroy(() => dejarResync());
  }

  protected agregar(tecla: string): void {
    this.entrada.update((actual) => agregarTeclaMonto(actual, tecla));
  }

  protected borrar(): void {
    this.entrada.update((actual) => borrarTeclaMonto(actual));
  }

  protected limpiar(): void {
    this.entrada.set('');
  }

  protected async abrirCaja(): Promise<void> {
    const montoInicial = this.montoValido();
    if (montoInicial === null || this.abriendo()) {
      return;
    }
    this.abriendo.set(true);
    try {
      await firstValueFrom(this.http.post(RUTA_APERTURA_CAJA, { montoInicial }));
      vibrar(VIBRACION.confirmacion);
      this.toast.exito('Caja abierta');
      this.entrada.set('');
      this.cerradaHoy.set(false);
    } catch (error) {
      vibrar(VIBRACION.error);
      if (esCajaCerradaHoy(error)) {
        this.cerradaHoy.set(true);
      }
      this.toast.error(mensajeDeError(error));
    } finally {
      this.abriendo.set(false);
      this.caja.reload();
    }
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected hora(iso: string): string {
    return formatearHoraApertura(iso);
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }
}
