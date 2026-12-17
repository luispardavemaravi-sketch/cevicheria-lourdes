import { HttpClient, httpResource } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  LucideCheck,
  LucideKeyRound,
  LucidePlus,
  LucidePowerOff,
  LucideRefreshCw,
  LucideSearch,
  LucideShield,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../../core/auth/auth.store';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { BadgeEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { coincideBusqueda } from '../../../../shared/util/busqueda';
import { VIBRACION, vibrar } from '../../../../shared/util/haptica';
import {
  RUTA_USUARIOS_LISTA,
  etiquetaRol,
  leerUsuario,
  leerUsuarios,
  rutaUsuario,
  type UsuarioItem,
} from '../data-access/usuarios';
import { DialogoCrearUsuario } from '../ui/dialogo-crear-usuario/dialogo-crear-usuario';
import { DialogoPin } from '../ui/dialogo-pin/dialogo-pin';

type FiltroUsuarios = 'TODOS' | 'ACTIVOS' | 'INACTIVOS';

/**
 * F-21: gestion de usuarios para ADMIN (`GET/POST /usuarios`, `PATCH /usuarios/{id}`, HU-02).
 * Permite listar activos e inactivos, crear usuarios, cambiar su PIN (con teclado numerico oculto)
 * y desactivar/reactivar manejando el rechazo 409 ULTIMO_ADMIN.
 */
