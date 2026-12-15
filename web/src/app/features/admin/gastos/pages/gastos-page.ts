import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LucideCheck, LucideClock, LucideTriangleAlert } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { AccionIdempotente, conAccion } from '../../../../core/http/idempotencia.interceptor';
import { HoraServidor, minutosDesde } from '../../../../core/tiempo/hora-servidor';
import { BadgeEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { TecladoNumerico } from '../../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  CATEGORIAS_GASTO_DIARIO,
  CATEGORIAS_GASTO_FIJO,
  MAX_NOTA_GASTO,
  RUTA_GASTOS,
  agregarTeclaGasto,
  borrarTeclaGasto,
  etiquetaCategoriaGasto,
  fechaOperativaLima,
  formatearDisplayEntradaGasto,
  leerGastoRegistrado,
  mesOperativoLima,
  montoPositivoGasto,
  textoFechaOperativaLima,
  textoMesOperativoLima,
  type CategoriaGasto,
  type GastoRegistrado,
  type OpcionCategoriaGasto,
  type RegistrarGastoPayload,
  type TipoGasto,
} from '../data-access/gastos';

/**
 * F-22: registro de gastos para ADMIN (`POST /gastos`, HU-22, HU-23).
 * Separa claramente Gasto diario (`PESCADO_MARISCOS`, `POTA`, `VERDURAS`, `ABARROTES`, `BEBIDAS`, `OTROS`)
 * y Gasto fijo mensual (`LOCAL`, `LUZ`, `AGUA`, `GAS`, `OTROS_FIJOS`), usa `TecladoNumerico` decimal,
 * `Idempotency-Key` automatico y muestra el periodo operativo en Lima desde `HoraServidor` (cero aritmetica).
 */
