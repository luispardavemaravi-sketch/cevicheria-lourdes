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
  LucideShield,
  LucideTriangleAlert,
} from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { AuthStore } from '../../../../core/auth/auth.store';
import { mensajeDeError } from '../../../../core/errores/mensajes';
import { BadgeEstado } from '../../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../../shared/ui/boton/boton';
import { EstadoVacio } from '../../../../shared/ui/estado-vacio/estado-vacio';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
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
    LucideShield,
    LucideTriangleAlert,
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
      } @else {
        <div
          class="hidden grid-cols-12 items-center gap-4 px-4 text-sm font-semibold text-texto-suave lg:grid"
          aria-hidden="true"
        >
          <span class="col-span-4">Usuario</span>
          <span class="col-span-3">Rol</span>
          <span class="col-span-2">Estado</span>
          <span class="col-span-3 text-right">Acciones</span>
        </div>
        <ul
          class="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-1 lg:gap-1.5"
          data-testid="lista-usuarios"
        >
          @for (u of items; track u.id) {
            <li
              class="grid grid-cols-12 items-center gap-x-3 gap-y-2.5 rounded-2xl p-4 shadow-tarjeta ring-1 ring-borde lg:gap-x-4 lg:rounded-xl lg:px-4 lg:py-1.5"
              [class]="u.activo ? 'bg-superficie' : 'bg-superficie-alta'"
              [attr.data-testid]="'usuario-' + u.id"
            >
              <div class="col-span-8 flex min-w-0 flex-col gap-0.5 lg:col-span-4">
                <div class="flex flex-wrap items-center gap-2">
                  <h2 class="truncate text-lg font-bold text-texto lg:text-base">{{ u.nombre }}</h2>
                  @if (u.id === miId()) {
                    <span
                      class="rounded-full bg-tinte-info px-2.5 py-0.5 text-sm font-semibold text-tinta-info"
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
                class="col-span-12 inline-flex items-center gap-1 text-sm font-medium text-texto lg:order-2 lg:col-span-3"
              >
                @if (u.rol === 'ADMIN') {
                  <svg lucideShield class="size-3.5 shrink-0 text-enlace" aria-hidden="true"></svg>
                }
                {{ rolDe(u) }}
              </p>

              <div
                class="col-span-12 flex flex-wrap items-center justify-end gap-2 border-t border-borde pt-3 lg:order-4 lg:col-span-3 lg:border-t-0 lg:pt-0"
              >
                <button
                  appBoton
                  type="button"
                  variante="secundario"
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
                    variante="peligro-suave"
                    [attr.aria-label]="'Desactivar a ' + u.nombre"
                    [cargando]="cambiandoEstado() === u.id"
                    [deshabilitado]="cambiandoEstado() !== null && cambiandoEstado() !== u.id"
                    (click)="cambiarActivo(u, false)"
                  >
                    <svg lucidePowerOff class="size-4 shrink-0" aria-hidden="true"></svg>
                    <span class="lg:sr-only xl:not-sr-only">Desactivar</span>
                  </button>
                } @else {
                  <button
                    appBoton
                    type="button"
                    variante="exito"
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