@Component({
  selector: 'app-usuarios-page',
  imports: [
    BadgeEstado,
    Boton,
    EstadoVacio,
    DialogoCrearUsuario,
    DialogoPin,
    LucideCheck,
    LucideKeyRound,
    LucidePlus,
    LucidePowerOff,
    LucideRefreshCw,
    LucideSearch,
    LucideShield,
    LucideTriangleAlert,
    LucideX,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-5' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-0.5">
        <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Usuarios</h1>
        @if (lista(); as items) {
          <p class="text-sm text-texto-suave cifras" data-testid="resumen-usuarios">
            {{ activos() }} {{ activos() === 1 ? 'activo' : 'activos' }} ·
            {{ items.length - activos() }} {{ items.length - activos() === 1 ? 'inactivo' : 'inactivos' }}
          </p>
        }
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button appBoton type="button" variante="secundario" (click)="usuarios.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Actualizar
        </button>
        <button appBoton type="button" variante="primario" (click)="abrirCrear()">
          <svg lucidePlus class="size-5 shrink-0" aria-hidden="true"></svg>
          Nuevo usuario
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
            <label for="buscar-usuarios" class="sr-only">Buscar usuarios por nombre o usuario</label>
            <input
              id="buscar-usuarios"
              type="search"
              autocomplete="off"
              placeholder="Buscar por nombre o @usuario…"
              class="min-h-toque w-full rounded-xl bg-superficie pr-12 pl-11 text-base text-texto shadow-tarjeta ring-1 ring-borde-fuerte focus:ring-2 focus:ring-foco"
              data-testid="buscador-usuarios"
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
            aria-label="Filtrar usuarios por estado"
            class="flex flex-wrap gap-2"
            data-testid="filtros-usuarios"
          >
            @for (op of filtros; track op.valor) {
              <button
                type="button"
                class="press inline-flex min-h-toque items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold ring-1"
                [class]="
                  filtro() === op.valor
                    ? 'bg-superficie-alta text-texto ring-2 ring-enlace'
                    : 'bg-superficie text-texto-suave ring-borde hover:bg-superficie-alta hover:text-texto'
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
        data-testid="alerta-usuarios"
      >
        <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
        <p class="font-semibold">{{ errAccion }}</p>
      </div>
    }

    @if (usuarios.error(); as error) {
      <div
        role="alert"
        class="flex flex-col items-start gap-3 rounded-2xl bg-tinte-peligro p-4 ring-1 ring-trazo-peligro"
      >
        <p class="font-semibold text-tinta-peligro">{{ mensaje(error) }}</p>
        <button appBoton type="button" variante="secundario" (click)="usuarios.reload()">
          <svg lucideRefreshCw class="size-5 shrink-0" aria-hidden="true"></svg>
          Reintentar
        </button>
      </div>
    } @else if (lista(); as items) {
      @if (items.length === 0) {
        <app-estado-vacio
          titulo="No hay usuarios registrados"
          descripcion="Crea un usuario para habilitar el acceso del personal."
        />
      } @else if (visibles().length === 0) {
        <app-estado-vacio
          titulo="Sin coincidencias"
          descripcion="Ningún usuario coincide con el filtro o la búsqueda actual."
        />
      } @else {
        <div class="lg:overflow-hidden lg:rounded-xl lg:bg-superficie lg:ring-1 lg:ring-borde">
        <div
          class="hidden grid-cols-12 items-center gap-4 border-b border-borde bg-superficie-alta px-4 py-2.5 text-xs font-semibold tracking-wide text-texto-suave uppercase lg:grid"
          aria-hidden="true"
        >
          <span class="col-span-4">Usuario</span>
          <span class="col-span-3">Rol</span>
          <span class="col-span-2">Estado</span>
          <span class="col-span-3 text-right">Acciones</span>
        </div>
        <ul
          class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-1 lg:gap-0 lg:divide-y lg:divide-borde"
          data-testid="lista-usuarios"
        >
          @for (u of visibles(); track u.id) {
            <li
              class="grid grid-cols-12 items-center gap-x-3 gap-y-2 rounded-xl p-3.5 ring-1 ring-borde lg:gap-x-4 lg:rounded-none lg:px-4 lg:py-2 lg:ring-0"
              [class]="u.activo ? 'bg-superficie' : 'bg-superficie-alta'"
              [attr.data-testid]="'usuario-' + u.id"
            >
              <div class="col-span-8 flex min-w-0 flex-col gap-0.5 lg:col-span-4">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="truncate text-base font-bold text-texto">{{ u.nombre }}</h2>
                  @if (u.id === miId()) {
                    <span
                      class="rounded-full bg-tinte-info px-2 py-0.5 text-xs font-semibold text-tinta-info"
                    >
                      Tú
                    </span>
                  }
                </div>
                <p class="truncate text-sm text-texto-suave">&#64;{{ u.username }}</p>
              </div>

              <div class="col-span-4 justify-self-end lg:order-3 lg:col-span-2 lg:justify-self-start">
                <app-badge-estado [tono]="u.activo ? 'libre' : 'neutro'">
                  {{ u.activo ? 'Activo' : 'Inactivo' }}
                </app-badge-estado>
              </div>

              <p
                class="col-span-12 inline-flex min-w-0 items-center gap-1.5 truncate text-sm font-medium text-texto lg:order-2 lg:col-span-3"
              >
                @if (u.rol === 'ADMIN') {
                  <svg lucideShield class="size-3.5 shrink-0 text-enlace" aria-hidden="true"></svg>
                }
                <span class="truncate">{{ rolDe(u) }}</span>
              </p>

              <div
                class="col-span-12 flex flex-row flex-wrap items-center justify-end gap-2 border-t border-borde pt-2.5 lg:order-4 lg:col-span-3 lg:flex-nowrap lg:shrink-0 lg:border-t-0 lg:pt-0"
              >
                <button
                  appBoton
                  type="button"
                  variante="secundario"
                  class="min-w-toque shrink-0 whitespace-nowrap lg:px-3"
                  title="Cambiar PIN"
                  [attr.aria-label]="'Cambiar PIN de ' + u.nombre"
                  [deshabilitado]="cambiandoEstado() === u.id"
                  (click)="abrirPin(u)"
                >
                  <svg lucideKeyRound class="size-4 shrink-0" aria-hidden="true"></svg>
                  <span class="lg:sr-only xl:not-sr-only">Cambiar PIN</span>
                </button>
                @if (u.activo) {
                  <button
                    appBoton
                    type="button"
                    [variante]="u.id === miId() ? 'fantasma' : 'secundario'"
                    class="min-w-toque shrink-0 whitespace-nowrap lg:px-3"
                    [attr.title]="u.id === miId() ? 'Tu cuenta activa' : 'Desactivar'"
                    [attr.aria-label]="'Desactivar a ' + u.nombre"
                    [cargando]="cambiandoEstado() === u.id"
                    [deshabilitado]="cambiandoEstado() !== null && cambiandoEstado() !== u.id"
                    (click)="cambiarActivo(u, false)"
                  >
                    <svg
                      lucidePowerOff
                      class="size-4 shrink-0"
                      [class]="u.id === miId() ? 'text-texto-suave' : 'text-tinta-peligro'"
                      aria-hidden="true"
                    ></svg>
                    <span class="lg:sr-only xl:not-sr-only">Desactivar</span>
                  </button>
                } @else {
                  <button
                    appBoton
                    type="button"
                    variante="exito"
                    class="min-w-toque shrink-0 whitespace-nowrap lg:px-3"
                    title="Reactivar"
                    [attr.aria-label]="'Reactivar a ' + u.nombre"
                    [cargando]="cambiandoEstado() === u.id"
                    [deshabilitado]="cambiandoEstado() !== null && cambiandoEstado() !== u.id"
                    (click)="cambiarActivo(u, true)"
                  >
                    <svg lucideCheck class="size-4 shrink-0" aria-hidden="true"></svg>
                    <span class="lg:sr-only xl:not-sr-only">Reactivar</span>
                  </button>
                }
              </div>
            </li>
          }
        </ul>
        </div>
      }
    } @else {
      <div aria-busy="true" data-testid="cargando-usuarios">
        <p class="sr-only">Cargando usuarios</p>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2" aria-hidden="true">
          @for (n of [1, 2, 3, 4]; track n) {
            <div class="shimmer h-32 rounded-2xl bg-esqueleto"></div>
          }
        </div>
      </div>
    }

    <app-dialogo-crear-usuario [(abierto)]="crearAbierto" (creado)="alCrear()" />

    <app-dialogo-pin
      [usuario]="usuarioPin()"
      [(abierto)]="pinAbierto"
      (guardado)="alGuardarPin()"
    />
  `,
})
export class UsuariosPage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthStore);
  private readonly toast = inject(ToastService);

  protected readonly usuarios = httpResource(() => RUTA_USUARIOS_LISTA, { parse: leerUsuarios });
  protected readonly filtros: readonly { valor: FiltroUsuarios; etiqueta: string }[] = [
    { valor: 'ACTIVOS', etiqueta: 'Activos' },
    { valor: 'INACTIVOS', etiqueta: 'Inactivos' },
    { valor: 'TODOS', etiqueta: 'Todos' },
  ];
  protected readonly filtro = signal<FiltroUsuarios>('TODOS');
  protected readonly busqueda = signal('');
  protected readonly crearAbierto = signal(false);
  protected readonly pinAbierto = signal(false);
  protected readonly usuarioPin = signal<UsuarioItem | null>(null);
  protected readonly cambiandoEstado = signal<number | null>(null);
  protected readonly errorAccion = signal<string | null>(null);

  protected readonly miId = computed(() => this.auth.sesion()?.usuarioId ?? null);
  protected readonly lista = computed<UsuarioItem[] | undefined>(() =>
    this.usuarios.hasValue() ? this.usuarios.value() : undefined,
  );
  protected readonly activos = computed(
    () => (this.lista() ?? []).filter((u) => u.activo).length,
  );
  protected readonly visibles = computed<UsuarioItem[]>(() => {
    const estado = this.filtro();
    const consulta = this.busqueda();
    return (this.lista() ?? []).filter((u) => {
      const pasaEstado =
        estado === 'TODOS' || (estado === 'ACTIVOS' ? u.activo : !u.activo);
      return (
        pasaEstado &&
        coincideBusqueda(consulta, u.nombre, u.username, `@${u.username}`, etiquetaRol(u.rol))
      );
    });
  });

  protected actualizarBusqueda(evento: Event): void {
    this.busqueda.set((evento.target as HTMLInputElement).value);
  }

  protected conteoDe(items: readonly UsuarioItem[], valor: FiltroUsuarios): number {
    if (valor === 'ACTIVOS') {
      return items.filter((u) => u.activo).length;
    }
    if (valor === 'INACTIVOS') {
      return items.filter((u) => !u.activo).length;
    }
    return items.length;
  }

  protected abrirCrear(): void {
    this.errorAccion.set(null);
    this.crearAbierto.set(true);
  }

  protected alCrear(): void {
    this.usuarios.reload();
  }

  protected abrirPin(u: UsuarioItem): void {
    this.errorAccion.set(null);
    this.usuarioPin.set(u);
    this.pinAbierto.set(true);
  }

  protected alGuardarPin(): void {
    this.usuarios.reload();
  }

  protected async cambiarActivo(u: UsuarioItem, activo: boolean): Promise<void> {
    if (this.cambiandoEstado() !== null) {
      return;
    }
    this.cambiandoEstado.set(u.id);
    this.errorAccion.set(null);
    try {
      const crudo = await firstValueFrom(this.http.patch(rutaUsuario(u.id), { activo }));
      const actualizado = leerUsuario(crudo);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(
        actualizado.activo
          ? `${actualizado.nombre} reactivado`
          : `${actualizado.nombre} desactivado`,
      );
      this.usuarios.reload();
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorAccion.set(texto);
      this.toast.error(texto);
    } finally {
      this.cambiandoEstado.set(null);
    }
  }

  protected rolDe(u: UsuarioItem): string {
    return etiquetaRol(u.rol);
  }

  protected mensaje(error: unknown): string {
    return mensajeDeError(error);
  }
}
