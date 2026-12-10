import { HttpClient } from '@angular/common/http';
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
  LucideCircleCheck,
  LucideShoppingBag,
  LucideTriangleAlert,
  LucideUtensils,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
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
  formatearFechaHoraCorta,
  formatearHoraApertura,
  leerCierreCaja,
  leerCuentasAbiertasDeError,
  montoNumerico,
  rutaCierreCaja,
  type CajaActual,
  type CierreCajaRealizado,
  type CuentaBloqueoCierre,
  type ErrorCuentasAbiertas,
} from '../../data-access/caja';

const MAX_OBSERVACION = 200;

/**
 * F-17: dialogo de cierre y arqueo de caja (POST /cajas/{id}/cierre, HU-21).
 * Muestra las ventas por metodo y el efectivo esperado calculados por el backend, permite ingresar el
 * efectivo contado con el teclado numerico y una observacion (obligatoria si difiere del esperado),
 * y lista las cuentas pendientes cuando el backend responde 409 CUENTAS_ABIERTAS (RN-11).
 */
@Component({
  selector: 'app-dialogo-cierre',
  imports: [
    Dialogo,
    Boton,
    TecladoNumerico,
    LucideCircleCheck,
    LucideShoppingBag,
    LucideTriangleAlert,
    LucideUtensils,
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
      @if (cierre(); as res) {
        <div
          class="flex flex-col gap-4 rounded-2xl p-5 ring-1"
          [class]="
            res.diferencia === 0
              ? 'bg-tinte-exito ring-trazo-exito'
              : 'bg-tinte-atencion ring-trazo-atencion'
          "
          data-testid="confirmacion-cierre"
        >
          <div
            class="flex items-center justify-between gap-2"
            [class]="res.diferencia === 0 ? 'text-tinta-exito' : 'text-tinta-atencion'"
          >
            <div class="flex items-center gap-2">
              @if (res.diferencia === 0) {
                <svg lucideCircleCheck class="size-6 shrink-0" aria-hidden="true"></svg>
              } @else {
                <svg lucideTriangleAlert class="size-6 shrink-0" aria-hidden="true"></svg>
              }
              <h3 class="font-display text-xl font-bold">Caja cerrada</h3>
            </div>
            <span class="rounded-full bg-superficie px-3 py-1 text-sm font-semibold text-texto ring-1 ring-borde">
              @if (res.diferencia === 0) {
                Cuadra exacto
              } @else if (res.diferencia < 0) {
                Faltante
              } @else {
                Sobrante
              }
            </span>
          </div>

          <dl class="flex flex-col gap-2 text-base">
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Sencillo inicial</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(res.montoInicial) }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Ventas Efectivo</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(res.efectivo) }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Ventas Yape</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(res.yape) }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Total ventas</dt>
              <dd class="font-bold text-texto cifras">{{ soles(res.totalVentas) }}</dd>
            </div>
            <div class="flex justify-between gap-2 border-t border-borde pt-2">
              <dt class="text-texto-suave">Efectivo esperado</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(res.efectivoEsperado) }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Efectivo contado</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(res.efectivoContado) }}</dd>
            </div>
            <div
              class="flex items-baseline justify-between gap-2 border-t border-borde pt-2"
              data-testid="diferencia-cierre"
            >
              <dt
                class="font-semibold"
                [class]="res.diferencia === 0 ? 'text-tinta-exito' : 'text-tinta-atencion'"
              >
                Diferencia
              </dt>
              <dd
                class="font-display text-2xl font-bold cifras"
                [class]="res.diferencia === 0 ? 'text-tinta-exito' : 'text-tinta-atencion'"
              >
                {{ soles(res.diferencia) }}
              </dd>
            </div>
            @if (res.observacion) {
              <div class="flex flex-col gap-0.5 border-t border-borde pt-2">
                <dt class="text-sm text-texto-suave">Observación</dt>
                <dd class="font-medium text-texto">{{ res.observacion }}</dd>
              </div>
            }
            <div class="flex justify-between gap-2 text-sm">
              <dt class="text-texto-suave">Hora de cierre</dt>
              <dd class="font-medium text-texto cifras">{{ hora(res.cerradaEn) }}</dd>
            </div>
          </dl>
        </div>
      } @else if (caja(); as actual) {
        <div class="flex flex-col gap-3">
          <dl
            class="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-xl bg-superficie-alta px-3.5 py-2.5 text-sm"
            data-testid="resumen-arqueo"
          >
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Inicial</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(actual.montoInicial) }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Efectivo</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(actual.efectivo) }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Yape</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(actual.yape) }}</dd>
            </div>
            <div class="flex justify-between gap-2">
              <dt class="text-texto-suave">Ventas</dt>
              <dd class="font-semibold text-texto cifras">{{ soles(actual.totalVentas) }}</dd>
            </div>
            <div class="col-span-2 mt-0.5 flex items-baseline justify-between border-t border-borde pt-1.5">
              <dt class="font-bold text-texto">Efectivo esperado</dt>
              <dd class="font-display text-xl font-bold text-tinta-exito cifras">
                {{ soles(actual.efectivoEsperado) }}
              </dd>
            </div>
          </dl>

          @if (cuentasAbiertas(); as bloqueo) {
            <div
              role="alert"
              class="flex flex-col gap-2.5 rounded-xl bg-tinte-peligro p-3.5 text-tinta-peligro ring-1 ring-trazo-peligro"
              data-testid="alerta-cuentas-abiertas"
            >
              <div class="flex items-start gap-2">
                <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
                <div class="flex min-w-0 flex-col gap-0.5">
                  <p class="font-bold">
                    Hay cuentas abiertas: cóbralas o anúlalas antes de cerrar
                  </p>
                  <p class="text-sm cifras">
                    {{
                      bloqueo.totalCuentas === 1
                        ? '1 cuenta pendiente'
                        : bloqueo.totalCuentas + ' cuentas pendientes'
                    }}
                  </p>
                </div>
              </div>

              @if (bloqueo.cuentas.length > 0) {
                <ul
                  class="flex max-h-36 flex-col gap-1.5 overflow-y-auto rounded-lg bg-superficie p-2 text-sm text-texto ring-1 ring-borde"
                  data-testid="lista-cuentas-bloqueo"
                >
                  @for (c of bloqueo.cuentas; track c.id) {
                    <li class="flex items-center justify-between gap-2 rounded-md px-2 py-1">
                      <span class="inline-flex min-w-0 items-center gap-1.5 font-semibold">
                        @if (c.tipo === 'MESA') {
                          <svg lucideUtensils class="size-4 shrink-0 text-enlace" aria-hidden="true"></svg>
                        } @else {
                          <svg lucideShoppingBag class="size-4 shrink-0 text-tinta-coral" aria-hidden="true"></svg>
                        }
                        <span class="truncate">{{ etiqueta(c) }}</span>
                      </span>
                      <span class="shrink-0 text-texto-suave cifras">
                        {{ fechaHora(c.creadaEn) }} ·
                        <strong class="text-texto">{{ soles(c.total) }}</strong>
                      </span>
                    </li>
                  }
                </ul>
              }

              @if (bloqueo.totalCuentas > bloqueo.cuentas.length) {
                <p class="text-sm">
                  Se muestran las {{ bloqueo.cuentas.length }} cuentas más antiguas.
                </p>
              }

              <button
                appBoton
                type="button"
                variante="secundario"
                (click)="irACobrarCuentas()"
              >
                Ir a cobrar cuentas
              </button>
            </div>
          } @else if (errorEnvio(); as errEnvio) {
            <div
              role="alert"
              class="rounded-xl bg-tinte-peligro p-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
              data-testid="error-cierre"
            >
              {{ errEnvio }}
            </div>
          }

          <div class="flex flex-col gap-2">
            <div
              class="flex items-center justify-between gap-2 rounded-xl bg-superficie-alta px-3.5 py-2 ring-1 ring-borde"
            >
              <div class="flex flex-col">
                <span class="text-sm font-medium text-texto-suave">Efectivo contado</span>
                <output
                  aria-live="polite"
                  class="font-display text-2xl font-bold text-texto cifras"
                  data-testid="display-contado"
                >
                  {{ displayContado() }}
                </output>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  appBoton
                  type="button"
                  variante="fantasma"
                  [deshabilitado]="cerrando()"
                  (click)="usarEsperado()"
                >
                  Esperado
                </button>
                @if (contadoTexto() !== '') {
                  <button
                    appBoton
                    type="button"
                    variante="fantasma"
                    [deshabilitado]="cerrando()"
                    (click)="limpiarContado()"
                  >
                    Limpiar
                  </button>
                }
              </div>
            </div>

            <app-teclado-numerico
              [conPunto]="true"
              [deshabilitado]="cerrando()"
              (digito)="agregarTecla($event)"
              (borrar)="borrarTecla()"
            />
          </div>

          @if (difiereDeEsperado()) {
            <p
              class="rounded-xl bg-tinte-atencion px-3 py-2 text-sm font-medium text-tinta-atencion ring-1 ring-trazo-atencion"
              data-testid="aviso-diferencia"
            >
              Lo contado difiere del efectivo esperado: explica el motivo en la observación.
            </p>
          }

          <div class="flex flex-col gap-1">
            <div class="flex items-baseline justify-between gap-2">
              <label for="cierre-observacion" class="text-sm font-medium text-texto-suave">
                @if (difiereDeEsperado()) {
                  Observación (obligatoria por diferencia)
                } @else {
                  Observación (opcional)
                }
              </label>
              <span class="text-sm text-texto-suave cifras">
                {{ observacion().length }}/{{ maxObservacion }}
              </span>
            </div>
            <textarea
              id="cierre-observacion"
              rows="2"
              [maxLength]="maxObservacion"
              placeholder="Ej. Faltaron monedas o sobró sencillo"
              class="w-full rounded-xl bg-superficie-alta px-3 py-2 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
              [attr.aria-required]="difiereDeEsperado()"
              [value]="observacion()"
              [disabled]="cerrando()"
              (input)="actualizarObservacion($event)"
            ></textarea>
          </div>
        </div>
      }

      <ng-container acciones>
        @if (cierre()) {
          <button appBoton type="button" variante="primario" (click)="abierto.set(false)">
            Listo
          </button>
        } @else {
          <button
            appBoton
            type="button"
            variante="secundario"
            [deshabilitado]="cerrando()"
            (click)="abierto.set(false)"
          >
            Cancelar
          </button>
          <button
            appBoton
            type="button"
            variante="exito"
            [cargando]="cerrando()"
            [deshabilitado]="!puedeCerrar()"
            (click)="confirmarCierre()"
          >
            <svg lucideCircleCheck class="size-5 shrink-0" aria-hidden="true"></svg>
            Confirmar cierre
          </button>
        }
      </ng-container>
    </app-dialogo>
  `,
})
export class DialogoCierre {
  readonly abierto = model(false);
  readonly caja = input<CajaActual | null>(null);
  readonly cerrado = output<CierreCajaRealizado>();
  readonly irACobrar = output<void>();

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  protected readonly maxObservacion = MAX_OBSERVACION;
  protected readonly contadoTexto = signal('');
  protected readonly observacion = signal('');
  protected readonly cerrando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);
  protected readonly cuentasAbiertas = signal<ErrorCuentasAbiertas | null>(null);
  protected readonly cierre = signal<CierreCajaRealizado | null>(null);

  protected readonly tituloDialogo = computed(() => {
    const c = this.caja();
    return c ? `Cerrar caja · ${c.fecha}` : 'Cerrar caja';
  });
  protected readonly descripcionDialogo = computed(() =>
    this.cierre() ? undefined : 'Cuenta el efectivo en caja y revisa el arqueo del día.',
  );
  protected readonly contadoNumerico = computed(() => montoNumerico(this.contadoTexto()));
  protected readonly displayContado = computed(() => {
    const t = this.contadoTexto();
    if (t === '') {
      return 'S/ —';
    }
    const n = montoNumerico(t);
    return t.endsWith('.') || /\.\d$/.test(t) ? `S/ ${t}` : formatearSoles(n ?? 0);
  });
  /** Comparacion exacta para mostrar aviso visual (sin operar dinero en el frontend). */
  protected readonly difiereDeEsperado = computed(() => {
    const c = this.caja();
    const contado = this.contadoNumerico();
    return c !== null && contado !== null && contado !== c.efectivoEsperado;
  });
  protected readonly puedeCerrar = computed(
    () => !this.cerrando() && this.caja() !== null && this.contadoNumerico() !== null,
  );

  constructor() {
    effect(() => {
      const estaAbierto = this.abierto();
      const c = this.caja();
      if (estaAbierto && c) {
        untracked(() => this.reiniciar());
      }
    });
  }

  private reiniciar(): void {
    this.contadoTexto.set('');
    this.observacion.set('');
    this.errorEnvio.set(null);
    this.cuentasAbiertas.set(null);
    this.cierre.set(null);
  }

  protected agregarTecla(t: string): void {
    this.errorEnvio.set(null);
    this.contadoTexto.update((a) => agregarTeclaMonto(a, t));
  }

  protected borrarTecla(): void {
    this.errorEnvio.set(null);
    this.contadoTexto.update((a) => borrarTeclaMonto(a));
  }

  protected limpiarContado(): void {
    this.errorEnvio.set(null);
    this.contadoTexto.set('');
  }

  protected usarEsperado(): void {
    const c = this.caja();
    if (!c) {
      return;
    }
    this.errorEnvio.set(null);
    this.contadoTexto.set(
      Number.isInteger(c.efectivoEsperado)
        ? String(c.efectivoEsperado)
        : c.efectivoEsperado.toFixed(2),
    );
  }

  protected actualizarObservacion(evento: Event): void {
    this.errorEnvio.set(null);
    const valor = (evento.target as HTMLTextAreaElement).value;
    this.observacion.set(valor.slice(0, MAX_OBSERVACION));
  }

  protected irACobrarCuentas(): void {
    this.irACobrar.emit();
    this.abierto.set(false);
  }

  protected async confirmarCierre(): Promise<void> {
    const c = this.caja();
    const efectivoContado = this.contadoNumerico();
    if (!c || efectivoContado === null || this.cerrando()) {
      return;
    }
    const obsLimpia = this.observacion().trim();
    const cuerpo =
      obsLimpia !== '' ? { efectivoContado, observacion: obsLimpia } : { efectivoContado };

    this.cerrando.set(true);
    this.errorEnvio.set(null);
    this.cuentasAbiertas.set(null);
    try {
      const crudo = await firstValueFrom(this.http.post(rutaCierreCaja(c.id), cuerpo));
      const realizado = leerCierreCaja(crudo);
      this.cierre.set(realizado);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito('Caja cerrada');
      this.cerrado.emit(realizado);
    } catch (error) {
      vibrar(VIBRACION.error);
      const bloqueo = leerCuentasAbiertasDeError(error);
      if (bloqueo) {
        this.cuentasAbiertas.set(bloqueo);
      } else {
        const texto = mensajeDeError(error);
        this.errorEnvio.set(texto);
        this.toast.error(texto);
      }
    } finally {
      this.cerrando.set(false);
    }
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected hora(iso: string): string {
    return formatearHoraApertura(iso);
  }

  protected fechaHora(iso: string): string {
    return formatearFechaHoraCorta(iso);
  }

  protected etiqueta(c: CuentaBloqueoCierre): string {
    return etiquetaCuenta(c);
  }
}
