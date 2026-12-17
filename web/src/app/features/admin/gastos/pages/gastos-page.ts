import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  LucideCheck,
  LucideClock,
  LucideRefreshCw,
  LucideTrash2,
  LucideTriangleAlert,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { AccionIdempotente, conAccion } from '../../../../core/http/idempotencia.interceptor';
import { HoraServidor, minutosDesde } from '../../../../core/tiempo/hora-servidor';
import { BadgeEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../shared/ui/dialogo/dialogo';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { TecladoNumerico } from '../../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  CATEGORIAS_GASTO_DIARIO,
  CATEGORIAS_GASTO_FIJO,
  MAX_MOTIVO_ANULACION_GASTO,
  MAX_NOTA_GASTO,
  RUTA_GASTOS,
  agregarTeclaGasto,
  borrarTeclaGasto,
  etiquetaCategoriaGasto,
  fechaOperativaLima,
  formatearDisplayEntradaGasto,
  leerGastoRegistrado,
  leerPaginaGastos,
  mesOperativoLima,
  montoPositivoGasto,
  rutaAnularGasto,
  rutaListarGastos,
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
    Dialogo,
    EstadoVacio,
    TecladoNumerico,
    LucideCheck,
    LucideClock,
    LucideRefreshCw,
    LucideTrash2,
    LucideTriangleAlert,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-col gap-1">
      <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Gastos</h1>
      <p class="flex flex-wrap items-baseline gap-x-1.5 text-sm text-texto-suave" data-testid="periodo-gasto">
        @if (tipo() === 'DIARIO') {
          <span>Día operativo en Lima:</span>
          <span class="font-semibold text-texto">{{ textoFecha() }}</span>
          <span class="cifras">({{ fechaIso() }})</span>
        } @else {
          <span>Mes operativo en Lima:</span>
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
        class="press flex min-h-toque flex-col items-start justify-center rounded-xl px-4 py-3 text-left ring-1"
        [class]="
          tipo() === 'DIARIO'
            ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
            : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
        "
        [attr.aria-pressed]="tipo() === 'DIARIO'"
        [disabled]="enviando()"
        (click)="elegirTipo('DIARIO')"
      >
        <span class="text-base font-bold text-texto">Gasto diario</span>
        <span class="text-sm text-texto-suave">
          Compras del mercado y operación de hoy ({{ fechaIso() }})
        </span>
      </button>

      <button
        type="button"
        class="press flex min-h-toque flex-col items-start justify-center rounded-xl px-4 py-3 text-left ring-1"
        [class]="
          tipo() === 'FIJO'
            ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
            : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
        "
        [attr.aria-pressed]="tipo() === 'FIJO'"
        [disabled]="enviando()"
        (click)="elegirTipo('FIJO')"
      >
        <span class="text-base font-bold text-texto">Gasto fijo mensual</span>
        <span class="text-sm text-texto-suave">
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

    <div class="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:items-start">
      <section
        aria-labelledby="t-formulario-gasto"
        class="flex flex-col gap-4 rounded-xl bg-superficie p-5 ring-1 ring-borde xl:col-span-7"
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
                    ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
                    : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
                "
                [attr.aria-pressed]="categoria() === op.valor"
                [disabled]="enviando()"
                (click)="elegirCategoria(op.valor)"
              >
                <span class="text-sm font-bold leading-tight text-texto">{{ op.etiqueta }}</span>
                <span class="mt-0.5 text-xs leading-snug text-texto-suave">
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
        aria-labelledby="t-historial-gastos"
        class="flex flex-col gap-3 rounded-xl bg-superficie p-5 ring-1 ring-borde xl:col-span-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="t-historial-gastos" class="font-display text-xl font-bold text-texto">
            Historial de gastos
          </h2>
          <button
            appBoton
            type="button"
            variante="secundario"
            (click)="historialRes.reload()"
          >
            <svg lucideRefreshCw class="size-4 shrink-0" aria-hidden="true"></svg>
            Actualizar
          </button>
        </div>

        <div class="flex flex-col gap-2" data-testid="filtros-historial-gastos">
          <div class="flex flex-wrap items-end gap-2">
            <div class="flex flex-col gap-1">
              <label for="historial-gastos-mes" class="text-xs font-semibold text-texto-suave">
                Mes
              </label>
              <input
                id="historial-gastos-mes"
                type="month"
                class="min-h-toque rounded-xl bg-superficie-alta px-3 text-sm text-texto ring-1 ring-borde-fuerte cifras"
                data-testid="input-historial-mes"
                [value]="mesHistorial()"
                (change)="cambiarMesHistorial($event)"
              />
            </div>
            <div role="group" aria-label="Filtrar gastos por tipo" class="flex gap-1">
              @for (op of filtrosTipo; track op.valor) {
                <button
                  type="button"
                  class="press inline-flex min-h-toque items-center rounded-xl px-3 text-sm font-semibold ring-1"
                  [class]="
                    filtroTipo() === op.valor
                      ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
                      : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
                  "
                  [attr.aria-pressed]="filtroTipo() === op.valor"
                  (click)="filtroTipo.set(op.valor)"
                >
                  {{ op.etiqueta }}
                </button>
              }
            </div>
          </div>

          <label
            class="press inline-flex min-h-toque cursor-pointer items-center gap-2.5 self-start rounded-xl bg-superficie-alta px-3.5 text-sm font-medium text-texto ring-1 ring-borde hover:ring-enlace"
          >
            <input
              type="checkbox"
              class="size-5 rounded border-borde-fuerte accent-accion"
              data-testid="toggle-anulados-gastos"
              [checked]="incluirAnulados()"
              (change)="cambiarIncluirAnulados($event)"
            />
            <span>Mostrar anulados</span>
          </label>
        </div>

        @if (historialRes.error(); as errHist) {
          <div
            role="alert"
            class="flex flex-col items-start gap-2 rounded-xl bg-tinte-peligro p-3.5 text-tinta-peligro ring-1 ring-trazo-peligro"
          >
            <p class="text-sm font-semibold">{{ mensaje(errHist) }}</p>
            <button appBoton type="button" variante="secundario" (click)="historialRes.reload()">
              Reintentar
            </button>
          </div>
        } @else if (!historialRes.hasValue() && gastosVisibles().length === 0) {
          <div aria-busy="true" class="flex flex-col gap-2">
            <p class="sr-only">Cargando historial de gastos</p>
            @for (n of [1, 2, 3]; track n) {
              <div class="shimmer h-16 rounded-xl bg-esqueleto" aria-hidden="true"></div>
            }
          </div>
        } @else if (gastosVisibles().length === 0) {
          <app-estado-vacio
            titulo="Sin gastos registrados en este mes"
            descripcion="Cada gasto guardado aparecerá aquí con su categoría, fecha y monto."
          />
        } @else {
          <ul class="flex flex-col gap-2" data-testid="gastos-recientes">
            @for (g of gastosVisibles(); track g.id) {
              <li
                class="flex flex-wrap items-start justify-between gap-3 rounded-2xl p-3.5 ring-1 ring-borde lg:rounded-xl lg:py-2.5"
                [class]="g.anulado ? 'bg-tinte-neutro' : 'bg-superficie-alta'"
                [attr.data-testid]="'gasto-' + g.id"
              >
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-bold text-texto" [class.line-through]="g.anulado">
                      {{ etiquetaDe(g.categoria) }}
                    </span>
                    <app-badge-estado [tono]="g.tipo === 'DIARIO' ? 'libre' : 'listo'">
                      {{ g.tipo === 'DIARIO' ? 'Diario' : 'Fijo' }}
                    </app-badge-estado>
                    @if (g.anulado) {
                      <app-badge-estado tono="peligro">Anulado</app-badge-estado>
                    }
                  </div>
                  @if (g.nota) {
                    <p class="text-sm text-texto">{{ g.nota }}</p>
                  }
                  @if (g.anulado && g.motivoAnulacion) {
                    <p class="text-xs font-medium text-tinta-peligro">
                      Motivo: {{ g.motivoAnulacion }}
                    </p>
                  }
                  <p class="inline-flex items-center gap-1 text-xs text-texto-suave cifras">
                    <svg lucideClock class="size-3.5 shrink-0" aria-hidden="true"></svg>
                    <span>
                      {{ g.tipo === 'DIARIO' ? g.fecha : 'Mes ' + g.mes }} · Hace
                      {{ minutos(g.registradoEn) }} min
                    </span>
                  </p>
                </div>

                <div class="flex shrink-0 items-center gap-2">
                  <span
                    class="font-display text-lg font-bold text-texto cifras"
                    [class.line-through]="g.anulado"
                  >
                    {{ soles(g.monto) }}
                  </span>
                  @if (!g.anulado && g.mes === mesIso()) {
                    <button
                      appBoton
                      type="button"
                      variante="peligro-suave"
                      [attr.aria-label]="'Anular gasto ' + etiquetaDe(g.categoria)"
                      (click)="abrirAnular(g)"
                    >
                      <svg lucideTrash2 class="size-4 shrink-0" aria-hidden="true"></svg>
                      <span class="sr-only sm:not-sr-only">Anular</span>
                    </button>
                  }
                </div>
              </li>
            }
          </ul>
        }
      </section>
    </div>

    <app-dialogo
      modo="hoja"
      titulo="Anular gasto"
      [descripcion]="gastoAAnular() ? etiquetaDe(gastoAAnular()!.categoria) + ' · ' + soles(gastoAAnular()!.monto) : undefined"
      [abierto]="anularAbierto()"
      (abiertoChange)="!$event && anularAbierto.set(false)"
    >
      <div class="flex flex-col gap-3" data-testid="dialogo-anular-gasto">
        @if (errorAnular(); as errAnul) {
          <div
            role="alert"
            class="rounded-xl bg-tinte-peligro p-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
          >
            {{ errAnul }}
          </div>
        }
        <div class="flex flex-col gap-1">
          <label for="motivo-anular-gasto" class="text-sm font-semibold text-texto">
            Motivo de anulación (obligatorio)
          </label>
          <textarea
            id="motivo-anular-gasto"
            rows="3"
            [maxLength]="maxMotivo"
            placeholder="Ej. Monto duplicado o categoría equivocada"
            class="w-full rounded-xl bg-superficie-alta p-3 text-base text-texto ring-1 ring-borde-fuerte focus:ring-2 focus:ring-foco"
            [value]="motivoAnular()"
            [disabled]="anulando()"
            (input)="actualizarMotivo($event)"
          ></textarea>
        </div>
      </div>
      <ng-container acciones>
        <button
          appBoton
          type="button"
          variante="secundario"
          [deshabilitado]="anulando()"
          (click)="anularAbierto.set(false)"
        >
          Cancelar
        </button>
        <button
          appBoton
          type="button"
          variante="peligro"
          [cargando]="anulando()"
          [deshabilitado]="motivoAnular().trim().length === 0"
          (click)="confirmarAnulacion()"
        >
          Confirmar anulación
        </button>
      </ng-container>
    </app-dialogo>
  `,
})
export class GastosPage {
  private readonly http = inject(HttpClient);
  private readonly horaServidor = inject(HoraServidor);
  private readonly toast = inject(ToastService);

  private accionEnvio = new AccionIdempotente();

  protected readonly maxNota = MAX_NOTA_GASTO;
  protected readonly maxMotivo = MAX_MOTIVO_ANULACION_GASTO;
  protected readonly filtrosTipo: readonly { valor: TipoGasto | 'TODOS'; etiqueta: string }[] = [
    { valor: 'TODOS', etiqueta: 'Todos' },
    { valor: 'DIARIO', etiqueta: 'Diario' },
    { valor: 'FIJO', etiqueta: 'Fijo' },
  ];
  protected readonly tipo = signal<TipoGasto>('DIARIO');
  protected readonly categoria = signal<CategoriaGasto>('PESCADO_MARISCOS');
  protected readonly entrada = signal('');
  protected readonly nota = signal('');
  protected readonly enviando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);
  protected readonly recientes = signal<readonly GastoRegistrado[]>([]);

  protected readonly mesHistorial = signal(mesOperativoLima(this.horaServidor.ahora()));
  protected readonly filtroTipo = signal<TipoGasto | 'TODOS'>('TODOS');
  protected readonly incluirAnulados = signal(false);
  protected readonly historialRes = httpResource(
    () => rutaListarGastos(this.mesHistorial(), this.filtroTipo(), this.incluirAnulados()),
    { parse: leerPaginaGastos },
  );

  protected readonly gastoAAnular = signal<GastoRegistrado | null>(null);
  protected readonly anularAbierto = signal(false);
  protected readonly motivoAnular = signal('');
  protected readonly anulando = signal(false);
  protected readonly errorAnular = signal<string | null>(null);

  protected readonly gastosVisibles = computed<readonly GastoRegistrado[]>(() => {
    const servidor = this.historialRes.hasValue() ? this.historialRes.value().contenido : [];
    const idsServidor = new Set(servidor.map((g) => g.id));
    const locales = this.recientes().filter(
      (g) =>
        !idsServidor.has(g.id) &&
        g.mes === this.mesHistorial() &&
        (this.filtroTipo() === 'TODOS' || g.tipo === this.filtroTipo()),
    );
    return [...locales, ...servidor];
  });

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

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected cambiarMesHistorial(evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    if (valor) {
      this.mesHistorial.set(valor);
    }
  }

  protected cambiarIncluirAnulados(evento: Event): void {
    this.incluirAnulados.set((evento.target as HTMLInputElement).checked);
  }

  protected abrirAnular(gasto: GastoRegistrado): void {
    this.gastoAAnular.set(gasto);
    this.motivoAnular.set('');
    this.errorAnular.set(null);
    this.anularAbierto.set(true);
  }

  protected actualizarMotivo(evento: Event): void {
    this.errorAnular.set(null);
    this.motivoAnular.set((evento.target as HTMLTextAreaElement).value.slice(0, this.maxMotivo));
  }

  protected async confirmarAnulacion(): Promise<void> {
    const objetivo = this.gastoAAnular();
    const motivo = this.motivoAnular().trim();
    if (!objetivo || !motivo || this.anulando()) {
      return;
    }
    this.anulando.set(true);
    this.errorAnular.set(null);
    try {
      await firstValueFrom(
        this.http.delete(rutaAnularGasto(objetivo.id), { body: { motivo } }),
      );
      vibrar(VIBRACION.confirmacion);
      this.toast.exito('Gasto anulado');
      this.recientes.update((lista) => lista.filter((g) => g.id !== objetivo.id));
      this.anularAbierto.set(false);
      this.historialRes.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorAnular.set(texto);
      this.toast.error(texto);
    } finally {
      this.anulando.set(false);
    }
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
      this.historialRes.reload();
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
