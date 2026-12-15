import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideCheck,
  LucidePlus,
  LucideRefreshCw,
  LucideTrash2,
  LucideTriangleAlert,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { BadgeEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  MAX_INSUMOS,
  MAX_NOMBRE_INSUMO,
  RUTA_INSUMOS_ADMIN,
  RUTA_INSUMOS_GUARDAR,
  aFilasBorrador,
  armarPayloadInsumos,
  clavesConNombreDuplicado,
  hayCambiosEnInsumos,
  leerListaInsumosGuardados,
  leerPaginaInsumosAdmin,
  moverFilaInsumo,
  normalizarNombreInsumo,
  type FilaInsumoBorrador,
  type InsumoAdmin,
} from '../data-access/insumos-admin';

/**
 * F-20: administracion de insumos avisables para ADMIN (`GET /insumos?incluirInactivos=true`,
 * `PUT /insumos`, HU-30). Permite crear, renombrar, reordenar la posicion en la cuadricula y
 * activar/desactivar sin borrar filas existentes (preservando la FK de avisos historicos).
 */
@Component({
  selector: 'app-insumos-page',
  imports: [
    BadgeEstado,
    Boton,
    EstadoVacio,
    LucideArrowDown,
    LucideArrowUp,
    LucideCheck,
    LucidePlus,
    LucideRefreshCw,
    LucideTrash2,
    LucideTriangleAlert,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-0.5">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Insumos</h1>
          @if (hayCambios()) {
            <app-badge-estado tono="ocupada">Cambios sin guardar</app-badge-estado>
          }
        </div>
        @if (listaServidor() !== undefined) {
          <p class="text-sm text-texto-suave cifras" data-testid="resumen-insumos">
            {{ resumenTexto() }}
          </p>
        }
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          appBoton
          type="button"
          variante="secundario"
          [deshabilitado]="guardando()"
          (click)="recargarDesdeServidor()"
        >
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Actualizar
        </button>
        @if (hayCambios()) {
          <button
            appBoton
            type="button"
            variante="secundario"
            [deshabilitado]="guardando()"
            (click)="descartarCambios()"
          >
            Descartar
          </button>
        }
        <button
          appBoton
          type="button"
          variante="primario"
          [cargando]="guardando()"
          [deshabilitado]="!puedeGuardar()"
          (click)="guardar()"
        >
          <svg lucideCheck class="size-5 shrink-0" aria-hidden="true"></svg>
          Guardar cambios
        </button>
      </div>
    </div>

    <p class="text-sm text-texto-suave">
      El orden de esta lista define la posición de los botones en la cuadrícula de avisos de Caja,
      Mozo y Cocina. Los insumos existentes se desactivan en lugar de borrarse para conservar el
      historial.
    </p>

    @if (errorAccion(); as errAccion) {
      <div
        role="alert"
        class="flex items-start gap-2.5 rounded-2xl bg-tinte-peligro p-4 text-tinta-peligro ring-1 ring-trazo-peligro"
        data-testid="alerta-insumos"
      >
        <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
        <p class="font-semibold">{{ errAccion }}</p>
      </div>
    }

    @if (insumos.error(); as error) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
        <button appBoton type="button" variante="secundario" (click)="recargarDesdeServidor()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (listaServidor() !== undefined) {
      <section
        aria-label="Agregar nuevo insumo"
        class="flex flex-col gap-2 rounded-2xl bg-superficie p-4 shadow-tarjeta ring-1 ring-borde sm:flex-row sm:items-end"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <label for="nuevo-insumo-nombre" class="text-sm font-semibold text-texto">
            Nuevo insumo avisable
          </label>
          <input
            id="nuevo-insumo-nombre"
            type="text"
            [maxLength]="maxNombre"
            autocomplete="off"
            placeholder="Ej. Limón o Ají limo"
            class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
            data-testid="input-nuevo-insumo"
            [value]="nuevoNombre()"
            [disabled]="guardando() || borrador().length >= maxInsumos"
            (input)="actualizarNuevoNombre($event)"
            (keydown.enter)="$event.preventDefault(); agregarNuevo()"
          />
        </div>
        <button
          appBoton
          type="button"
          variante="secundario"
          [deshabilitado]="!puedeAgregarNuevo()"
          (click)="agregarNuevo()"
        >
          <svg lucidePlus class="size-5 shrink-0" aria-hidden="true"></svg>
          Agregar a la lista
        </button>
      </section>

      @if (duplicados().size > 0) {
        <div
          role="alert"
          class="flex items-start gap-2.5 rounded-2xl bg-tinte-peligro p-3.5 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
          data-testid="aviso-duplicados"
        >
          <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
          <span>Hay insumos con el mismo nombre. Cada insumo debe tener un nombre único.</span>
        </div>
      }

      @if (borrador().length === 0) {
        <app-estado-vacio
          titulo="No hay insumos configurados"
          descripcion="Agrega el primer insumo arriba y pulsa Guardar cambios."
        />
      } @else {
        <ol class="flex flex-col gap-2.5 lg:gap-1.5" data-testid="lista-insumos-admin">
          @for (fila of borrador(); track fila.clave; let idx = $index) {
            <li
              class="flex flex-wrap items-center gap-3 rounded-2xl p-3.5 shadow-tarjeta ring-1 sm:flex-nowrap lg:rounded-xl lg:px-3 lg:py-1.5"
              [class]="
                duplicados().has(fila.clave) || nombreVacio(fila)
                  ? 'bg-superficie ring-trazo-peligro'
                  : fila.activo
                    ? 'bg-superficie ring-borde'
                    : 'bg-superficie-alta ring-borde'
              "
              [attr.data-testid]="fila.id !== null ? 'insumo-' + fila.id : 'insumo-nuevo'"
            >
              <span
                class="grid min-h-10 min-w-10 shrink-0 place-items-center rounded-xl bg-superficie-alta px-2 font-display text-base font-bold text-texto ring-1 ring-borde cifras"
                [attr.aria-label]="'Posición ' + (idx + 1)"
              >
                #{{ idx + 1 }}
              </span>

              <div class="min-w-44 flex-1">
                <label [for]="'insumo-nombre-' + fila.clave" class="sr-only">
                  Nombre del insumo en posición {{ idx + 1 }}
                </label>
                <input
                  [id]="'insumo-nombre-' + fila.clave"
                  type="text"
                  [maxLength]="maxNombre"
                  autocomplete="off"
                  class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base font-semibold text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
                  [value]="fila.nombre"
                  [disabled]="guardando()"
                  (input)="renombrar(fila.clave, $event)"
                />
              </div>

              <div class="flex flex-wrap items-center gap-2">
                @if (fila.id === null) {
                  <app-badge-estado tono="listo">Nuevo</app-badge-estado>
                }
                <app-badge-estado [tono]="fila.activo ? 'libre' : 'neutro'">
                  {{ fila.activo ? 'Activo' : 'Inactivo' }}
                </app-badge-estado>

                <div class="flex items-center gap-1" role="group" aria-label="Cambiar orden">
                  <button
                    type="button"
                    class="press grid min-h-toque min-w-toque place-items-center rounded-xl bg-superficie text-texto ring-1 ring-borde-fuerte hover:bg-superficie-alta disabled:cursor-not-allowed disabled:bg-apagado disabled:text-sobre-apagado disabled:ring-0"
                    [attr.aria-label]="'Subir ' + (fila.nombre.trim() || 'insumo ' + (idx + 1))"
                    [disabled]="guardando() || idx === 0"
                    (click)="mover(idx, -1)"
                  >
                    <svg lucideArrowUp class="size-5" aria-hidden="true"></svg>
                  </button>
                  <button
                    type="button"
                    class="press grid min-h-toque min-w-toque place-items-center rounded-xl bg-superficie text-texto ring-1 ring-borde-fuerte hover:bg-superficie-alta disabled:cursor-not-allowed disabled:bg-apagado disabled:text-sobre-apagado disabled:ring-0"
                    [attr.aria-label]="'Bajar ' + (fila.nombre.trim() || 'insumo ' + (idx + 1))"
                    [disabled]="guardando() || idx === borrador().length - 1"
                    (click)="mover(idx, 1)"
                  >
                    <svg lucideArrowDown class="size-5" aria-hidden="true"></svg>
                  </button>
                </div>

                <button
                  appBoton
                  type="button"
                  [variante]="fila.activo ? 'secundario' : 'primario'"
                  [attr.aria-label]="
                    (fila.activo ? 'Desactivar ' : 'Activar ') +
                    (fila.nombre.trim() || 'insumo ' + (idx + 1))
                  "
                  [deshabilitado]="guardando()"
                  (click)="alternarActivo(fila.clave)"
                >
                  {{ fila.activo ? 'Desactivar' : 'Activar' }}
                </button>

                @if (fila.id === null) {
                  <button
                    type="button"
                    class="press grid min-h-toque min-w-toque place-items-center rounded-xl text-tinta-peligro ring-1 ring-trazo-peligro hover:bg-tinte-peligro"
                    [attr.aria-label]="
                      'Quitar borrador ' + (fila.nombre.trim() || 'nuevo ' + (idx + 1))
                    "
                    [disabled]="guardando()"
                    (click)="quitarBorradorNuevo(fila.clave)"
                  >
                    <svg lucideTrash2 class="size-5" aria-hidden="true"></svg>
                  </button>
                }
              </div>
            </li>
          }
        </ol>
      }
    } @else {
      <div aria-busy="true" data-testid="cargando-insumos">
        <p class="sr-only">Cargando insumos</p>
        <div class="flex flex-col gap-2.5" aria-hidden="true">
          @for (n of [1, 2, 3, 4, 5]; track n) {
            <div class="shimmer h-20 rounded-2xl bg-esqueleto"></div>
          }
        </div>
      </div>
    }
  `,
})
export class InsumosPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  protected readonly maxNombre = MAX_NOMBRE_INSUMO;
  protected readonly maxInsumos = MAX_INSUMOS;

  private secuenciaNuevo = 1;

  protected readonly insumos = httpResource(() => RUTA_INSUMOS_ADMIN, {
    parse: leerPaginaInsumosAdmin,
  });

  protected readonly listaServidor = computed<InsumoAdmin[] | undefined>(() =>
    this.insumos.hasValue() ? this.insumos.value() : undefined,
  );

  protected readonly borrador = linkedSignal<InsumoAdmin[] | undefined, FilaInsumoBorrador[]>({
    source: this.listaServidor,
    computation: (servidor) => (servidor ? aFilasBorrador(servidor) : []),
  });

  protected readonly nuevoNombre = signal('');
  protected readonly guardando = signal(false);
  protected readonly errorAccion = signal<string | null>(null);

  protected readonly duplicados = computed(() => clavesConNombreDuplicado(this.borrador()));
  protected readonly hayCambios = computed(() => {
    const servidor = this.listaServidor();
    return servidor !== undefined && hayCambiosEnInsumos(servidor, this.borrador());
  });
  protected readonly payloadValido = computed(() => armarPayloadInsumos(this.borrador()));
  protected readonly puedeGuardar = computed(
    () => !this.guardando() && this.hayCambios() && this.payloadValido() !== null,
  );
  protected readonly puedeAgregarNuevo = computed(() => {
    if (this.guardando() || this.borrador().length >= this.maxInsumos) {
      return false;
    }
    const limpio = normalizarNombreInsumo(this.nuevoNombre());
    if (!limpio) {
      return false;
    }
    const minuscula = limpio.toLowerCase();
    return !this.borrador().some(
      (f) => normalizarNombreInsumo(f.nombre).toLowerCase() === minuscula,
    );
  });

  protected resumenTexto(): string {
    const filas = this.borrador();
    const activos = filas.filter((f) => f.activo).length;
    const inactivos = filas.length - activos;
    return `${activos} ${activos === 1 ? 'activo' : 'activos'} en cuadrícula · ${inactivos} ${
      inactivos === 1 ? 'inactivo' : 'inactivos'
    }`;
  }

  protected nombreVacio(fila: FilaInsumoBorrador): boolean {
    return normalizarNombreInsumo(fila.nombre).length === 0;
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected actualizarNuevoNombre(evento: Event): void {
    this.errorAccion.set(null);
    this.nuevoNombre.set((evento.target as HTMLInputElement).value.slice(0, this.maxNombre));
  }

  protected agregarNuevo(): void {
    if (!this.puedeAgregarNuevo()) {
      return;
    }
    const nombre = normalizarNombreInsumo(this.nuevoNombre());
    const nueva: FilaInsumoBorrador = {
      clave: `nuevo-${this.secuenciaNuevo++}`,
      id: null,
      nombre,
      activo: true,
    };
    this.errorAccion.set(null);
    this.borrador.update((actuales) => [...actuales, nueva]);
    this.nuevoNombre.set('');
  }

  protected quitarBorradorNuevo(clave: string): void {
    this.errorAccion.set(null);
    this.borrador.update((actuales) => actuales.filter((f) => !(f.clave === clave && f.id === null)));
  }

  protected renombrar(clave: string, evento: Event): void {
    this.errorAccion.set(null);
    const nombre = (evento.target as HTMLInputElement).value.slice(0, this.maxNombre);
    this.borrador.update((actuales) =>
      actuales.map((f) => (f.clave === clave ? { ...f, nombre } : f)),
    );
  }

  protected mover(indice: number, direccion: -1 | 1): void {
    this.errorAccion.set(null);
    this.borrador.update((actuales) => moverFilaInsumo(actuales, indice, direccion));
  }

  protected alternarActivo(clave: string): void {
    this.errorAccion.set(null);
    this.borrador.update((actuales) =>
      actuales.map((f) => (f.clave === clave ? { ...f, activo: !f.activo } : f)),
    );
  }

  protected descartarCambios(): void {
    const servidor = this.listaServidor();
    if (!servidor) {
      return;
    }
    this.errorAccion.set(null);
    this.nuevoNombre.set('');
    this.borrador.set(aFilasBorrador(servidor));
  }

  protected recargarDesdeServidor(): void {
    this.errorAccion.set(null);
    this.nuevoNombre.set('');
    this.insumos.reload();
  }

  protected async guardar(): Promise<void> {
    const cuerpo = this.payloadValido();
    if (!cuerpo || !this.hayCambios() || this.guardando()) {
      return;
    }
    this.guardando.set(true);
    this.errorAccion.set(null);
    try {
      const crudo = await firstValueFrom(this.http.put(RUTA_INSUMOS_GUARDAR, cuerpo));
      const guardados = leerListaInsumosGuardados(crudo);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito('Lista de insumos actualizada');
      this.insumos.set(guardados);
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorAccion.set(texto);
      this.toast.error(texto);
    } finally {
      this.guardando.set(false);
    }
  }
}
