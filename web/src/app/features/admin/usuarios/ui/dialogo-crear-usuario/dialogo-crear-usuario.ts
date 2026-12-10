import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { LucidePlus } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import type { Rol } from '../../../../../core/auth/sesion';
import { mensajeDeError } from '../../../../../core/errores/mensajes';
import { Boton } from '../../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../../shared/ui/dialogo/dialogo';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../../shared/util/haptica';
import {
  LONGITUD_PIN,
  MAX_NOMBRE_USUARIO,
  MAX_USERNAME,
  ROLES_USUARIO,
  RUTA_USUARIOS,
  esPinValido,
  leerUsuario,
  normalizarUsername,
  type UsuarioItem,
} from '../../data-access/usuarios';

/**
 * F-21: modal para crear un nuevo usuario (`POST /usuarios`, HU-02).
 * El PIN nunca se muestra en claro salvo que el administrador pulse Mostrar/Ocultar.
 */
@Component({
  selector: 'app-dialogo-crear-usuario',
  imports: [Dialogo, Boton, LucidePlus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      titulo="Nuevo usuario"
      descripcion="El PIN de 4 dígitos le permitirá entrar desde su equipo."
      modo="hoja"
      [cerrarAlTocarFondo]="false"
      [(abierto)]="abierto"
    >
      <div class="flex flex-col gap-3">
        @if (errorEnvio(); as errEnvio) {
          <div
            role="alert"
            class="rounded-xl bg-tinte-peligro p-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
            data-testid="error-crear-usuario"
          >
            {{ errEnvio }}
          </div>
        }

        <div class="flex flex-col gap-1">
          <label for="usuario-nombre" class="text-sm font-semibold text-texto">
            Nombre completo
          </label>
          <input
            id="usuario-nombre"
            type="text"
            [maxLength]="maxNombre"
            autocomplete="off"
            placeholder="Ej. Diego Quispe"
            class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
            [value]="nombre()"
            [disabled]="creando()"
            (input)="actualizarNombre($event)"
          />
        </div>

        <div class="flex flex-col gap-1">
          <label for="usuario-username" class="text-sm font-semibold text-texto">
            Usuario
          </label>
          <input
            id="usuario-username"
            type="text"
            [maxLength]="maxUsername"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            placeholder="Ej. diego"
            class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
            [value]="username()"
            [disabled]="creando()"
            (input)="actualizarUsername($event)"
          />
          <p class="text-sm text-texto-suave">
            De 3 a 30 letras en minúscula, números, punto o guion, sin espacios.
          </p>
        </div>

        <fieldset class="flex flex-col gap-1.5">
          <legend class="text-sm font-semibold text-texto">Rol</legend>
          <div class="grid grid-cols-3 gap-2">
            @for (opcion of roles; track opcion.valor) {
              <button
                type="button"
                class="press flex min-h-toque items-center justify-center rounded-xl px-2 text-sm font-semibold ring-1"
                [class]="
                  rol() === opcion.valor
                    ? 'bg-accion text-sobre-accion ring-accion shadow-tarjeta'
                    : 'bg-superficie text-texto ring-borde-fuerte hover:bg-superficie-alta'
                "
                [attr.aria-pressed]="rol() === opcion.valor"
                [disabled]="creando()"
                (click)="elegirRol(opcion.valor)"
              >
                {{ opcion.etiqueta }}
              </button>
            }
          </div>
          <p class="text-sm text-texto-suave">{{ descripcionRol() }}</p>
        </fieldset>

        <div class="flex flex-col gap-1">
          <label for="usuario-pin" class="text-sm font-semibold text-texto">
            PIN inicial (4 dígitos)
          </label>
          <input
            id="usuario-pin"
            type="password"
            inputmode="numeric"
            [maxLength]="longitudPin"
            autocomplete="new-password"
            placeholder="••••"
            class="min-h-toque w-full rounded-xl bg-superficie-alta px-3.5 text-lg tracking-widest text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco cifras"
            [value]="pin()"
            [disabled]="creando()"
            (input)="actualizarPin($event)"
          />
        </div>
      </div>

      <ng-container acciones>
        <button
          appBoton
          type="button"
          variante="secundario"
          [deshabilitado]="creando()"
          (click)="abierto.set(false)"
        >
          Cancelar
        </button>
        <button
          appBoton
          type="button"
          variante="primario"
          [cargando]="creando()"
          [deshabilitado]="!puedeCrear()"
          (click)="crear()"
        >
          <svg lucidePlus class="size-5 shrink-0" aria-hidden="true"></svg>
          Crear usuario
        </button>
      </ng-container>
    </app-dialogo>
  `,
})
export class DialogoCrearUsuario {
  readonly abierto = model(false);
  readonly creado = output<UsuarioItem>();

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  protected readonly maxNombre = MAX_NOMBRE_USUARIO;
  protected readonly maxUsername = MAX_USERNAME;
  protected readonly longitudPin = LONGITUD_PIN;
  protected readonly roles = ROLES_USUARIO;

  protected readonly nombre = signal('');
  protected readonly username = signal('');
  protected readonly rol = signal<Rol>('MOZO');
  protected readonly pin = signal('');
  protected readonly creando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);

  protected readonly descripcionRol = computed(
    () => this.roles.find((r) => r.valor === this.rol())?.descripcion ?? '',
  );
  protected readonly puedeCrear = computed(
    () =>
      !this.creando() &&
      this.nombre().trim().length > 0 &&
      normalizarUsername(this.username()).length > 0 &&
      esPinValido(this.pin()),
  );

  constructor() {
    effect(() => {
      if (this.abierto()) {
        untracked(() => this.reiniciar());
      }
    });
  }

  private reiniciar(): void {
    this.nombre.set('');
    this.username.set('');
    this.rol.set('MOZO');
    this.pin.set('');
    this.errorEnvio.set(null);
  }

  protected actualizarNombre(evento: Event): void {
    this.errorEnvio.set(null);
    this.nombre.set((evento.target as HTMLInputElement).value.slice(0, this.maxNombre));
  }

  protected actualizarUsername(evento: Event): void {
    this.errorEnvio.set(null);
    this.username.set((evento.target as HTMLInputElement).value.slice(0, this.maxUsername));
  }

  protected elegirRol(rol: Rol): void {
    this.errorEnvio.set(null);
    this.rol.set(rol);
  }

  protected actualizarPin(evento: Event): void {
    this.errorEnvio.set(null);
    const limpio = (evento.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, this.longitudPin);
    (evento.target as HTMLInputElement).value = limpio;
    this.pin.set(limpio);
  }

  protected async crear(): Promise<void> {
    if (!this.puedeCrear()) {
      return;
    }
    const cuerpo = {
      nombre: this.nombre().trim(),
      username: normalizarUsername(this.username()),
      pin: this.pin(),
      rol: this.rol(),
    };

    this.creando.set(true);
    this.errorEnvio.set(null);
    try {
      const crudo = await firstValueFrom(this.http.post(RUTA_USUARIOS, cuerpo));
      const usuario = leerUsuario(crudo);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(`Usuario ${usuario.nombre} creado`);
      this.abierto.set(false);
      this.creado.emit(usuario);
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorEnvio.set(texto);
      this.toast.error(texto);
    } finally {
      this.creando.set(false);
    }
  }
}
