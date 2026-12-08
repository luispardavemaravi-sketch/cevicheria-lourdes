import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Superficie con borde y radio del sistema.
 * - `<app-tarjeta>`: contenido estatico.
 * - `<button appTarjeta type="button">`: tarjeta tocable (mesa, plato); conserva foco y teclado del boton.
 *
 * `indice` alimenta la entrada en cascada (--i); omitelo si la tarjeta no es parte de una lista que aparece.
 */
@Component({
  selector: 'app-tarjeta, button[appTarjeta]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'clases()',
    '[style.--i]': 'indice()',
  },
  template: '<ng-content />',
})
export class Tarjeta {
  readonly interactiva = input(false);
  readonly indice = input<number | null>(null);

  protected readonly clases = computed(() =>
    [
      'block rounded-2xl bg-superficie p-4 text-left text-texto ring-1 ring-borde',
      this.indice() === null ? '' : 'cascada',
      this.interactiva() ? 'press elevable hover:ring-enlace' : 'shadow-tarjeta',
    ].join(' '),
  );
}
