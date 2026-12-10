import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { LucideDelete } from '@lucide/angular';
import { vibrar } from '../../util/haptica';

const DIGITOS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

/**
 * Teclado numerico grande para PIN (login) y montos (efectivo recibido). Teclas de 72 px (64 px en pantallas bajas), vibracion corta.
 * No guarda estado: emite cada tecla y quien lo usa decide (longitud del PIN, decimales del monto).
 *
 *   <app-teclado-numerico etiquetaAccion="Entrar" (digito)="agregar($event)" (borrar)="borrar()" (accion)="entrar()" />
 *   <app-teclado-numerico (digito)="agregar($event)" (borrar)="borrar()" (limpiar)="vaciar()" />
 */
@Component({
  selector: 'app-teclado-numerico',
  imports: [LucideDelete],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Ancho completo hasta 400 px (max-w-teclado) y centrado en tablet y PC.
  host: {
    class: 'mx-auto block w-full max-w-teclado',
    role: 'group',
    'aria-label': 'Teclado numérico',
  },
  template: `
    <div class="grid grid-cols-3 gap-2.5 bajo:gap-2 sm:gap-3">
      @for (d of digitos; track d) {
        <button type="button" [class]="claseTecla" [disabled]="deshabilitado()" (click)="pulsar(d)">
          {{ d }}
        </button>
      }
      @if (etiquetaAccion(); as etiqueta) {
        <button
          type="button"
          class="press min-h-tecla bajo:min-h-tecla-compacta rounded-2xl bg-accion text-lg font-semibold text-sobre-accion shadow-tarjeta hover:bg-accion-hover hover:shadow-brillo-accion disabled:bg-apagado disabled:text-sobre-apagado disabled:shadow-none"
          [disabled]="deshabilitado() || accionDeshabilitada()"
          (click)="accion.emit()"
        >
          {{ etiqueta }}
        </button>
      } @else if (conPunto()) {
        <button
          type="button"
          [class]="claseTecla"
          aria-label="Punto decimal"
          [disabled]="deshabilitado()"
          (click)="pulsar('.')"
        >
          .
        </button>
      } @else {
        <button
          type="button"
          class="press min-h-tecla bajo:min-h-tecla-compacta rounded-2xl bg-superficie-alta text-lg font-semibold text-texto-suave ring-1 ring-borde hover:text-texto hover:ring-enlace disabled:text-sobre-apagado"
          [disabled]="deshabilitado()"
          (click)="vaciar()"
        >
          Limpiar
        </button>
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
        <svg lucideDelete class="mx-auto size-7"></svg>
      </button>
    </div>
  `,
})
export class TecladoNumerico {
  /** Texto del boton de abajo a la izquierda ("Entrar", "Listo"); sin texto, ahi va "Limpiar" (o "."). */
  readonly etiquetaAccion = input<string>();
  /** Si true y no hay `etiquetaAccion`, pone el punto decimal en la esquina inferior izquierda (para montos). */
  readonly conPunto = input(false);
  readonly accionDeshabilitada = input(false);
  readonly deshabilitado = input(false);

  readonly digito = output<string>();
  readonly borrar = output<void>();
  readonly accion = output<void>();
  /** Borra todo lo escrito (tecla "Limpiar", cuando no hay accion). */
  readonly limpiar = output<void>();

  protected readonly digitos = DIGITOS;
  protected readonly claseTecla =
    'press cifras min-h-tecla bajo:min-h-tecla-compacta rounded-2xl bg-superficie font-display text-3xl font-semibold text-texto shadow-tarjeta ring-1 ring-borde hover:bg-superficie-alta hover:ring-enlace disabled:text-sobre-apagado disabled:shadow-none';

  protected pulsar(digito: string): void {
    vibrar();
    this.digito.emit(digito);
  }

  protected vaciar(): void {
    vibrar();
    this.limpiar.emit();
  }

  protected quitar(): void {
    vibrar();
    this.borrar.emit();
  }
}
