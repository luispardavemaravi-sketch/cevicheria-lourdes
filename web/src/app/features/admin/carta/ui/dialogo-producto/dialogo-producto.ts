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
import { LucideCheck, LucidePlus, LucideTrash2, LucideX } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../../core/errores/mensajes';
import { Boton } from '../../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../../shared/ui/dialogo/dialogo';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../../shared/util/haptica';
import {
  CATEGORIAS_PRODUCTO,
  MAX_NOMBRE_ACOMPANAMIENTO,
  MAX_NOMBRE_PRESENTACION,
  MAX_NOMBRE_PRODUCTO,
  RUTA_PRODUCTOS,
  etiquetaCategoria,
  leerPrecioEntrada,
  leerProductoCarta,
  requiereCocinaPorDefecto,
  rutaProducto,
  type CategoriaProducto,
  type PresentacionPayload,
  type ProductoCarta,
  type ProductoPayload,
} from '../../data-access/carta';

interface FilaPresentacion {
  readonly clave: number;
  readonly nombre: string;
  readonly precio: string;
}

/**
 * F-19: dialogo de creacion (`POST /productos`) y edicion (`PUT /productos/{id}`) de un producto de la carta
 * (HU-03, HU-04, HU-05, RN-06). Valida precio > 0, presentaciones en bebidas, acompanamientos en platos y
 * muestra errores de negocio (p. ej. 409 PRODUCTO_DUPLICADO) dentro del dialogo sin perder lo escrito.
 */
