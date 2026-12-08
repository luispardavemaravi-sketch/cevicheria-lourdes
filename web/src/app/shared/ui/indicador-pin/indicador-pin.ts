import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  signal,
  untracked,
} from '@angular/core';
import { VIBRACION, vibrar } from '../../util/haptica';

/**
 * Indicador del PIN: N puntos que se llenan (con animacion) a medida que se escribe. Nunca muestra los digitos,
 * ni en pantalla ni en el arbol de accesibilidad: solo cuantos van ("2 de 4 dígitos").
 * Cada vez que `errores` sube, sacude los puntos y vibra con el patron de error.
 *
 *   <app-indicador-pin [cantidad]="pin().length" [errores]="intentosFallidos()" />
 */
@Component({
  selector: 'app-indicador-pin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'flex justify-center',
    role: 'status',
    '[attr.aria-label]': 'descripcion()',
  },
  template: `
    <div
      class="flex gap-5"
      data-testid="puntos-pin"
      [class.animate-sacudir]="sacudiendo()"
      (animationend)="sacudiendo.set(false)"
    >
      @for (i of posiciones(); track i) {
        <span
          class="grid size-5 place-items-center rounded-full ring-2"
          [class]="
            error()
              ? 'ring-trazo-peligro'
              : i < cantidad()
                ? 'ring-primary-700'
                : 'ring-borde-fuerte'
          "
          aria-hidden="true"
        >
          @if (i < cantidad()) {
            <span
              class="size-5 animate-llenar rounded-full"
              [class]="error() ? 'bg-trazo-peligro' : 'bg-primary-700'"
              data-lleno
            ></span>
          }
        </span>
      }
    </div>
  `,
})
export class IndicadorPin {
  /** Cuantos digitos se han escrito. */
  readonly cantidad = input.required<number>();
  readonly longitud = input(4);
  /** Contador de intentos fallidos: cada incremento dispara la sacudida y la vibracion. */
  readonly errores = input(0);

  protected readonly sacudiendo = signal(false);
  /**
   * Puntos en rojo desde el error hasta el siguiente digito: el error se ve tambien sin movimiento
   * (prefers-reduced-motion), no solo con la sacudida.
   */
  protected readonly error = signal(false);

  protected readonly posiciones = computed(() =>
    Array.from({ length: this.longitud() }, (_, i) => i),
  );

  protected readonly descripcion = computed(() =>
    this.error()
      ? 'PIN incorrecto, vuelve a intentarlo'
      : `PIN: ${Math.min(this.cantidad(), this.longitud())} de ${this.longitud()} dígitos`,
  );

  constructor() {
    let anteriores: number | null = null;
    effect(() => {
      const errores = this.errores();
      if (anteriores !== null && errores > anteriores) {
        untracked(() => {
          this.error.set(true);
          this.sacudiendo.set(true);
          vibrar(VIBRACION.error);
        });
      }
      anteriores = errores;
    });
    effect(() => {
      if (this.cantidad() > 0) {
        untracked(() => this.error.set(false));
      }
    });
  }
}
