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
  LucideBan,
  LucideCheck,
  LucideChefHat,
  LucidePackage,
  LucidePlus,
  LucideRefreshCw,
  LucideSearch,
  LucideSlidersHorizontal,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { recargaEnCola } from '../../../../core/http/recarga';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { BadgeEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../../shared/util/formato-dinero';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  RUTA_PRODUCTOS_ADMIN,
  coincideBusquedaCarta,
  cuerpoCambiarActivo,
  etiquetaCategoria,
  leerProductoCarta,
  leerProductosCarta,
  rutaDisponibilidadProducto,
  rutaProducto,
  type CategoriaProducto,
  type ProductoCarta,
} from '../data-access/carta';
import { DialogoProducto } from '../ui/dialogo-producto/dialogo-producto';

type FiltroCarta = 'TODOS' | CategoriaProducto | 'AGOTADOS' | 'INACTIVOS';

/**
 * F-19: gestion de carta para ADMIN (`GET /productos?incluirInactivos=true`, `POST /productos`,
 * `PUT /productos/{id}`, `PATCH /productos/{id}/disponibilidad`, HU-03, HU-04, HU-05, HU-06).
 */
@Component({
  selector: 'app-carta-page',
  imports: [
    BadgeEstado,
    Boton,
    EstadoVacio,
    DialogoProducto,
    LucideBan,
    LucideCheck,
    LucideChefHat,
    LucidePackage,
    LucidePlus,
    LucideRefreshCw,
    LucideSearch,
    LucideSlidersHorizontal,
    LucideTriangleAlert,
    LucideX,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-0.5">
        <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Carta</h1>
        @if (lista(); as items) {
          <p class="text-sm text-texto-suave cifras" data-testid="resumen-carta">
            {{ resumenTexto(items) }}
          </p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button appBoton type="button" variante="secundario" (click)="productos.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Actualizar
        </button>
        <button appBoton type="button" variante="primario" (click)="abrirCrear()">
          <svg lucidePlus class="size-5 shrink-0" aria-hidden="true"></svg>
          Nuevo producto
        </button>
      </div>
    </div>

    @if (lista(); as items) {
      @if (items.length > 0) {
        <div class="flex flex-col gap-3">
          <div class="relative flex items-center">
            <svg
              lucideSearch
              class="pointer-events-none absolute left-3.5 size-5 text-texto-suave"
              aria-hidden="true"
            ></svg>
            <label for="buscar-carta" class="sr-only">Buscar en la carta</label>
            <input
              id="buscar-carta"
              type="search"
              autocomplete="off"
              placeholder="Buscar por nombre, presentación o acompañamiento…"
              class="min-h-toque w-full rounded-xl bg-superficie pr-12 pl-11 text-base text-texto shadow-tarjeta ring-1 ring-borde-fuerte focus:ring-2 focus:ring-foco"
              data-testid="buscador-carta"
              [value]="busqueda()"
              (input)="actualizarBusqueda($event)"
            />
            @if (busqueda().length > 0) {
              <button
                type="button"
                class="press absolute right-1 grid min-h-toque min-w-toque place-items-center rounded-xl text-texto-suave hover:bg-superficie-alta hover:text-texto"
                aria-label="Limpiar búsqueda"
                (click)="busqueda.set('')"
              >
                <svg lucideX class="size-5" aria-hidden="true"></svg>
              </button>
            }
          </div>

          <div
            role="group"
            aria-label="Filtrar productos por categoría o estado"
            class="flex flex-wrap gap-2"
            data-testid="filtros-carta"
          >
            @for (op of filtros; track op.valor) {
              <button
                type="button"
                class="press inline-flex min-h-toque items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold ring-1"
                [class]="
                  filtro() === op.valor
                    ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                    : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
                "
                [attr.aria-pressed]="filtro() === op.valor"
                (click)="filtro.set(op.valor)"
              >
                <span>{{ op.etiqueta }}</span>
                <span class="cifras">({{ conteoDe(items, op.valor) }})</span>
              </button>
            }
          </div>
        </div>
      }
    }

    @if (errorAccion(); as errAccion) {
      <div
        role="alert"
        class="flex items-start gap-2.5 rounded-2xl bg-tinte-peligro p-4 text-tinta-peligro ring-1 ring-trazo-peligro"
        data-testid="alerta-carta"
      >
        <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
        <p class="font-semibold">{{ errAccion }}</p>
      </div>
    }

    @if (productos.error(); as error) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
        <button appBoton type="button" variante="secundario" (click)="productos.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (lista(); as items) {
      @if (items.length === 0) {
        <app-estado-vacio
          titulo="La carta está vacía"
          descripcion="Agrega platos, bebidas o el táper para empezar a tomar pedidos."
        />
      } @else if (filtrados().length === 0) {
        <app-estado-vacio
          titulo="Sin coincidencias en la carta"
          descripcion="Prueba con otro término de búsqueda o cambia el filtro seleccionado."
        >
          @if (busqueda().trim().length > 0 || filtro() !== 'TODOS') {
            <button appBoton type="button" variante="secundario" (click)="limpiarFiltros()">
              Limpiar filtros
            </button>
          }
        </app-estado-vacio>
      } @else {
        <ul class="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="lista-carta">
          @for (p of filtrados(); track p.id) {
            <li
              class="flex flex-col justify-between gap-3 rounded-2xl p-4 shadow-tarjeta ring-1 ring-borde"
              [class]="p.activo ? 'bg-superficie' : 'bg-superficie-alta'"
              [attr.data-testid]="'producto-' + p.id"
            >
              <div class="flex flex-col gap-2.5">
                <div class="flex items-start justify-between gap-3">
                  <div class="flex min-w-0 flex-col gap-1">
                    <h2 class="text-lg font-bold leading-snug text-texto">{{ p.nombre }}</h2>
                    <div class="flex flex-wrap items-center gap-1.5 text-sm text-texto-suave">
                      <span class="rounded-lg bg-superficie-alta px-2 py-0.5 font-semibold text-texto ring-1 ring-borde">
                        {{ categoriaDe(p) }}
                      </span>
                      <span>·</span>
                      @if (p.requiereCocina) {
                        <span class="inline-flex items-center gap-1 font-medium text-texto">
                          <svg lucideChefHat class="size-4 shrink-0 text-enlace" aria-hidden="true"></svg>
                          Pasa a cocina
                        </span>
                      } @else {
                        <span class="inline-flex items-center gap-1">
                          <svg lucidePackage class="size-4 shrink-0" aria-hidden="true"></svg>
                          Directo, sin cocina
                        </span>
                      }
                    </div>
                  </div>

                  @if (!p.activo) {
                    <app-badge-estado tono="neutro">Inactivo</app-badge-estado>
                  } @else if (p.disponible) {
                    <app-badge-estado tono="libre">Disponible</app-badge-estado>
                  } @else {
                    <app-badge-estado tono="peligro">Agotado</app-badge-estado>
                  }
                </div>

                @if (p.categoria === 'BEBIDA') {
                  <ul class="flex flex-wrap gap-1.5" aria-label="Presentaciones">
                    @for (pres of p.presentaciones; track pres.id) {
                      <li
                        class="rounded-xl bg-superficie-alta px-2.5 py-1 text-sm font-semibold text-texto ring-1 ring-borde cifras"
                      >
                        {{ pres.nombre }} · {{ soles(pres.precio) }}
                      </li>
                    }
                  </ul>
                } @else if (p.precio !== null) {
                  <p class="font-display text-xl font-bold text-texto cifras">
                    {{ soles(p.precio) }}
                  </p>
                }

                @if (p.acompanamientos.length > 0) {
                  <p class="text-sm text-texto-suave">
                    Con: {{ nombresAcompanamientos(p) }}
                  </p>
                }
              </div>

              <div class="flex flex-wrap items-center justify-end gap-2 border-t border-borde pt-3">
                @if (p.activo) {
                  <button
                    appBoton
                    type="button"
                    [variante]="p.disponible ? 'secundario' : 'exito'"
                    [attr.aria-label]="
                      (p.disponible ? 'Marcar agotado ' : 'Marcar disponible ') + p.nombre
                    "
                    [cargando]="procesandoId() === p.id && accionActual() === 'disponibilidad'"
                    [deshabilitado]="procesandoId() !== null && procesandoId() !== p.id"
                    (click)="cambiarDisponibilidad(p, !p.disponible)"
                  >
                    @if (p.disponible) {
                      <svg lucideBan class="size-4 shrink-0" aria-hidden="true"></svg>
                      Marcar agotado
                    } @else {
                      <svg lucideCheck class="size-4 shrink-0" aria-hidden="true"></svg>
                      Marcar disponible
                    }
                  </button>
                }

                <button
                  appBoton
                  type="button"
                  variante="secundario"
                  [attr.aria-label]="'Editar ' + p.nombre"
                  [deshabilitado]="procesandoId() !== null"
                  (click)="abrirEditar(p)"
                >
                  <svg lucideSlidersHorizontal class="size-4 shrink-0" aria-hidden="true"></svg>
                  Editar
                </button>

                @if (p.activo) {
                  <button
                    appBoton
                    type="button"
                    variante="peligro"
                    [attr.aria-label]="'Dar de baja ' + p.nombre"
                    [cargando]="procesandoId() === p.id && accionActual() === 'activo'"
                    [deshabilitado]="procesandoId() !== null && procesandoId() !== p.id"
                    (click)="cambiarActivo(p, false)"
                  >
                    Dar de baja
                  </button>
                } @else {
                  <button
                    appBoton
                    type="button"
                    variante="primario"
                    [attr.aria-label]="'Reactivar ' + p.nombre"
                    [cargando]="procesandoId() === p.id && accionActual() === 'activo'"
                    [deshabilitado]="procesandoId() !== null && procesandoId() !== p.id"
                    (click)="cambiarActivo(p, true)"
                  >
                    <svg lucideCheck class="size-4 shrink-0" aria-hidden="true"></svg>
                    Reactivar
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }
    } @else {
      <div aria-busy="true" data-testid="cargando-carta">
        <p class="sr-only">Cargando carta</p>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
          @for (n of [1, 2, 3, 4]; track n) {
            <div class="shimmer h-36 rounded-2xl bg-esqueleto"></div>
          }
        </div>
      </div>
    }

    <app-dialogo-producto
      [(abierto)]="dialogoAbierto"
      [producto]="productoEditando()"
      (guardado)="alGuardar()"
    />
  `,
})
export class CartaPage {
  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly tiempoReal = inject(TiempoRealService);

  protected readonly productos = httpResource(() => RUTA_PRODUCTOS_ADMIN, {
    parse: leerProductosCarta,
  });

  protected readonly filtros: readonly { readonly valor: FiltroCarta; readonly etiqueta: string }[] =
    [
      { valor: 'TODOS', etiqueta: 'Activos' },
      { valor: 'PLATO', etiqueta: 'Platos' },
      { valor: 'BEBIDA', etiqueta: 'Bebidas' },
      { valor: 'TAPER', etiqueta: 'Táper' },
      { valor: 'AGOTADOS', etiqueta: 'Agotados' },
      { valor: 'INACTIVOS', etiqueta: 'Inactivos' },
    ];

  protected readonly filtro = signal<FiltroCarta>('TODOS');
  protected readonly busqueda = signal('');
  protected readonly dialogoAbierto = signal(false);
  protected readonly productoEditando = signal<ProductoCarta | null>(null);
  protected readonly procesandoId = signal<number | null>(null);
  protected readonly accionActual = signal<'disponibilidad' | 'activo' | null>(null);
  protected readonly errorAccion = signal<string | null>(null);

  protected readonly lista = computed<ProductoCarta[] | undefined>(() =>
    this.productos.hasValue() ? this.productos.value() : undefined,
  );

  protected readonly filtrados = computed<ProductoCarta[]>(() => {
    const items = this.lista() ?? [];
    const actual = this.filtro();
    const consulta = this.busqueda();
    let porFiltro: ProductoCarta[];
    if (actual === 'INACTIVOS') {
      porFiltro = items.filter((p) => !p.activo);
    } else if (actual === 'AGOTADOS') {
      porFiltro = items.filter((p) => p.activo && !p.disponible);
    } else {
      const activos = items.filter((p) => p.activo);
      porFiltro = actual === 'TODOS' ? activos : activos.filter((p) => p.categoria === actual);
    }
    return porFiltro.filter((p) => coincideBusquedaCarta(p, consulta));
  });

  constructor() {
    const recargar = recargaEnCola(this.productos);
    const dejarCocina = this.tiempoReal.escuchar('/topic/cocina', (m) => {
      if ('tipo' in m && (m.tipo === 'PRODUCTO_AGOTADO' || m.tipo === 'PRODUCTO_DISPONIBLE')) {
        recargar();
      }
    });
    const dejarResync = this.tiempoReal.alResincronizar(recargar);
    inject(DestroyRef).onDestroy(() => {
      dejarCocina();
      dejarResync();
    });
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }

  protected categoriaDe(p: ProductoCarta): string {
    return etiquetaCategoria(p.categoria);
  }

  protected nombresAcompanamientos(p: ProductoCarta): string {
    return p.acompanamientos.map((a) => a.nombre).join(', ');
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }

  protected conteoDe(items: readonly ProductoCarta[], filtro: FiltroCarta): number {
    if (filtro === 'INACTIVOS') {
      return items.filter((p) => !p.activo).length;
    }
    if (filtro === 'AGOTADOS') {
      return items.filter((p) => p.activo && !p.disponible).length;
    }
    const activos = items.filter((p) => p.activo);
    return filtro === 'TODOS' ? activos.length : activos.filter((p) => p.categoria === filtro).length;
  }

  protected actualizarBusqueda(evento: Event): void {
    this.busqueda.set((evento.target as HTMLInputElement).value);
  }

  protected limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtro.set('TODOS');
  }

  protected resumenTexto(items: readonly ProductoCarta[]): string {
    const activos = items.filter((p) => p.activo);
    const agotados = activos.filter((p) => !p.disponible).length;
    const inactivos = items.length - activos.length;
    return `${activos.length} ${activos.length === 1 ? 'activo' : 'activos'} · ${agotados} ${
      agotados === 1 ? 'agotado' : 'agotados'
    } · ${inactivos} ${inactivos === 1 ? 'inactivo' : 'inactivos'}`;
  }

  protected abrirCrear(): void {
    this.errorAccion.set(null);
    this.productoEditando.set(null);
    this.dialogoAbierto.set(true);
  }

  protected abrirEditar(producto: ProductoCarta): void {
    this.errorAccion.set(null);
    this.productoEditando.set(producto);
    this.dialogoAbierto.set(true);
  }

  protected alGuardar(): void {
    this.errorAccion.set(null);
    this.productos.reload();
  }

  protected async cambiarDisponibilidad(
    producto: ProductoCarta,
    disponible: boolean,
  ): Promise<void> {
    if (this.procesandoId() !== null) {
      return;
    }
    this.procesandoId.set(producto.id);
    this.accionActual.set('disponibilidad');
    this.errorAccion.set(null);
    try {
      const crudo = await firstValueFrom(
        this.http.patch(rutaDisponibilidadProducto(producto.id), { disponible }),
      );
      const actualizado = leerProductoCarta(crudo);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(
        actualizado.disponible
          ? `${actualizado.nombre}: disponible otra vez`
          : `${actualizado.nombre}: marcado agotado`,
      );
      this.productos.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorAccion.set(texto);
      this.toast.error(texto);
    } finally {
      this.procesandoId.set(null);
      this.accionActual.set(null);
    }
  }

  protected async cambiarActivo(producto: ProductoCarta, activo: boolean): Promise<void> {
    if (this.procesandoId() !== null) {
      return;
    }
    this.procesandoId.set(producto.id);
    this.accionActual.set('activo');
    this.errorAccion.set(null);
    try {
      const cuerpo = cuerpoCambiarActivo(producto, activo);
      const crudo = await firstValueFrom(this.http.put(rutaProducto(producto.id), cuerpo));
      const actualizado = leerProductoCarta(crudo);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(
        actualizado.activo
          ? `${actualizado.nombre}: reactivado en la carta`
          : `${actualizado.nombre}: dado de baja`,
      );
      this.productos.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorAccion.set(texto);
      this.toast.error(texto);
    } finally {
      this.procesandoId.set(null);
      this.accionActual.set(null);
    }
  }
}
