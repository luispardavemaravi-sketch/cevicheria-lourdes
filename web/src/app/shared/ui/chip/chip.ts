import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { vibrar } from '../../util/haptica';

/**
 * Opcion que se activa y desactiva con un toque (p. ej. "Sin cebolla", una presentacion de bebida).
 * Anuncia su estado con aria-pressed y lo muestra con color y con un check, no solo con color.
 *
 *   <button appChip type="button" [(seleccionado)]="sinCebolla">Sin cebolla</button>
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- sobre <button> nativo: conserva foco, teclado y semantica.
  selector: 'button[appChip]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'clases()',
    '[attr.aria-pressed]': 'seleccionado()',
    '[disabled]': 'deshabilitado()',
    '(click)': 'alternar()',
  },
  template: `
    @if (seleccionado()) {
      <svg class="size-4 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="m3 8.5 3 3 7-7"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    }
    <ng-content />
  `,
})
export class Chip {
  readonly seleccionado = model(false);
  readonly deshabilitado = input(false);

  protected readonly clases = computed(() =>
    [
      'press inline-flex min-h-toque select-none items-center gap-1.5 rounded-full px-4 text-base font-medium',
      'disabled:cursor-not-allowed disabled:opacity-50',
      this.seleccionado()
        ? 'bg-primary-700 text-white ring-1 ring-primary-700'
        : 'bg-superficie text-texto ring-1 ring-borde hover:bg-superficie-alta',
    ].join(' '),
  );

  protected alternar(): void {
    this.seleccionado.update((actual) => !actual);
    vibrar();
  }
}
