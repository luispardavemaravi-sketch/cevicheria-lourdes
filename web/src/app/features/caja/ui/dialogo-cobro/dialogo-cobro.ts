import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import {
  LucideBanknote,
  LucideCircleCheck,
  LucideLayers,
  LucideQrCode,
  LucideRefreshCw,
  LucideSmartphone,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { AccionIdempotente, conAccion } from '../../../../core/http/idempotencia.interceptor';
import { leerCuenta, rutaCuenta, type Cuenta } from '../../../mozo/cuenta/data-access/cuenta';
import { DialogoPrecuenta } from '../../../mozo/cuenta/ui/dialogo-precuenta/dialogo-precuenta';
import { Boton } from '../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../shared/ui/dialogo/dialogo';
import { TecladoNumerico } from '../../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  agregarTeclaMonto,
  borrarTeclaMonto,
  etiquetaCuenta,
  leerCobroRealizado,
  montoNumerico,
  rutaPagos,
  type CobroRealizado,
  type CuentaPorCobrar,
  type MetodoPago,
} from '../../data-access/caja';

/**
 * F-16: modal de cobro de una cuenta ABIERTA (mesa o para llevar, HU-19).
 * Carga el detalle por REST (`GET /cuentas/{id}`), envia `POST /cuentas/{id}/pagos` (EFECTIVO o YAPE)
 * con `Idempotency-Key` automatico y muestra el vuelto calculado por el backend antes de cerrar.
 */
