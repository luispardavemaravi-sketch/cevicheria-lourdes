import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { vibrar } from '../../util/haptica';

const DIGITOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/**
 * Teclado numerico grande para PIN (login) y montos (efectivo recibido). Teclas de 72 px, vibracion corta.
 * No guarda estado: emite cada tecla y quien lo usa decide (longitud del PIN, decimales del monto).
 *
 *   <app-teclado-numerico etiquetaAccion="Entrar" (digito)="agregar($event)" (borrar)="borrar()" (accion)="entrar()" />
 */
@Component({
  selector: 'app-teclado-numerico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block', role: 'group', 'aria-label': 'Teclado numérico' },
  template: `
    <div class="grid grid-cols-3 gap-3">
      @for (d of digitos; track d) {
        <button type="button" [class]="claseTecla" [disabled]="deshabilitado()" (click)="pulsar(d)">
          {{ d }}
        </button>
      }
      @if (etiquetaAccion(); as etiqueta) {
        <button
          type="button"
          class="press min-h-toque-grande rounded-2xl bg-primary-700 text-lg font-semibold text-white hover:bg-primary-800 disabled:opacity-50"
          [disabled]="deshabilitado() || accionDeshabilitada()"
          (click)="accion.emit()"
        >
          {{ etiqueta }}
        </button>
      } @else {
        <span aria-hidden="true"></span>
      }
      <button type="button" [class]="claseTecla" [disabled]="deshabilitado()" (click)="pulsar('0')">
        0
      </button>
      <button
        type="button"
        [class]="claseTecla"
        aria-label="Borrar"
        [disabled]="deshabilitado()"
        (click)="quitar()"
      >
        <svg class="mx-auto size-7" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7 6-7Z"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
          />
          <path
            d="m12 9.5 5 5m0-5-5 5"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>
  `,
})
export class TecladoNumerico {
  /** Texto del boton de abajo a la izquierda ("Entrar", "Listo"); sin texto, ese hueco queda vacio. */
  readonly etiquetaAccion = input<string>();
  readonly accionDeshabilitada = input(false);
  readonly deshabilitado = input(false);

  readonly digito = output<string>();
  readonly borrar = output<void>();
  readonly accion = output<void>();

  protected readonly digitos = DIGITOS;
  protected readonly claseTecla =
    'press cifras min-h-toque-grande rounded-2xl bg-superficie text-3xl font-semibold text-texto ring-1 ring-borde hover:bg-superficie-alta disabled:opacity-50';

  protected pulsar(digito: string): void {
    vibrar();
    this.digito.emit(digito);
  }

  protected quitar(): void {
    vibrar();
    this.borrar.emit();
  }
}