@Component({
  selector: 'app-gastos-page',
  imports: [
    BadgeEstado,
    Boton,
    EstadoVacio,
    TecladoNumerico,
    LucideCheck,
    LucideClock,
    LucideTriangleAlert,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-col gap-1">
      <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Gastos</h1>
      <p class="text-sm text-texto-suave" data-testid="periodo-gasto">
        @if (tipo() === 'DIARIO') {
          Día operativo en Lima:
          <span class="font-semibold text-texto">{{ textoFecha() }}</span>
          <span class="cifras">({{ fechaIso() }})</span>
        } @else {
          Mes operativo en Lima:
          <span class="font-semibold text-texto">{{ textoMes() }}</span>
          <span class="cifras">({{ mesIso() }})</span>
        }
      </p>
    </div>

    <div
      role="group"
      aria-label="Tipo de gasto"
      class="grid grid-cols-1 gap-2 sm:grid-cols-2"
      data-testid="selector-tipo-gasto"
    >
      <button
        type="button"
        class="press flex min-h-toque flex-col items-start justify-center rounded-2xl px-4 py-3 text-left ring-1"
        [class]="
          tipo() === 'DIARIO'
            ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
            : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
        "
        [attr.aria-pressed]="tipo() === 'DIARIO'"
        [disabled]="enviando()"
        (click)="elegirTipo('DIARIO')"
      >
        <span class="text-base font-bold">Gasto diario</span>
        <span
          class="text-sm"
          [class]="tipo() === 'DIARIO' ? 'text-sobre-accion' : 'text-texto-suave'"
        >
          Compras del mercado y operación de hoy ({{ fechaIso() }})
        </span>
      </button>

      <button
        type="button"
        class="press flex min-h-toque flex-col items-start justify-center rounded-2xl px-4 py-3 text-left ring-1"
        [class]="
          tipo() === 'FIJO'
            ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
            : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
        "
        [attr.aria-pressed]="tipo() === 'FIJO'"
        [disabled]="enviando()"
        (click)="elegirTipo('FIJO')"
      >
        <span class="text-base font-bold">Gasto fijo mensual</span>
        <span
          class="text-sm"
          [class]="tipo() === 'FIJO' ? 'text-sobre-accion' : 'text-texto-suave'"
        >
          Alquiler y servicios del mes ({{ mesIso() }})
        </span>
      </button>
    </div>

    @if (errorEnvio(); as errEnvio) {
      <div
        role="alert"
        class="flex items-start gap-2.5 rounded-2xl bg-tinte-peligro p-4 text-tinta-peligro ring-1 ring-trazo-peligro"
        data-testid="alerta-gastos"
      >
        <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
        <p class="font-semibold">{{ errEnvio }}</p>
      </div>
    }

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
      <section
        aria-labelledby="t-formulario-gasto"
        class="flex flex-col gap-4 rounded-2xl bg-superficie p-5 shadow-tarjeta ring-1 ring-borde"
      >
        <div class="flex items-center justify-between gap-2">
          <h2 id="t-formulario-gasto" class="font-display text-xl font-bold text-texto">
            {{ tipo() === 'DIARIO' ? 'Nuevo gasto diario' : 'Nuevo gasto fijo del mes' }}
          </h2>
          <app-badge-estado [tono]="tipo() === 'DIARIO' ? 'libre' : 'listo'">
            {{ tipo() === 'DIARIO' ? 'Diario' : 'Fijo mensual' }}
          </app-badge-estado>
        </div>

        <fieldset class="flex flex-col gap-2">
          <legend class="text-sm font-semibold text-texto">Categoría</legend>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="categorias-gasto">
            @for (op of categoriasActuales(); track op.valor) {
              <button
                type="button"
                class="press flex min-h-toque flex-col items-start justify-center rounded-xl px-3 py-2.5 text-left ring-1"
                [class]="
                  categoria() === op.valor
                    ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                    : 'bg-superficie-alta text-texto ring-borde hover:ring-enlace'
                "
                [attr.aria-pressed]="categoria() === op.valor"
                [disabled]="enviando()"
                (click)="elegirCategoria(op.valor)"
              >
                <span class="text-sm font-bold leading-tight">{{ op.etiqueta }}</span>
                <span
                  class="mt-0.5 text-xs leading-snug"
                  [class]="categoria() === op.valor ? 'text-sobre-accion' : 'text-texto-suave'"
                >
                  {{ op.detalle }}
                </span>
              </button>
            }
          </div>
        </fieldset>

        <div class="flex flex-col gap-1">
          <label for="gasto-nota" class="text-sm font-semibold text-texto">
            Nota o detalle (opcional)
          </label>
          <input
            id="gasto-nota"
            type="text"
            [maxLength]="maxNota"
            autocomplete="off"
            [placeholder]="
              tipo() === 'DIARIO'
                ? 'Ej. Lenguado y corvina del terminal'
                : 'Ej. Recibo de luz del local'
            "
            class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
            [value]="nota()"
            [disabled]="enviando()"
            (input)="actualizarNota($event)"
          />
        </div>

        <div class="mx-auto flex w-full max-w-teclado flex-col gap-4">
          <div
            class="flex min-h-18 items-center justify-between gap-3 rounded-2xl bg-superficie-alta px-4 py-3 ring-1 ring-borde"
          >
            <div class="flex flex-col">
              <span class="text-sm font-medium text-texto-suave">Monto del gasto</span>
              <span
                class="font-display text-3xl font-bold text-texto cifras"
                data-testid="monto-gasto-display"
              >
                {{ displayMonto() }}
              </span>
            </div>
            @if (entrada() !== '') {
              <button
                appBoton
                type="button"
                variante="fantasma"
                [deshabilitado]="enviando()"
                (click)="limpiarMonto()"
              >
                Limpiar
              </button>
            }
          </div>

          @if (entrada() !== '' && montoValido() === null) {
            <p class="text-sm font-medium text-tinta-peligro" data-testid="aviso-monto-invalido">
              Ingresa un monto mayor que S/ 0.00.
            </p>
          }

          <app-teclado-numerico
            [conPunto]="true"
            [deshabilitado]="enviando()"
            (digito)="alDigito($event)"
            (borrar)="alBorrar()"
          />

          <button
            appBoton
            type="button"
            variante="primario"
            tamano="grande"
            [cargando]="enviando()"
            [deshabilitado]="!puedeRegistrar()"
            (click)="registrar()"
          >
            <svg lucideCheck class="size-5 shrink-0" aria-hidden="true"></svg>
            {{ tipo() === 'DIARIO' ? 'Registrar gasto diario' : 'Registrar gasto fijo' }}
          </button>
        </div>
      </section>

      <section
        aria-labelledby="t-recientes-gasto"
        class="flex flex-col gap-3 rounded-2xl bg-superficie p-5 shadow-tarjeta ring-1 ring-borde"
      >
        <div class="flex items-center justify-between gap-2">
          <h2 id="t-recientes-gasto" class="font-display text-xl font-bold text-texto">
            Registrados en esta sesión
          </h2>
          <span class="text-sm font-semibold text-texto-suave cifras">
            {{ recientes().length }}
          </span>
        </div>

        @if (recientes().length === 0) {
          <app-estado-vacio
            titulo="Sin gastos registrados ahora"
            descripcion="Cada gasto guardado aparecerá aquí con la confirmación del servidor."
          />
        } @else {
          <ul class="flex flex-col gap-2.5" data-testid="gastos-recientes">
            @for (g of recientes(); track g.id) {
              <li
                class="flex items-start justify-between gap-3 rounded-2xl bg-superficie-alta p-3.5 ring-1 ring-borde"
                [attr.data-testid]="'gasto-' + g.id"
              >
                <div class="flex min-w-0 flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-bold text-texto">{{ etiquetaDe(g.categoria) }}</span>
                    <app-badge-estado [tono]="g.tipo === 'DIARIO' ? 'libre' : 'listo'">
                      {{ g.tipo === 'DIARIO' ? 'Diario' : 'Fijo' }}
                    </app-badge-estado>
                  </div>
                  @if (g.nota) {
                    <p class="text-sm text-texto">{{ g.nota }}</p>
                  }
                  <p class="inline-flex items-center gap-1 text-xs text-texto-suave cifras">
                    <svg lucideClock class="size-3.5 shrink-0" aria-hidden="true"></svg>
                    <span>
                      {{ g.tipo === 'DIARIO' ? g.fecha : 'Mes ' + g.mes }} · Hace
                      {{ minutos(g.registradoEn) }} min
                    </span>
                  </p>
                </div>

                <span class="shrink-0 font-display text-xl font-bold text-texto cifras">
                  {{ soles(g.monto) }}
                </span>
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `,
})
export class GastosPage {
  private readonly http = inject(HttpClient);
  private readonly horaServidor = inject(HoraServidor);
  private readonly toast = inject(ToastService);

  private accionEnvio = new AccionIdempotente();

  protected readonly maxNota = MAX_NOTA_GASTO;
  protected readonly tipo = signal<TipoGasto>('DIARIO');
  protected readonly categoria = signal<CategoriaGasto>('PESCADO_MARISCOS');
  protected readonly entrada = signal('');
  protected readonly nota = signal('');
  protected readonly enviando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);
  protected readonly recientes = signal<readonly GastoRegistrado[]>([]);

  protected readonly categoriasActuales = computed<readonly OpcionCategoriaGasto[]>(() =>
    this.tipo() === 'DIARIO' ? CATEGORIAS_GASTO_DIARIO : CATEGORIAS_GASTO_FIJO,
  );
  protected readonly fechaIso = computed(() => fechaOperativaLima(this.horaServidor.ahora()));
  protected readonly mesIso = computed(() => mesOperativoLima(this.horaServidor.ahora()));
  protected readonly textoFecha = computed(() =>
    textoFechaOperativaLima(this.horaServidor.ahora()),
  );
  protected readonly textoMes = computed(() => textoMesOperativoLima(this.horaServidor.ahora()));

  protected readonly montoValido = computed(() => montoPositivoGasto(this.entrada()));
  protected readonly displayMonto = computed(() => formatearDisplayEntradaGasto(this.entrada()));
  protected readonly puedeRegistrar = computed(
    () => !this.enviando() && this.montoValido() !== null,
  );

  protected elegirTipo(nuevoTipo: TipoGasto): void {
    if (this.tipo() === nuevoTipo) {
      return;
    }
    this.errorEnvio.set(null);
    this.tipo.set(nuevoTipo);
    this.categoria.set(nuevoTipo === 'DIARIO' ? 'PESCADO_MARISCOS' : 'LOCAL');
  }

  protected elegirCategoria(cat: CategoriaGasto): void {
    this.errorEnvio.set(null);
    this.categoria.set(cat);
  }

  protected actualizarNota(evento: Event): void {
    this.errorEnvio.set(null);
    this.nota.set((evento.target as HTMLInputElement).value.slice(0, this.maxNota));
  }

  protected alDigito(tecla: string): void {
    this.errorEnvio.set(null);
    this.entrada.update((actual) => agregarTeclaGasto(actual, tecla));
  }

  protected alBorrar(): void {
    this.errorEnvio.set(null);
    this.entrada.update((actual) => borrarTeclaGasto(actual));
  }

  protected limpiarMonto(): void {
    this.errorEnvio.set(null);
    this.entrada.set('');
  }

  protected etiquetaDe(categoria: CategoriaGasto): string {
    return etiquetaCategoriaGasto(categoria);
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected minutos(iso: string): number {
    return minutosDesde(iso, this.horaServidor.ahora());
  }

  protected async registrar(): Promise<void> {
    const monto = this.montoValido();
    if (monto === null || this.enviando()) {
      return;
    }
    const notaLimpia = this.nota().trim().replace(/\s+/g, ' ');
    const cuerpo: RegistrarGastoPayload = {
      categoria: this.categoria(),
      monto,
      ...(notaLimpia ? { nota: notaLimpia } : {}),
    };

    this.enviando.set(true);
    this.errorEnvio.set(null);
    try {
      const crudo = await firstValueFrom(
        this.http.post(RUTA_GASTOS, cuerpo, { context: conAccion(this.accionEnvio) }),
      );
      const registrado = leerGastoRegistrado(crudo);
      this.accionEnvio = new AccionIdempotente();
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(
        `${etiquetaCategoriaGasto(registrado.categoria)}: ${formatearSoles(registrado.monto)} registrado`,
      );
      this.recientes.update((previos) => [registrado, ...previos]);
      this.entrada.set('');
      this.nota.set('');
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorEnvio.set(texto);
      this.toast.error(texto);
    } finally {
      this.enviando.set(false);
    }
  }
}