@Component({
  selector: 'app-dialogo-cobro',
  imports: [
    Dialogo,
    DialogoPrecuenta,
    Boton,
    TecladoNumerico,
    LucideBanknote,
    LucideCircleCheck,
    LucideLayers,
    LucideQrCode,
    LucideRefreshCw,
    LucideSmartphone,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      [titulo]="tituloDialogo()"
      [descripcion]="descripcionDialogo()"
      modo="hoja"
      [cerrarAlTocarFondo]="false"
      [(abierto)]="abierto"
    >
      @if (cobro(); as resultado) {
        <div
          class="flex flex-col gap-4 rounded-2xl bg-tinte-exito p-5 ring-1 ring-trazo-exito"
          data-testid="confirmacion-cobro"
        >
          <div class="flex items-center gap-2 text-tinta-exito">
            <svg lucideCircleCheck class="size-6 shrink-0" aria-hidden="true"></svg>
            <h3 class="font-display text-xl font-bold">Cobro registrado</h3>
          </div>

          <dl class="flex flex-col gap-2 text-base" data-testid="desglose-cobro">
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Método</dt>
              <dd class="font-semibold text-texto">
                {{
                  resultado.metodo === 'EFECTIVO'
                    ? 'Efectivo'
                    : resultado.metodo === 'YAPE'
                      ? 'Yape'
                      : 'Mixto (Efectivo + Yape)'
                }}
              </dd>
            </div>
            @if (resultado.pagos && resultado.pagos.length > 1) {
              @for (sub of resultado.pagos; track sub.id) {
                <div class="flex justify-between gap-2 text-sm">
                  <dt class="text-texto-suave">
                    {{ sub.metodo === 'EFECTIVO' ? 'Parte efectivo' : 'Parte Yape' }}
                  </dt>
                  <dd class="font-semibold text-texto cifras">{{ soles(sub.monto) }}</dd>
                </div>
              }
            }
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Total cobrado</dt>
              <dd class="font-bold text-texto cifras">{{ soles(resultado.total) }}</dd>
            </div>
            @if (
              (resultado.metodo === 'EFECTIVO' || resultado.metodo === 'MIXTO') &&
              resultado.recibido !== null
            ) {
              <div class="flex justify-between gap-2">
                <dt class="text-texto-suave">Recibido</dt>
                <dd class="font-semibold text-texto cifras">{{ soles(resultado.recibido) }}</dd>
              </div>
              <div
                class="mt-1 flex items-baseline justify-between gap-2 border-t border-borde pt-2"
                data-testid="vuelto-cobro"
              >
                <dt class="font-semibold text-tinta-exito">Vuelto</dt>
                <dd class="font-display text-3xl font-bold text-tinta-exito cifras">
                  {{ soles(resultado.vuelto ?? 0) }}
                </dd>
              </div>
            }
            @if (resultado.nroOperacion) {
              <div class="flex justify-between gap-2">
                <dt class="text-texto-suave">Nro. de operación</dt>
                <dd class="font-semibold text-texto cifras">{{ resultado.nroOperacion }}</dd>
              </div>
            }
          </dl>

          <p class="font-medium text-texto" data-testid="efecto-cobro">
            @if (resultado.mesa !== null) {
              Mesa {{ resultado.mesa }} liberada.
            } @else {
              Pedido enviado a cocina (para llevar).
            }
          </p>
        </div>
      } @else {
        <div class="flex flex-col gap-2.5">
          @if (detalle.error(); as err) {
            <div
              role="alert"
              class="flex flex-col items-start gap-2 rounded-xl bg-tinte-peligro p-3 text-tinta-peligro ring-1 ring-trazo-peligro"
            >
              <p class="font-semibold">{{ mensaje(err) }}</p>
              <button appBoton type="button" variante="secundario" (click)="detalle.reload()">
                <svg lucideRefreshCw class="size-4 shrink-0" aria-hidden="true"></svg>
                Reintentar
              </button>
            </div>
          } @else if (detalleCuenta(); as det) {
            <div
              class="flex max-h-24 flex-col gap-1 overflow-y-auto rounded-xl bg-superficie-alta px-3 py-2 text-sm"
              data-testid="detalle-cobro"
            >
              @for (pedido of det.pedidos; track pedido.id) {
                @for (item of pedido.items; track item.id) {
                  <div class="flex items-baseline justify-between gap-2">
                    <span class="min-w-0 font-medium text-texto">
                      {{ item.cantidad }}× {{ item.descripcion }}
                    </span>
                    <span class="shrink-0 font-semibold text-texto cifras">
                      {{ soles(item.importe) }}
                    </span>
                  </div>
                }
              }
              <div class="mt-1 flex items-baseline justify-between border-t border-borde pt-2">
                <span class="font-bold text-texto">Total a cobrar</span>
                <span
                  class="font-display text-2xl font-bold text-texto cifras"
                  data-testid="total-cobro"
                >
                  {{ soles(det.total) }}
                </span>
              </div>
            </div>
          } @else {
            <div aria-busy="true" class="shimmer h-28 rounded-xl bg-esqueleto">
              <p class="sr-only">Cargando detalle de la cuenta</p>
            </div>
          }

          @if (errorEnvio(); as errEnvio) {
            <div
              role="alert"
              class="rounded-xl bg-tinte-peligro p-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
              data-testid="error-cobro"
            >
              {{ errEnvio }}
            </div>
          }

          <fieldset class="flex flex-col gap-2">
            <legend class="text-sm font-semibold text-texto-suave">Método de pago</legend>
            <div class="grid grid-cols-3 gap-2">
              <button
                type="button"
                class="press flex min-h-toque items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold ring-1"
                [class]="
                  metodo() === 'EFECTIVO'
                    ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                    : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
                "
                [attr.aria-pressed]="metodo() === 'EFECTIVO'"
                [disabled]="cobrando()"
                (click)="elegirMetodo('EFECTIVO')"
              >
                <svg lucideBanknote class="size-5 shrink-0" aria-hidden="true"></svg>
                Efectivo
              </button>
              <button
                type="button"
                class="press flex min-h-toque items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold ring-1"
                [class]="
                  metodo() === 'YAPE'
                    ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                    : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
                "
                [attr.aria-pressed]="metodo() === 'YAPE'"
                [disabled]="cobrando()"
                (click)="elegirMetodo('YAPE')"
              >
                <svg lucideSmartphone class="size-5 shrink-0" aria-hidden="true"></svg>
                Yape
              </button>
              <button
                type="button"
                class="press flex min-h-toque items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold ring-1"
                [class]="
                  metodo() === 'MIXTO'
                    ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                    : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
                "
                [attr.aria-pressed]="metodo() === 'MIXTO'"
                [disabled]="cobrando()"
                (click)="elegirMetodo('MIXTO')"
              >
                <svg lucideLayers class="size-5 shrink-0" aria-hidden="true"></svg>
                Mixto
              </button>
            </div>
          </fieldset>

          @if (metodo() === 'EFECTIVO') {
            <div class="flex flex-col gap-2.5">
              <div
                class="flex items-center justify-between gap-2 rounded-xl bg-superficie-alta px-3.5 py-2 ring-1 ring-borde"
              >
                <div class="flex flex-col">
                  <span class="text-sm font-medium text-texto-suave">Efectivo recibido</span>
                  <output
                    aria-live="polite"
                    class="font-display text-2xl font-bold text-texto cifras"
                    data-testid="display-recibido"
                  >
                    {{ displayRecibido() }}
                  </output>
                </div>
                <div class="flex items-center gap-1.5">
                  @if (totalReferencia() > 0) {
                    <button
                      appBoton
                      type="button"
                      variante="fantasma"
                      [deshabilitado]="cobrando()"
                      (click)="usarMontoExacto()"
                    >
                      Exacto
                    </button>
                  }
                  @if (recibidoTexto() !== '') {
                    <button
                      appBoton
                      type="button"
                      variante="fantasma"
                      [deshabilitado]="cobrando()"
                      (click)="recibidoTexto.set('')"
                    >
                      Limpiar
                    </button>
                  }
                </div>
              </div>

              <app-teclado-numerico
                [conPunto]="true"
                [deshabilitado]="cobrando()"
                (digito)="agregarTecla($event)"
                (borrar)="borrarTecla()"
              />
            </div>
          } @else if (metodo() === 'MIXTO') {
            <div class="flex flex-col gap-2.5" data-testid="panel-cobro-mixto">
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <button
                  type="button"
                  class="press flex min-h-toque flex-col items-start rounded-xl px-3 py-2 text-left ring-1"
                  [class]="
                    campoMixtoActivo() === 'montoEfectivo'
                      ? 'bg-superficie ring-2 ring-accion'
                      : 'bg-superficie-alta ring-borde hover:bg-superficie'
                  "
                  [attr.aria-pressed]="campoMixtoActivo() === 'montoEfectivo'"
                  [disabled]="cobrando()"
                  data-testid="campo-mixto-efectivo"
                  (click)="campoMixtoActivo.set('montoEfectivo')"
                >
                  <span class="text-xs font-medium text-texto-suave">Monto en efectivo</span>
                  <span class="font-display text-lg font-bold text-texto cifras">
                    {{ displayMontoDe(montoEfectivoTexto()) }}
                  </span>
                </button>

                <div
                  class="flex items-center justify-between gap-1 rounded-xl px-3 py-2 ring-1"
                  [class]="
                    campoMixtoActivo() === 'recibido'
                      ? 'bg-superficie ring-2 ring-accion'
                      : 'bg-superficie-alta ring-borde'
                  "
                >
                  <button
                    type="button"
                    class="flex min-h-toque min-w-0 flex-1 flex-col items-start justify-center text-left"
                    [attr.aria-pressed]="campoMixtoActivo() === 'recibido'"
                    [disabled]="cobrando()"
                    data-testid="campo-mixto-recibido"
                    (click)="campoMixtoActivo.set('recibido')"
                  >
                    <span class="text-xs font-medium text-texto-suave">Efectivo recibido</span>
                    <span class="font-display text-lg font-bold text-texto cifras">
                      {{ displayMontoDe(recibidoTexto()) }}
                    </span>
                  </button>
                  @if (montoEfectivoTexto() !== '') {
                    <button
                      type="button"
                      class="press min-h-toque rounded-lg px-2 text-xs font-semibold text-enlace hover:bg-superficie-alta"
                      [disabled]="cobrando()"
                      (click)="usarExactoMixto()"
                    >
                      Exacto
                    </button>
                  }
                </div>

                <button
                  type="button"
                  class="press flex min-h-toque flex-col items-start rounded-xl px-3 py-2 text-left ring-1"
                  [class]="
                    campoMixtoActivo() === 'montoYape'
                      ? 'bg-superficie ring-2 ring-accion'
                      : 'bg-superficie-alta ring-borde hover:bg-superficie'
                  "
                  [attr.aria-pressed]="campoMixtoActivo() === 'montoYape'"
                  [disabled]="cobrando()"
                  data-testid="campo-mixto-yape"
                  (click)="campoMixtoActivo.set('montoYape')"
                >
                  <span class="text-xs font-medium text-texto-suave">Monto en Yape</span>
                  <span class="font-display text-lg font-bold text-texto cifras">
                    {{ displayMontoDe(montoYapeTexto()) }}
                  </span>
                </button>
              </div>

              <app-teclado-numerico
                [conPunto]="true"
                [deshabilitado]="cobrando()"
                (digito)="agregarTecla($event)"
                (borrar)="borrarTecla()"
              />

              <div class="flex flex-col gap-1">
                <label for="yape-operacion-mixto" class="text-sm font-medium text-texto-suave">
                  Nro. de operación Yape (opcional)
                </label>
                <input
                  id="yape-operacion-mixto"
                  type="text"
                  inputmode="numeric"
                  maxlength="20"
                  autocomplete="off"
                  placeholder="Ej. 12345678"
                  class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco cifras"
                  [value]="nroOperacion()"
                  [disabled]="cobrando()"
                  (input)="actualizarOperacion($event)"
                />
              </div>
            </div>
          } @else {
            <div class="flex flex-col gap-1.5">
              <label for="yape-operacion" class="text-sm font-medium text-texto-suave">
                Nro. de operación (opcional)
              </label>
              <input
                id="yape-operacion"
                type="text"
                inputmode="numeric"
                maxlength="20"
                autocomplete="off"
                placeholder="Ej. 12345678"
                class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-lg text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco cifras"
                [value]="nroOperacion()"
                [disabled]="cobrando()"
                (input)="actualizarOperacion($event)"
              />
            </div>
          }
        </div>
      }

      <ng-container acciones>
        @if (cobro()) {
          @if (detalleCuenta()) {
            <button
              appBoton
              type="button"
              variante="secundario"
              (click)="precuentaAbierta.set(true)"
            >
              <svg lucideQrCode class="size-5 shrink-0" aria-hidden="true"></svg>
              Imprimir / ver constancia
            </button>
          }
          <button appBoton type="button" variante="primario" (click)="abierto.set(false)">
            Listo
          </button>
        } @else {
          @if (detalleCuenta()) {
            <button
              appBoton
              type="button"
              variante="fantasma"
              [deshabilitado]="cobrando()"
              (click)="precuentaAbierta.set(true)"
            >
              <svg lucideQrCode class="size-5 shrink-0" aria-hidden="true"></svg>
              Precuenta / QR
            </button>
          }
          <button
            appBoton
            type="button"
            variante="secundario"
            [deshabilitado]="cobrando()"
            (click)="abierto.set(false)"
          >
            Cancelar
          </button>
          <button
            appBoton
            type="button"
            variante="exito"
            [cargando]="cobrando()"
            [deshabilitado]="!puedeCobrar()"
            (click)="confirmarCobro()"
          >
            <svg lucideCircleCheck class="size-5 shrink-0" aria-hidden="true"></svg>
            Confirmar cobro
          </button>
        }
      </ng-container>
    </app-dialogo>

    <app-dialogo-precuenta
      [cuenta]="detalleCuenta() ?? null"
      [pago]="cobro()"
      [(abierto)]="precuentaAbierta"
    />
  `,
})
export class DialogoCobro {
  readonly abierto = model(false);
  readonly cuenta = input<CuentaPorCobrar | null>(null);
  readonly cobrado = output<CobroRealizado>();

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private accionCobro = new AccionIdempotente();

  protected readonly detalle = httpResource(
    () => {
      const c = this.cuenta();
      return this.abierto() && c ? rutaCuenta(c.id) : undefined;
    },
    { parse: leerCuenta },
  );

  protected readonly metodo = signal<MetodoPago>('EFECTIVO');
  protected readonly recibidoTexto = signal('');
  protected readonly montoEfectivoTexto = signal('');
  protected readonly montoYapeTexto = signal('');
  protected readonly campoMixtoActivo = signal<'montoEfectivo' | 'recibido' | 'montoYape'>(
    'montoEfectivo',
  );
  protected readonly nroOperacion = signal('');
  protected readonly cobrando = signal(false);
  protected readonly precuentaAbierta = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);
  protected readonly cobro = signal<CobroRealizado | null>(null);

  protected readonly detalleCuenta = computed<Cuenta | undefined>(() =>
    this.detalle.hasValue() ? this.detalle.value() : undefined,
  );
  protected readonly totalReferencia = computed(
    () => this.detalleCuenta()?.total ?? this.cuenta()?.total ?? 0,
  );
  protected readonly tituloDialogo = computed(() => {
    const c = this.cuenta();
    return c ? `Cobrar · ${etiquetaCuenta(c)}` : 'Cobrar cuenta';
  });
  protected readonly descripcionDialogo = computed(() =>
    this.cobro() ? undefined : `Total ${this.soles(this.totalReferencia())}`,
  );
  protected readonly recibidoNumerico = computed(() => montoNumerico(this.recibidoTexto()));
  protected readonly montoEfectivoNumerico = computed(() =>
    montoNumerico(this.montoEfectivoTexto()),
  );
  protected readonly montoYapeNumerico = computed(() => montoNumerico(this.montoYapeTexto()));
  protected readonly displayRecibido = computed(() => this.displayMontoDe(this.recibidoTexto()));
  protected readonly puedeCobrar = computed(() => {
    if (this.cobrando() || !this.cuenta() || this.detalle.error()) {
      return false;
    }
    if (this.metodo() === 'EFECTIVO') {
      const recibido = this.recibidoNumerico();
      return recibido !== null && recibido > 0;
    }
    if (this.metodo() === 'MIXTO') {
      const ef = this.montoEfectivoNumerico();
      const ya = this.montoYapeNumerico();
      const rec = this.recibidoNumerico();
      return ef !== null && ef > 0 && ya !== null && ya > 0 && rec !== null && rec > 0;
    }
    return true;
  });

  constructor() {
    effect(() => {
      const estaAbierto = this.abierto();
      const c = this.cuenta();
      if (!estaAbierto) {
        untracked(() => this.precuentaAbierta.set(false));
      } else if (c) {
        untracked(() => this.reiniciar());
      }
    });
  }

  private reiniciar(): void {
    this.metodo.set('EFECTIVO');
    this.recibidoTexto.set('');
    this.montoEfectivoTexto.set('');
    this.montoYapeTexto.set('');
    this.campoMixtoActivo.set('montoEfectivo');
    this.nroOperacion.set('');
    this.errorEnvio.set(null);
    this.cobro.set(null);
    this.precuentaAbierta.set(false);
    this.accionCobro = new AccionIdempotente();
  }

  protected elegirMetodo(m: MetodoPago): void {
    this.metodo.set(m);
    this.errorEnvio.set(null);
  }

  protected displayMontoDe(t: string): string {
    if (t === '') {
      return 'S/ —';
    }
    const n = montoNumerico(t);
    return t.endsWith('.') || /\.\d$/.test(t) ? `S/ ${t}` : formatearSoles(n ?? 0);
  }

  protected agregarTecla(t: string): void {
    this.errorEnvio.set(null);
    if (this.metodo() === 'MIXTO') {
      this.actualizarCampoMixto((a) => agregarTeclaMonto(a, t));
      return;
    }
    this.recibidoTexto.update((a) => agregarTeclaMonto(a, t));
  }

  protected borrarTecla(): void {
    this.errorEnvio.set(null);
    if (this.metodo() === 'MIXTO') {
      this.actualizarCampoMixto((a) => borrarTeclaMonto(a));
      return;
    }
    this.recibidoTexto.update((a) => borrarTeclaMonto(a));
  }

  private actualizarCampoMixto(fn: (actual: string) => string): void {
    switch (this.campoMixtoActivo()) {
      case 'montoEfectivo':
        this.montoEfectivoTexto.update(fn);
        break;
      case 'recibido':
        this.recibidoTexto.update(fn);
        break;
      case 'montoYape':
        this.montoYapeTexto.update(fn);
        break;
    }
  }

  /** Copia el texto de montoEfectivo a recibido sin realizar aritmetica (CLAUDE.md, regla 3). */
  protected usarExactoMixto(): void {
    this.errorEnvio.set(null);
    this.recibidoTexto.set(this.montoEfectivoTexto());
  }

  protected usarMontoExacto(): void {
    this.errorEnvio.set(null);
    const total = this.totalReferencia();
    if (total > 0) {
      this.recibidoTexto.set(Number.isInteger(total) ? String(total) : total.toFixed(2));
    }
  }

  protected actualizarOperacion(evento: Event): void {
    this.errorEnvio.set(null);
    const valor = (evento.target as HTMLInputElement).value;
    this.nroOperacion.set(valor);
  }

  protected async confirmarCobro(): Promise<void> {
    const c = this.cuenta();
    if (!c || !this.puedeCobrar()) {
      return;
    }
    const metodo = this.metodo();
    const nro = this.nroOperacion().trim();
    const cuerpo =
      metodo === 'EFECTIVO'
        ? { metodo, recibido: this.recibidoNumerico() }
        : metodo === 'MIXTO'
          ? {
              metodo,
              montoEfectivo: this.montoEfectivoNumerico(),
              recibido: this.recibidoNumerico(),
              montoYape: this.montoYapeNumerico(),
              ...(nro !== '' ? { nroOperacion: nro } : {}),
            }
          : nro !== ''
            ? { metodo, nroOperacion: nro }
            : { metodo };

    this.cobrando.set(true);
    this.errorEnvio.set(null);
    try {
      const raw = await firstValueFrom(
        this.http.post(rutaPagos(c.id), cuerpo, { context: conAccion(this.accionCobro) }),
      );
      const realizado = leerCobroRealizado(raw);
      this.accionCobro = new AccionIdempotente();
      vibrar(VIBRACION.confirmacion);
      this.cobro.set(realizado);
      this.toast.exito(`${etiquetaCuenta(c)}: cobrado`);
      this.cobrado.emit(realizado);
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorEnvio.set(texto);
      this.toast.error(texto);
    } finally {
      this.cobrando.set(false);
    }
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }
}