@Component({
  selector: 'app-dialogo-producto',
  imports: [Dialogo, Boton, LucideCheck, LucidePlus, LucideTrash2, LucideX],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      [titulo]="esEdicion() ? 'Editar producto' : 'Nuevo producto'"
      [descripcion]="
        esEdicion()
          ? 'Actualiza nombre, precio o preparación en cocina.'
          : 'Agrega un plato, bebida o táper a la carta.'
      "
      modo="hoja"
      [cerrarAlTocarFondo]="false"
      [(abierto)]="abierto"
    >
      <div class="flex flex-col gap-4">
        @if (errorEnvio(); as errEnvio) {
          <div
            role="alert"
            class="rounded-xl bg-tinte-peligro p-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
            data-testid="error-producto"
          >
            {{ errEnvio }}
          </div>
        }

        @if (esEdicion()) {
          <div class="flex flex-col gap-1">
            <span class="text-sm font-semibold text-texto">Categoría</span>
            <div
              class="flex min-h-toque items-center justify-between gap-2 rounded-xl bg-superficie-alta px-3.5 text-base font-semibold text-texto ring-1 ring-borde"
              data-testid="categoria-fija"
            >
              <span>{{ etiquetaDe(categoria()) }}</span>
              <span class="text-sm font-normal text-texto-suave">No modificable</span>
            </div>
          </div>
        } @else {
          <fieldset class="flex flex-col gap-1.5">
            <legend class="text-sm font-semibold text-texto">Categoría</legend>
            <div class="grid grid-cols-3 gap-2">
              @for (op of categorias; track op.valor) {
                <button
                  type="button"
                  class="press flex min-h-toque items-center justify-center rounded-xl px-2 text-sm font-semibold ring-1"
                  [class]="
                    categoria() === op.valor
                      ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                      : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
                  "
                  [attr.aria-pressed]="categoria() === op.valor"
                  [disabled]="guardando()"
                  (click)="elegirCategoria(op.valor)"
                >
                  {{ op.etiqueta }}
                </button>
              }
            </div>
            <p class="text-sm text-texto-suave">{{ descripcionCategoria() }}</p>
          </fieldset>
        }

        <div class="flex flex-col gap-1">
          <label for="producto-nombre" class="text-sm font-semibold text-texto">
            Nombre del producto
          </label>
          <input
            id="producto-nombre"
            type="text"
            [maxLength]="maxNombre"
            autocomplete="off"
            placeholder="Ej. Ceviche mixto"
            class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
            [value]="nombre()"
            [disabled]="guardando()"
            (input)="actualizarNombre($event)"
          />
        </div>

        @if (categoria() !== 'BEBIDA') {
          <div class="flex flex-col gap-1">
            <label for="producto-precio" class="text-sm font-semibold text-texto">
              Precio (S/)
            </label>
            <input
              id="producto-precio"
              type="text"
              inputmode="decimal"
              autocomplete="off"
              placeholder="Ej. 25.00"
              class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco cifras"
              [value]="precio()"
              [disabled]="guardando()"
              (input)="actualizarPrecio($event)"
            />
            @if (precio().trim().length > 0 && precioValido() === null) {
              <p class="text-sm font-medium text-tinta-peligro" data-testid="aviso-precio-invalido">
                Ingresa un precio mayor que S/ 0.00 (hasta 2 decimales).
              </p>
            }
          </div>
        } @else {
          <div class="flex flex-col gap-2" data-testid="seccion-presentaciones">
            <div class="flex items-center justify-between gap-2">
              <span class="text-sm font-semibold text-texto">Presentaciones y precios</span>
              <button
                appBoton
                type="button"
                variante="secundario"
                [deshabilitado]="guardando() || presentaciones().length >= 20"
                (click)="agregarPresentacion()"
              >
                <svg lucidePlus class="size-4 shrink-0" aria-hidden="true"></svg>
                Agregar tamaño
              </button>
            </div>

            <div class="flex flex-col gap-2.5">
              @for (fila of presentaciones(); track fila.clave; let idx = $index) {
                <div
                  class="flex flex-wrap items-start gap-2 rounded-xl bg-superficie-alta p-2.5 ring-1 ring-borde sm:flex-nowrap"
                >
                  <div class="min-w-0 flex-1">
                    <label [for]="'pres-nombre-' + fila.clave" class="sr-only">
                      Nombre de presentación {{ idx + 1 }}
                    </label>
                    <input
                      [id]="'pres-nombre-' + fila.clave"
                      type="text"
                      [maxLength]="maxPresentacion"
                      autocomplete="off"
                      placeholder="Ej. Jarra 1 L"
                      class="min-h-toque w-full rounded-xl bg-superficie px-3 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
                      [value]="fila.nombre"
                      [disabled]="guardando()"
                      (input)="actualizarNombrePresentacion(fila.clave, $event)"
                    />
                  </div>
                  <div class="w-32 shrink-0">
                    <label [for]="'pres-precio-' + fila.clave" class="sr-only">
                      Precio de presentación {{ idx + 1 }} (S/)
                    </label>
                    <input
                      [id]="'pres-precio-' + fila.clave"
                      type="text"
                      inputmode="decimal"
                      autocomplete="off"
                      placeholder="S/ 15.00"
                      class="min-h-toque w-full rounded-xl bg-superficie px-3 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco cifras"
                      [value]="fila.precio"
                      [disabled]="guardando()"
                      (input)="actualizarPrecioPresentacion(fila.clave, $event)"
                    />
                  </div>
                  @if (presentaciones().length > 1) {
                    <button
                      type="button"
                      class="press grid min-h-toque min-w-toque shrink-0 place-items-center rounded-xl text-tinta-peligro ring-1 ring-trazo-peligro hover:bg-tinte-peligro"
                      [attr.aria-label]="'Quitar presentación ' + (fila.nombre || idx + 1)"
                      [disabled]="guardando()"
                      (click)="quitarPresentacion(fila.clave)"
                    >
                      <svg lucideTrash2 class="size-5" aria-hidden="true"></svg>
                    </button>
                  }
                </div>
              }
            </div>

            @if (presentacionesDuplicadas()) {
              <p class="text-sm font-medium text-tinta-peligro" data-testid="aviso-pres-duplicada">
                Cada presentación debe tener un nombre distinto.
              </p>
            }
          </div>
        }

        @if (categoria() === 'PLATO') {
          <div class="flex flex-col gap-2" data-testid="seccion-acompanamientos">
            <label for="nuevo-acompanamiento" class="text-sm font-semibold text-texto">
              Acompañamientos incluidos (opcional, sin precio extra)
            </label>
            <div class="flex gap-2">
              <input
                id="nuevo-acompanamiento"
                type="text"
                [maxLength]="maxAcompanamiento"
                autocomplete="off"
                placeholder="Ej. Camote"
                class="min-h-toque min-w-0 flex-1 rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
                [value]="nuevoAcompanamiento()"
                [disabled]="guardando() || acompanamientos().length >= 30"
                (input)="actualizarNuevoAcompanamiento($event)"
                (keydown.enter)="$event.preventDefault(); agregarAcompanamiento()"
              />
              <button
                appBoton
                type="button"
                variante="secundario"
                [deshabilitado]="guardando() || !puedeAgregarAcompanamiento()"
                (click)="agregarAcompanamiento()"
              >
                Agregar
              </button>
            </div>

            @if (acompanamientos().length > 0) {
              <ul class="flex flex-wrap gap-2" aria-label="Acompañamientos del plato">
                @for (acomp of acompanamientos(); track acomp) {
                  <li>
                    <button
                      type="button"
                      class="press inline-flex min-h-toque items-center gap-1.5 rounded-xl bg-superficie-alta px-3 text-sm font-semibold text-texto ring-1 ring-borde-fuerte hover:bg-tinte-peligro hover:text-tinta-peligro hover:ring-trazo-peligro"
                      [attr.aria-label]="'Quitar acompañamiento ' + acomp"
                      [disabled]="guardando()"
                      (click)="quitarAcompanamiento(acomp)"
                    >
                      <span>{{ acomp }}</span>
                      <svg lucideX class="size-4 shrink-0" aria-hidden="true"></svg>
                    </button>
                  </li>
                }
              </ul>
            }
          </div>
        }

        <label
          for="producto-requiere-cocina"
          class="press flex min-h-toque cursor-pointer items-center justify-between gap-3 rounded-xl bg-superficie-alta px-3.5 py-2.5 ring-1 ring-borde"
        >
          <span class="flex flex-col gap-0.5">
            <span class="text-base font-semibold text-texto">Pasa por cola de cocina</span>
            <span class="text-sm text-texto-suave">
              Si está activo aparece en la pantalla del 2.º piso al pedirlo (RN-06).
            </span>
          </span>
          <input
            id="producto-requiere-cocina"
            type="checkbox"
            class="size-6 shrink-0 accent-accion"
            [checked]="requiereCocina()"
            [disabled]="guardando()"
            (change)="cambiarRequiereCocina($event)"
          />
        </label>
      </div>

      <ng-container acciones>
        <button
          appBoton
          type="button"
          variante="secundario"
          [deshabilitado]="guardando()"
          (click)="abierto.set(false)"
        >
          Cancelar
        </button>
        <button
          appBoton
          type="button"
          variante="primario"
          [cargando]="guardando()"
          [deshabilitado]="!puedeGuardar()"
          (click)="guardar()"
        >
          @if (esEdicion()) {
            <svg lucideCheck class="size-5 shrink-0" aria-hidden="true"></svg>
            Guardar cambios
          } @else {
            <svg lucidePlus class="size-5 shrink-0" aria-hidden="true"></svg>
            Crear producto
          }
        </button>
      </ng-container>
    </app-dialogo>
  `,
})
export class DialogoProducto {
  readonly abierto = model(false);
  /** `null` = crear; producto existente = editar. */
  readonly producto = input<ProductoCarta | null>(null);
  readonly guardado = output<ProductoCarta>();

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  protected readonly maxNombre = MAX_NOMBRE_PRODUCTO;
  protected readonly maxPresentacion = MAX_NOMBRE_PRESENTACION;
  protected readonly maxAcompanamiento = MAX_NOMBRE_ACOMPANAMIENTO;
  protected readonly categorias = CATEGORIAS_PRODUCTO;

  private secuenciaFila = 1;

  protected readonly nombre = signal('');
  protected readonly categoria = signal<CategoriaProducto>('PLATO');
  protected readonly precio = signal('');
  protected readonly requiereCocina = signal(true);
  protected readonly presentaciones = signal<readonly FilaPresentacion[]>([]);
  protected readonly acompanamientos = signal<readonly string[]>([]);
  protected readonly nuevoAcompanamiento = signal('');
  protected readonly guardando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);

  protected readonly esEdicion = computed(() => this.producto() !== null);
  protected readonly descripcionCategoria = computed(
    () => this.categorias.find((c) => c.valor === this.categoria())?.descripcion ?? '',
  );
  protected readonly precioValido = computed(() => leerPrecioEntrada(this.precio()));

  protected readonly presentacionesDuplicadas = computed(() => {
    const vistos = new Set<string>();
    for (const f of this.presentaciones()) {
      const clave = f.nombre.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!clave) {
        continue;
      }
      if (vistos.has(clave)) {
        return true;
      }
      vistos.add(clave);
    }
    return false;
  });

  protected readonly presentacionesValidas = computed<PresentacionPayload[] | null>(() => {
    const filas = this.presentaciones();
    if (filas.length === 0 || this.presentacionesDuplicadas()) {
      return null;
    }
    const resultado: PresentacionPayload[] = [];
    for (const f of filas) {
      const nombreLimpio = f.nombre.trim();
      const precioNum = leerPrecioEntrada(f.precio);
      if (!nombreLimpio || precioNum === null) {
        return null;
      }
      resultado.push({ nombre: nombreLimpio, precio: precioNum });
    }
    return resultado;
  });

  protected readonly puedeAgregarAcompanamiento = computed(() => {
    const limpio = this.nuevoAcompanamiento().trim().replace(/\s+/g, ' ');
    if (!limpio) {
      return false;
    }
    const minuscula = limpio.toLowerCase();
    return !this.acompanamientos().some((a) => a.toLowerCase() === minuscula);
  });

  protected readonly puedeGuardar = computed(() => {
    if (this.guardando() || this.nombre().trim().length === 0) {
      return false;
    }
    if (this.categoria() === 'BEBIDA') {
      return this.presentacionesValidas() !== null;
    }
    return this.precioValido() !== null;
  });

  constructor() {
    effect(() => {
      if (this.abierto()) {
        const actual = this.producto();
        untracked(() => this.cargarDesde(actual));
      }
    });
  }

  protected etiquetaDe(categoria: CategoriaProducto): string {
    return etiquetaCategoria(categoria);
  }

  private nuevaFila(nombre = '', precio = ''): FilaPresentacion {
    return { clave: this.secuenciaFila++, nombre, precio };
  }

  private cargarDesde(actual: ProductoCarta | null): void {
    this.errorEnvio.set(null);
    this.nuevoAcompanamiento.set('');
    if (!actual) {
      this.nombre.set('');
      this.categoria.set('PLATO');
      this.precio.set('');
      this.requiereCocina.set(true);
      this.presentaciones.set([this.nuevaFila()]);
      this.acompanamientos.set([]);
      return;
    }
    this.nombre.set(actual.nombre);
    this.categoria.set(actual.categoria);
    this.precio.set(actual.precio !== null ? actual.precio.toFixed(2) : '');
    this.requiereCocina.set(actual.requiereCocina);
    this.presentaciones.set(
      actual.presentaciones.length > 0
        ? actual.presentaciones.map((p) => this.nuevaFila(p.nombre, p.precio.toFixed(2)))
        : [this.nuevaFila()],
    );
    this.acompanamientos.set(actual.acompanamientos.map((a) => a.nombre));
  }

  protected elegirCategoria(cat: CategoriaProducto): void {
    this.errorEnvio.set(null);
    this.categoria.set(cat);
    this.requiereCocina.set(requiereCocinaPorDefecto(cat));
    if (cat === 'BEBIDA' && this.presentaciones().length === 0) {
      this.presentaciones.set([this.nuevaFila()]);
    }
  }

  protected actualizarNombre(evento: Event): void {
    this.errorEnvio.set(null);
    this.nombre.set((evento.target as HTMLInputElement).value.slice(0, this.maxNombre));
  }

  protected actualizarPrecio(evento: Event): void {
    this.errorEnvio.set(null);
    this.precio.set((evento.target as HTMLInputElement).value);
  }

  protected cambiarRequiereCocina(evento: Event): void {
    this.errorEnvio.set(null);
    this.requiereCocina.set((evento.target as HTMLInputElement).checked);
  }

  protected agregarPresentacion(): void {
    this.errorEnvio.set(null);
    this.presentaciones.update((actuales) => [...actuales, this.nuevaFila()]);
  }

  protected quitarPresentacion(clave: number): void {
    this.errorEnvio.set(null);
    this.presentaciones.update((actuales) => actuales.filter((f) => f.clave !== clave));
  }

  protected actualizarNombrePresentacion(clave: number, evento: Event): void {
    this.errorEnvio.set(null);
    const valor = (evento.target as HTMLInputElement).value.slice(0, this.maxPresentacion);
    this.presentaciones.update((actuales) =>
      actuales.map((f) => (f.clave === clave ? { ...f, nombre: valor } : f)),
    );
  }

  protected actualizarPrecioPresentacion(clave: number, evento: Event): void {
    this.errorEnvio.set(null);
    const valor = (evento.target as HTMLInputElement).value;
    this.presentaciones.update((actuales) =>
      actuales.map((f) => (f.clave === clave ? { ...f, precio: valor } : f)),
    );
  }

  protected actualizarNuevoAcompanamiento(evento: Event): void {
    this.nuevoAcompanamiento.set(
      (evento.target as HTMLInputElement).value.slice(0, this.maxAcompanamiento),
    );
  }

  protected agregarAcompanamiento(): void {
    if (!this.puedeAgregarAcompanamiento()) {
      return;
    }
    const limpio = this.nuevoAcompanamiento().trim().replace(/\s+/g, ' ');
    this.acompanamientos.update((actuales) => [...actuales, limpio]);
    this.nuevoAcompanamiento.set('');
  }

  protected quitarAcompanamiento(nombre: string): void {
    this.acompanamientos.update((actuales) => actuales.filter((a) => a !== nombre));
  }

  private armarPayload(actual: ProductoCarta | null): ProductoPayload | null {
    const nombreLimpio = this.nombre().trim();
    const cat = this.categoria();
    const cocina = this.requiereCocina();
    if (!nombreLimpio) {
      return null;
    }

    if (cat === 'BEBIDA') {
      const pres = this.presentacionesValidas();
      if (!pres) {
        return null;
      }
      return {
        nombre: nombreLimpio,
        categoria: 'BEBIDA',
        requiereCocina: cocina,
        ...(actual ? { activo: actual.activo } : {}),
        presentaciones: pres,
      };
    }

    const precioNum = this.precioValido();
    if (precioNum === null) {
      return null;
    }
    return {
      nombre: nombreLimpio,
      categoria: cat,
      precio: precioNum,
      requiereCocina: cocina,
      ...(actual ? { activo: actual.activo } : {}),
      ...(cat === 'PLATO' ? { acompanamientos: [...this.acompanamientos()] } : {}),
    };
  }

  protected async guardar(): Promise<void> {
    const actual = this.producto();
    const cuerpo = this.armarPayload(actual);
    if (!cuerpo || this.guardando()) {
      return;
    }

    this.guardando.set(true);
    this.errorEnvio.set(null);
    try {
      const peticion = actual
        ? this.http.put(rutaProducto(actual.id), cuerpo)
        : this.http.post(RUTA_PRODUCTOS, cuerpo);
      const crudo = await firstValueFrom(peticion);
      const guardado = leerProductoCarta(crudo);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(
        actual ? `${guardado.nombre}: cambios guardados` : `${guardado.nombre}: agregado a la carta`,
      );
      this.abierto.set(false);
      this.guardado.emit(guardado);
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorEnvio.set(texto);
      this.toast.error(texto);
    } finally {
      this.guardando.set(false);
    }
  }
}
