import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { ElementRef } from '@angular/core';
import { LucideCircleAlert } from '@lucide/angular';
import { NOMBRE_ROL } from '../../../../core/auth/sesion';
import { Boton } from '../../../../shared/ui/boton/boton';
import { BotonTema } from '../../../../shared/ui/boton-tema/boton-tema';
import { IndicadorPin } from '../../../../shared/ui/indicador-pin/indicador-pin';
import { Marca } from '../../../../shared/ui/marca/marca';
import { TecladoNumerico } from '../../../../shared/ui/teclado-numerico/teclado-numerico';
import type { Credenciales } from '../../data-access/login.service';
import type { UsuarioRecordado } from '../../data-access/ultimo-usuario';
import { PanelOceano } from '../panel-oceano/panel-oceano';

const LONGITUD_PIN = 4;

/**
 * Pantalla de ingreso (presentacional; LoginPage la conecta con la API).
 * Tablet horizontal y PC: dividida, formulario a la izquierda y panel oceano a la derecha.
 * Celular: franja de marca compacta arriba y el contenido centrado en el alto que queda (100dvh), con el mismo aire
 * sobre "Bienvenido" que bajo "Entrar" (mas la barra de gestos, safe areas). En pantallas bajas (iPhone SE) teclas de 64 px.
 *
 * Usuario: si el dispositivo recuerda al ultimo, se ofrece y solo se pide el PIN ("Cambiar" abre el campo).
 * PIN: vive aqui y nunca sale salvo en `entrar`, que se emite solo al escribir el 4.o digito. Los puntos quedan
 * llenos mientras responde la API y tras un fallo de red: "Entrar" reintenta. `errores` (PIN rechazado) los
 * sacude y los borra.
 */
