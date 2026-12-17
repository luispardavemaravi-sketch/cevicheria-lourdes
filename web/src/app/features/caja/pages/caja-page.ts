import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  LucideRefreshCw,
  LucideSearch,
  LucideShoppingBag,
  LucideTrash2,
  LucideUtensils,
  LucideWallet,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../core/errores/mensajes';
import { recargaEnCola } from '../../../core/http/recarga';
import { TiempoRealService } from '../../../core/realtime/tiempo-real.service';
import { HoraServidor, minutosDesde } from '../../../core/tiempo/hora-servidor';
import { BadgeEstado } from '../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../shared/ui/estado-vacio/estado-vacio';
import { TecladoNumerico } from '../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../shared/util/formato-dinero';
import { coincideBusqueda } from '../../../shared/util/busqueda';
import { VIBRACION, vibrar } from '../../../shared/util/haptica';
import { CuadriculaAvisos } from '../../avisos/pages/cuadricula-avisos';
import {
  RUTA_APERTURA_CAJA,
  RUTA_CAJA_ACTUAL,
  RUTA_CUENTAS_ABIERTAS,
  agregarTeclaMonto,
  borrarTeclaMonto,
  esCajaCerradaHoy,
  esSinCajaAbierta,
  etiquetaCuenta,
  formatearHoraApertura,
  leerCajaActual,
  leerCuentasPorCobrar,
  montoNumerico,
  type CajaActual,
  type CierreCajaRealizado,
  type CuentaPorCobrar,
} from '../data-access/caja';
import {
  DialogoAnulacion,
  type ObjetivoAnulacion,
} from '../../mozo/cuenta/ui/dialogo-anulacion/dialogo-anulacion';
import { DialogoCierre } from '../ui/dialogo-cierre/dialogo-cierre';
import { DialogoCobro } from '../ui/dialogo-cobro/dialogo-cobro';
import { DialogoDetalleCuenta } from '../ui/dialogo-detalle-cuenta/dialogo-detalle-cuenta';

type FiltroTipoCuenta = 'TODAS' | 'MESA' | 'PARA_LLEVAR';

/**
 * F-15 / F-16: panel de Caja (ADMIN). Consulta GET /cajas/actual (B-03):
 *  - Con caja abierta: muestra el resumen del dia, la lista en vivo de cuentas ABIERTAS por cobrar
 *    (mesa y para llevar, HU-19) con dialogo de cobro en EFECTIVO o YAPE.
 *  - Sin caja abierta (404): muestra la apertura con teclado numerico para el sencillo inicial (HU-18).
 * Mantiene siempre visible la cuadricula de avisos de insumo en modo pedir (F-12, HU-28).
 */
