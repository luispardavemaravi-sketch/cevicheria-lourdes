import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Boton } from '../../../../shared/ui/boton/boton';
import { IndicadorPin } from '../../../../shared/ui/indicador-pin/indicador-pin';
import { Marca } from '../../../../shared/ui/marca/marca';
import { TecladoNumerico } from '../../../../shared/ui/teclado-numerico/teclado-numerico';
import { PanelOceano } from '../panel-oceano/panel-oceano';

export interface UsuarioLogin {
  readonly username: string;
  readonly nombre: string;
  /** Texto corto del rol para reconocerse ("Caja", "Cocina", "Mozo"). */
  readonly rol: string;
}

export interface CredencialesLogin {
  readonly username: string;
  readonly pin: string;
}

const LONGITUD_PIN = 4;

/**
 * Pantalla de ingreso (presentacional; la pagina de F-05 la conecta con la API).
 * Tablet horizontal y PC: dividida, formulario a la izquierda y panel oceano a la derecha.
 * Celular: franja de marca arriba y el PIN abajo, al alcance del pulgar.
 *
 * El PIN vive aqui y nunca sale salvo en `entrar`, que se emite solo al escribir el 4.o digito. Los puntos quedan
 * llenos mientras responde la API: "Entrar" es el respaldo para reintentar (p. ej. tras un corte de red).
 * Se borra con cada error (`errores`), al cambiar de usuario y con "Limpiar".
 */
@Component({
  selector: 'app-login-vista',
  imports: [Boton, IndicadorPin, Marca, TecladoNumerico, PanelOceano],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'grid min-h-dvh bg-fondo lg:grid-cols-5' },
  template: `
    <app-panel-oceano class="block lg:hidden" [compacto]="true" />

    <main
      class="-mt-6 flex flex-col rounded-t-3xl bg-fondo px-seguro pt-6 pb-seguro sm:pt-8 lg:col-span-2 lg:mt-0 lg:justify-center lg:rounded-none lg:px-12"
    >
      <div class="mx-auto flex w-full max-w-md flex-col gap-4 sm:gap-6">
        <div class="hidden lg:block"><app-marca [sobreFondoClaro]="true" /></div>
        <div>
          <h1 class="text-2xl font-bold text-texto sm:text-4xl">Bienvenido</h1>
          <p class="mt-1 text-texto-suave">Elige tu nombre y escribe tu PIN de 4 dígitos.</p>
        </div>

        <fieldset class="flex flex-col gap-2">
          <!-- En celular el subtitulo ya lo dice: la leyenda queda para el lector de pantalla y el login cabe sin scroll. -->
          <legend class="sr-only font-semibold text-texto sm:not-sr-only sm:mb-2">
            ¿Quién eres?
          </legend>
          <div class="grid grid-cols-2 gap-2">
            @for (usuario of usuarios(); track usuario.username) {
              <button
                type="button"
                class="press flex min-h-toque items-center gap-3 rounded-2xl p-2 pr-3 text-left"
                [class]="
                  usuario.username === seleccionado()
                    ? 'bg-tinte-info ring-2 ring-accion'
                    : 'bg-superficie shadow-tarjeta ring-1 ring-borde-fuerte hover:ring-enlace'
                "
                [attr.aria-pressed]="usuario.username === seleccionado()"
                (click)="elegir(usuario.username)"
              >
                <span
                  class="grid size-10 shrink-0 place-items-center rounded-full bg-accion font-display font-bold text-sobre-accion"
                  aria-hidden="true"
                  >{{ usuario.nombre.charAt(0) }}</span
                >
                <span class="flex min-w-0 flex-col leading-tight">
                  <span class="truncate font-semibold text-texto">{{ usuario.nombre }}</span>
                  <span class="text-sm text-texto-suave">{{ usuario.rol }}</span>
                </span>
              </button>
            }
          </div>
        </fieldset>

        <app-indicador-pin class="py-1" [cantidad]="pin().length" [errores]="errores()" />
        <app-teclado-numerico
          [deshabilitado]="!seleccionado() || cargando()"
          (digito)="escribir($event)"
          (borrar)="pin.set(pin().slice(0, -1))"
          (limpiar)="pin.set('')"
        />
        <button
          appBoton
          type="button"
          tamano="grande"
          [bloque]="true"
          class="mx-auto max-w-teclado"
          [cargando]="cargando()"
          [deshabilitado]="!listo()"
          (click)="enviar()"
        >
          Entrar
        </button>
      </div>
    </main>

    <app-panel-oceano class="hidden lg:col-span-3 lg:block" />
  `,
})
export class LoginVista {
  readonly usuarios = input.required<readonly UsuarioLogin[]>();
  readonly seleccionado = model<string | null>(null);
  readonly cargando = input(false);
  /** Contador de intentos fallidos (lo sube quien llama la API): sacude los puntos y borra el PIN. */
  readonly errores = input(0);

  readonly entrar = output<CredencialesLogin>();

  protected readonly pin = signal('');
  protected readonly listo = computed(
    () => !!this.seleccionado() && this.pin().length === LONGITUD_PIN,
  );

  constructor() {
    effect(() => {
      this.errores();
      untracked(() => this.pin.set(''));
    });
  }

  protected elegir(username: string): void {
    this.seleccionado.set(username);
    this.pin.set('');
  }

  /** Al completar el 4.o digito se envia solo; "Entrar" queda de respaldo. */
  protected escribir(digito: string): void {
    if (this.cargando() || this.pin().length >= LONGITUD_PIN) {
      return;
    }
    this.pin.update((p) => p + digito);
    if (this.pin().length === LONGITUD_PIN) {
      this.enviar();
    }
  }

  protected enviar(): void {
    const username = this.seleccionado();
    if (!username || !this.listo() || this.cargando()) {
      return;
    }
    this.entrar.emit({ username, pin: this.pin() });
  }
}