@Component({
  selector: 'app-login-vista',
  imports: [Boton, BotonTema, IndicadorPin, Marca, TecladoNumerico, PanelOceano, LucideCircleAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col bg-fondo lg:grid lg:grid-cols-12' },
  template: `
    <app-panel-oceano class="block lg:hidden" [compacto]="true"
      ><app-boton-tema
    /></app-panel-oceano>

    <main
      class="relative -mt-6 flex flex-1 flex-col rounded-t-3xl bg-fondo px-seguro pt-5 pb-seguro-holgado lg:col-span-5 lg:mt-0 lg:items-center lg:justify-center lg:rounded-none lg:px-10"
    >
      <div
        class="mx-auto flex w-full max-w-teclado flex-1 flex-col justify-center gap-4 bajo:gap-3 sm:gap-5 lg:flex-none"
      >
        <div class="hidden lg:block"><app-marca [sobreFondoClaro]="true" /></div>
        <div>
          <!-- En pantallas bajas, con un error a la vista, el saludo cede su lugar (sigue para el lector). -->
          <h1
            class="text-2xl font-bold text-texto bajo:text-xl sm:text-4xl"
            [class.bajo:sr-only]="!!mensaje()"
          >
            Bienvenido
          </h1>
          @if (mensaje(); as texto) {
            <p
              role="alert"
              class="mt-1 flex items-start gap-2 font-semibold text-tinta-peligro bajo:mt-0"
              data-error
            >
              <svg lucideCircleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
              {{ texto }}
            </p>
          } @else {
            <!-- En pantallas bajas el campo y los puntos ya lo dicen: queda para el lector de pantalla. -->
            <p class="mt-1 text-texto-suave bajo:sr-only">
              {{
                cambiando()
                  ? 'Escribe tu usuario y tu PIN de 4 dígitos.'
                  : 'Escribe tu PIN de 4 dígitos.'
              }}
            </p>
          }
        </div>

        @if (cambiando()) {
          <div class="flex flex-col gap-2">
            <label for="login-usuario" class="text-sm font-semibold text-texto">Usuario</label>
            <input
              #campoUsuario
              id="login-usuario"
              name="username"
              type="text"
              autocomplete="username"
              autocapitalize="none"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="next"
              maxlength="30"
              class="min-h-toque rounded-xl bg-superficie px-4 text-lg text-texto ring-1 ring-borde-fuerte outline-none placeholder:text-texto-suave focus:ring-2 focus:ring-accion"
              placeholder="p. ej. mama"
              [value]="usuario()"
              [disabled]="cargando()"
              (input)="cambiarUsuario($event)"
              (keydown.enter)="campoUsuario.blur()"
            />
          </div>
        } @else if (recordado(); as r) {
          <div
            class="flex min-h-toque items-center gap-3 rounded-2xl bg-superficie p-2 pr-2 shadow-tarjeta ring-1 ring-borde-fuerte"
          >
            <span
              class="grid size-10 shrink-0 place-items-center rounded-full bg-accion font-display font-bold text-sobre-accion"
              aria-hidden="true"
              >{{ r.nombre.charAt(0).toLocaleUpperCase('es-PE') }}</span
            >
            <span class="flex min-w-0 flex-1 flex-col leading-tight">
              <span class="truncate font-semibold text-texto">{{ r.nombre }}</span>
              <span class="text-sm text-texto-suave">{{ nombreRol[r.rol] }}</span>
            </span>
            <button
              type="button"
              class="press min-h-toque shrink-0 rounded-xl px-3 font-semibold text-enlace hover:bg-superficie-alta"
              [disabled]="cargando()"
              (click)="otroUsuario()"
            >
              Cambiar<span class="sr-only"> de usuario</span>
            </button>
          </div>
        }

        <div
          class="flex flex-col gap-2.5 lg:gap-3 lg:rounded-xl lg:bg-superficie lg:p-4 lg:ring-1 lg:ring-borde"
        >
          @if (cambiando() && !hayUsuario()) {
            <p class="hidden text-center text-xs font-medium text-texto-suave lg:block">
              Primero escribe tu usuario para habilitar el teclado PIN
            </p>
          } @else {
            <p
              class="hidden text-center text-xs font-semibold tracking-wide text-texto-suave uppercase lg:block"
            >
              PIN de 4 dígitos
            </p>
          }
          <app-indicador-pin class="py-0.5" [cantidad]="pin().length" [errores]="errores()" />
          <app-teclado-numerico
            [deshabilitado]="!hayUsuario() || cargando()"
            (digito)="escribir($event)"
            (borrar)="pin.set(pin().slice(0, -1))"
            (limpiar)="pin.set('')"
          />
        </div>
        <button
          appBoton
          type="button"
          tamano="grande"
          [bloque]="true"
          class="mx-auto max-w-teclado bajo:min-h-14"
          [cargando]="cargando()"
          [deshabilitado]="!listo()"
          (click)="enviar()"
        >
          Entrar
        </button>
      </div>
    </main>

    <app-panel-oceano class="hidden lg:col-span-7 lg:block"><app-boton-tema /></app-panel-oceano>
  `,
})
export class LoginVista {
  /** Ultimo usuario de este dispositivo; null = hay que escribir el usuario. */
  readonly recordado = input<UsuarioRecordado | null>(null);
  readonly cargando = input(false);
  /** Contador de PIN rechazados (lo sube quien llama la API): sacude los puntos y borra el PIN. */
  readonly errores = input(0);
  /** Error a mostrar (PIN incorrecto, bloqueo, sin conexion); reemplaza al subtitulo. */
  readonly mensaje = input<string | null>(null);

  readonly entrar = output<Credenciales>();

  private readonly campoUsuario = viewChild<ElementRef<HTMLInputElement>>('campoUsuario');
  private readonly injector = inject(Injector);
  protected readonly nombreRol = NOMBRE_ROL;
  protected readonly cambiando = linkedSignal(() => this.recordado() === null);
  protected readonly usuario = linkedSignal(() => this.recordado()?.username ?? '');
  protected readonly pin = signal('');
  protected readonly hayUsuario = computed(() => this.usuario().trim().length > 0);
  protected readonly listo = computed(
    () => this.hayUsuario() && this.pin().length === LONGITUD_PIN,
  );

  constructor() {
    effect(() => {
      this.errores();
      untracked(() => this.pin.set(''));
    });
  }

  protected cambiarUsuario(evento: Event): void {
    this.usuario.set((evento.target as HTMLInputElement).value);
    this.pin.set('');
  }

  protected otroUsuario(): void {
    this.cambiando.set(true);
    this.usuario.set('');
    this.pin.set('');
    // El campo aparece en el siguiente render.
    afterNextRender(() => this.campoUsuario()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Al completar el 4.o digito se envia solo; "Entrar" queda de respaldo. */
  protected escribir(digito: string): void {
    if (this.cargando() || !this.hayUsuario() || this.pin().length >= LONGITUD_PIN) {
      return;
    }
    this.pin.update((p) => p + digito);
    if (this.pin().length === LONGITUD_PIN) {
      this.enviar();
    }
  }

  protected enviar(): void {
    if (!this.listo() || this.cargando()) {
      return;
    }
    this.entrar.emit({ username: this.usuario(), pin: this.pin() });
  }
}