@Component({
  selector: 'app-caja-page',
  imports: [
    BadgeEstado,
    Boton,
    EstadoVacio,
    CuadriculaAvisos,
    DialogoAnulacion,
    DialogoCierre,
    DialogoCobro,
    DialogoDetalleCuenta,
    TecladoNumerico,
    LucideRefreshCw,
    LucideSearch,
    LucideShoppingBag,
    LucideTrash2,
    LucideUtensils,
    LucideWallet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Caja</h1>
      <button appBoton type="button" variante="secundario" (click)="recargarTodo()">
        <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
        Actualizar
      </button>
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
    <div class="flex min-w-0 flex-col gap-5 lg:col-span-8">
    @if (cajaActual(); as actual) {
      <section
        aria-label="Caja abierta del día"
        class="flex flex-col gap-3 rounded-xl bg-superficie p-4 ring-1 ring-borde"
        data-testid="estado-caja-abierta"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-col gap-0.5">
            <h2 class="font-display text-lg font-bold text-texto sm:text-xl">Caja del {{ actual.fecha }}</h2>
            <p class="text-xs text-texto-suave cifras sm:text-sm">
              Abierta a las {{ hora(actual.abiertaEn) }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <app-badge-estado tono="libre">Abierta</app-badge-estado>
            <button appBoton type="button" variante="secundario" (click)="abrirCierre()">
              Cerrar caja
            </button>
          </div>
        </div>

        <dl class="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div class="col-span-2 flex flex-col gap-0.5 rounded-xl bg-superficie-alta px-3 py-2.5 sm:col-span-1 sm:p-3">
            <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Ventas del día</dt>
            <dd class="font-display text-xl font-bold text-texto cifras">
              {{ soles(actual.totalVentas) }}
            </dd>
            <dd class="text-xs text-texto-suave cifras">
              Efectivo {{ soles(actual.efectivo) }} · Yape {{ soles(actual.yape) }}
            </dd>
          </div>
          <div class="flex flex-col gap-0.5 rounded-xl bg-superficie-alta px-3 py-2.5 sm:p-3">
            <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Sencillo inicial</dt>
            <dd class="font-display text-lg font-bold text-texto cifras sm:text-xl">
              {{ soles(actual.montoInicial) }}
            </dd>
          </div>
          <div class="flex flex-col gap-0.5 rounded-xl bg-superficie-alta px-3 py-2.5 sm:p-3">
            <dt class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Efectivo esperado</dt>
            <dd class="font-display text-lg font-bold text-tinta-exito cifras sm:text-xl">
              {{ soles(actual.efectivoEsperado) }}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="t-por-cobrar" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="t-por-cobrar" class="font-display text-xl font-bold tracking-tight text-texto">
            Cuentas por cobrar
          </h2>
          @if (listaCuentas(); as lista) {
            <span class="text-texto-suave cifras" data-testid="resumen-por-cobrar">
              {{ lista.length === 1 ? '1 cuenta abierta' : lista.length + ' cuentas abiertas' }}
            </span>
          }
        </div>

        @if ((listaCuentas()?.length ?? 0) > 0) {
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center" data-testid="filtros-cuentas">
            <div role="group" aria-label="Tipo de cuenta" class="flex gap-1.5">
              @for (f of filtros; track f.valor) {
                <button
                  type="button"
                  class="press inline-flex min-h-toque items-center justify-center rounded-xl px-4 text-sm font-semibold ring-1"
                  [class]="
                    filtroTipo() === f.valor
                      ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
                      : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
                  "
                  [attr.aria-pressed]="filtroTipo() === f.valor"
                  (click)="filtroTipo.set(f.valor)"
                >
                  {{ f.texto }}
                </button>
              }
            </div>
            <label class="relative flex min-w-0 flex-1">
              <span class="sr-only">Buscar por mesa o cliente</span>
              <svg
                lucideSearch
                class="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-texto-suave"
                aria-hidden="true"
              ></svg>
              <input
                id="buscar-cuentas"
                name="buscar-cuentas"
                type="search"
                class="min-h-toque w-full rounded-xl bg-superficie pr-3 pl-10 text-texto ring-1 ring-borde-fuerte placeholder:text-texto-suave"
                placeholder="Buscar mesa o cliente"
                autocomplete="off"
                [value]="busqueda()"
                (input)="alBuscar($event)"
              />
            </label>
          </div>
        }

        @if (cuentas.error(); as errCuentas) {
          <div
            role="alert"
            class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
          >
            <p class="font-semibold text-tinta-peligro">{{ mensaje(errCuentas) }}</p>
            <button appBoton type="button" variante="secundario" (click)="cuentas.reload()">
              <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
              Reintentar
            </button>
          </div>
        } @else if (listaCuentas(); as lista) {
          @if (lista.length === 0) {
            <app-estado-vacio
              titulo="No hay cuentas por cobrar"
              descripcion="Cuando los mozos registren pedidos aparecerán aquí para cobrar."
            />
          } @else if (visibles().length === 0) {
            <app-estado-vacio
              titulo="Sin resultados"
              descripcion="Ninguna cuenta coincide con el filtro o la búsqueda."
            />
          } @else {
            <ul
              class="divide-y divide-borde overflow-hidden rounded-xl bg-superficie ring-1 ring-borde"
              data-testid="lista-cuentas-cobrar"
            >
              @for (c of visibles(); track c.id) {
                <li class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div class="flex min-w-0 flex-col gap-0.5">
                    <span class="inline-flex items-center gap-2 text-base font-bold text-texto sm:text-lg">
                      @if (c.tipo === 'MESA') {
                        <svg lucideUtensils class="size-4 shrink-0 text-enlace sm:size-5" aria-hidden="true"></svg>
                      } @else {
                        <svg lucideShoppingBag class="size-4 shrink-0 text-tinta-coral sm:size-5" aria-hidden="true"></svg>
                      }
                      <span class="truncate">{{ etiqueta(c) }}</span>
                    </span>
                    <span class="text-xs text-texto-suave cifras sm:text-sm">
                      Hace {{ minutos(c.abiertaEn) }} min
                    </span>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <span
                      class="rounded-lg bg-superficie-alta px-2.5 py-1 font-display text-lg font-bold text-texto cifras sm:text-xl"
                    >
                      {{ soles(c.total) }}
                    </span>
                    <button
                      appBoton
                      type="button"
                      variante="secundario"
                      [attr.aria-label]="'Detalle · ' + etiqueta(c)"
                      (click)="abrirDetalle(c)"
                    >
                      Detalle
                    </button>
                    <button
                      appBoton
                      type="button"
                      variante="peligro-suave"
                      [attr.aria-label]="'Anular · ' + etiqueta(c)"
                      (click)="abrirAnular(c)"
                    >
                      <svg lucideTrash2 class="size-5 shrink-0" aria-hidden="true"></svg>
                      <span class="sr-only sm:not-sr-only">Anular</span>
                    </button>
                    <button
                      appBoton
                      type="button"
                      variante="primario"
                      (click)="abrirCobro(c)"
                    >
                      Cobrar<span class="sr-only"> · {{ etiqueta(c) }}</span>
                    </button>
                  </div>
                </li>
              }
            </ul>
          }
        } @else {
          <div aria-busy="true" data-testid="cargando-cuentas">
            <p class="sr-only">Cargando cuentas por cobrar</p>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
              @for (n of [1, 2]; track n) {
                <div class="shimmer h-20 rounded-2xl bg-esqueleto"></div>
              }
            </div>
          </div>
        }
      </section>
    } @else if (sinCaja()) {
      @if (ultimoCierre(); as cierre) {
        <section
          aria-label="Caja cerrada hoy"
          class="flex flex-col gap-4 rounded-2xl bg-superficie p-5 shadow-tarjeta ring-1 ring-borde"
          data-testid="resumen-caja-cerrada"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-col gap-0.5">
              <h2 class="font-display text-xl font-bold text-texto">Caja del {{ cierre.fecha }}</h2>
              <p class="text-sm text-texto-suave cifras">
                Cerrada a las {{ hora(cierre.cerradaEn) }} · No se puede volver a abrir hoy (RN-11).
              </p>
            </div>
            <app-badge-estado [tono]="cierre.diferencia === 0 ? 'libre' : 'ocupada'">
              Cerrada
            </app-badge-estado>
          </div>

          <dl class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="flex flex-col gap-1 rounded-xl bg-superficie-alta p-3.5">
              <dt class="text-sm font-medium text-texto-suave">Total ventas</dt>
              <dd class="font-display text-2xl font-bold text-texto cifras">
                {{ soles(cierre.totalVentas) }}
              </dd>
              <dd class="text-sm text-texto-suave cifras">
                Efectivo {{ soles(cierre.efectivo) }} · Yape {{ soles(cierre.yape) }}
              </dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie-alta p-3.5">
              <dt class="text-sm font-medium text-texto-suave">Esperado vs. contado</dt>
              <dd class="font-display text-2xl font-bold text-texto cifras">
                {{ soles(cierre.efectivoContado) }}
              </dd>
              <dd class="text-sm text-texto-suave cifras">
                Esperado {{ soles(cierre.efectivoEsperado) }}
              </dd>
            </div>
            <div class="flex flex-col gap-1 rounded-xl bg-superficie-alta p-3.5">
              <dt class="text-sm font-medium text-texto-suave">Diferencia</dt>
              <dd
                class="font-display text-2xl font-bold cifras"
                [class]="cierre.diferencia === 0 ? 'text-tinta-exito' : 'text-tinta-atencion'"
              >
                {{ soles(cierre.diferencia) }}
              </dd>
              @if (cierre.observacion) {
                <dd class="text-sm text-texto-suave">{{ cierre.observacion }}</dd>
              }
            </div>
          </dl>
        </section>
      } @else {
        <section
          aria-label="Abrir caja del día"
          class="flex w-full max-w-xl flex-col gap-4 rounded-2xl bg-superficie p-5 shadow-tarjeta ring-1 ring-borde"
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
      }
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
    </div>

    <aside
      aria-label="Avisos a cocina"
      class="rounded-xl bg-superficie p-4 ring-1 ring-borde lg:sticky lg:top-4 lg:col-span-4"
    >
      <app-cuadricula-avisos />
    </aside>
    </div>

    <app-dialogo-detalle-cuenta
      [cuenta]="cuentaDetalle()"
      [(abierto)]="detalleAbierto"
      (cobrar)="cobrarDesdeDetalle($event)"
    />

    <app-dialogo-cobro
      [cuenta]="cuentaSeleccionada()"
      [(abierto)]="cobroAbierto"
      (cobrado)="alCobrar()"
    />

    <app-dialogo-cierre
      [caja]="cajaActual() ?? null"
      [(abierto)]="cierreAbierto"
      (cerrado)="alCerrar($event)"
      (irACobrar)="recargarTodo()"
    />

    <app-dialogo-anulacion
      [objetivo]="anulacionObjetivo()"
      [(abierto)]="anulacionAbierta"
      (anulado)="alAnularCuenta()"
    />
  `,
})
export class CajaPage {
  private readonly http = inject(HttpClient);
  private readonly horaServidor = inject(HoraServidor);
  private readonly toast = inject(ToastService);
  private readonly tiempoReal = inject(TiempoRealService);

  protected readonly caja = httpResource(() => RUTA_CAJA_ACTUAL, { parse: leerCajaActual });
  protected readonly cuentas = httpResource(
    () => (this.caja.hasValue() ? RUTA_CUENTAS_ABIERTAS : undefined),
    { parse: leerCuentasPorCobrar },
  );

  protected readonly filtros: readonly { valor: FiltroTipoCuenta; texto: string }[] = [
    { valor: 'TODAS', texto: 'Todas' },
    { valor: 'MESA', texto: 'Mesas' },
    { valor: 'PARA_LLEVAR', texto: 'Para llevar' },
  ];
  protected readonly filtroTipo = signal<FiltroTipoCuenta>('TODAS');
  protected readonly busqueda = signal('');
  protected readonly entrada = signal('');
  protected readonly abriendo = signal(false);
  protected readonly cerradaHoy = signal(false);
  protected readonly cuentaSeleccionada = signal<CuentaPorCobrar | null>(null);
  protected readonly cobroAbierto = signal(false);
  protected readonly cuentaDetalle = signal<CuentaPorCobrar | null>(null);
  protected readonly detalleAbierto = signal(false);
  protected readonly cierreAbierto = signal(false);
  protected readonly ultimoCierre = signal<CierreCajaRealizado | null>(null);
  protected readonly anulacionObjetivo = signal<ObjetivoAnulacion | null>(null);
  protected readonly anulacionAbierta = signal(false);

  protected readonly sinCaja = computed(
    () => !this.caja.hasValue() && esSinCajaAbierta(this.caja.error()),
  );
  protected readonly cajaActual = computed<CajaActual | undefined>(() =>
    this.caja.hasValue() ? this.caja.value() : undefined,
  );
  protected readonly listaCuentas = computed<CuentaPorCobrar[] | undefined>(() =>
    this.cuentas.hasValue() ? this.cuentas.value() : undefined,
  );
  /** Cuentas tras el filtro rapido (Todas / Mesas / Para llevar) y el buscador por mesa o cliente. */
  protected readonly visibles = computed<CuentaPorCobrar[]>(() => {
    const tipo = this.filtroTipo();
    const consulta = this.busqueda();
    return (this.listaCuentas() ?? []).filter(
      (c) =>
        (tipo === 'TODAS' || c.tipo === tipo) &&
        coincideBusqueda(consulta, etiquetaCuenta(c), c.cliente, c.mesa === null ? null : `mesa ${c.mesa}`),
    );
  });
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
    const recargarCuentas = recargaEnCola(this.cuentas);
    const refrescarCuentas = (): void => {
      if (this.caja.hasValue()) {
        recargarCuentas();
      }
    };
    const dejarMesas = this.tiempoReal.escuchar('/topic/mesas', refrescarCuentas);
    const dejarCocina = this.tiempoReal.escuchar('/topic/cocina', refrescarCuentas);
    const dejarResync = this.tiempoReal.alResincronizar(() => this.recargarTodo());
    inject(DestroyRef).onDestroy(() => {
      dejarMesas();
      dejarCocina();
      dejarResync();
    });
  }

  protected recargarTodo(): void {
    this.caja.reload();
    if (this.caja.hasValue()) {
      this.cuentas.reload();
    }
  }

  protected alBuscar(evento: Event): void {
    this.busqueda.set((evento.target as HTMLInputElement).value);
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

  protected abrirDetalle(c: CuentaPorCobrar): void {
    this.cuentaDetalle.set(c);
    this.detalleAbierto.set(true);
  }

  protected cobrarDesdeDetalle(c: CuentaPorCobrar): void {
    this.abrirCobro(c);
  }

  protected abrirCobro(c: CuentaPorCobrar): void {
    this.cuentaSeleccionada.set(c);
    this.cobroAbierto.set(true);
  }

  protected alCobrar(): void {
    this.recargarTodo();
  }

  protected abrirCierre(): void {
    this.cierreAbierto.set(true);
  }

  protected alCerrar(cierre: CierreCajaRealizado): void {
    this.ultimoCierre.set(cierre);
    this.caja.reload();
  }

  protected abrirAnular(c: CuentaPorCobrar): void {
    this.anulacionObjetivo.set({
      tipo: 'CUENTA',
      cuentaId: c.id,
      etiqueta: etiquetaCuenta(c),
      total: c.total,
    });
    this.anulacionAbierta.set(true);
  }

  protected alAnularCuenta(): void {
    this.recargarTodo();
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
      this.ultimoCierre.set(null);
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

  protected minutos(iso: string): number {
    return minutosDesde(iso, this.horaServidor.ahora());
  }

  protected etiqueta(c: CuentaPorCobrar): string {
    return etiquetaCuenta(c);
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }
}
