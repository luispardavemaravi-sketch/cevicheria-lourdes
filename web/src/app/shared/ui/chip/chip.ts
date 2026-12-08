import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { LucideCheck } from '@lucide/angular';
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
  imports: [LucideCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'clases()',
    '[attr.aria-pressed]': 'seleccionado()',
    '[disabled]': 'deshabilitado()',
    '(click)': 'alternar()',
  },
  template: `
    @if (seleccionado()) {
      <svg lucideCheck class="size-4 shrink-0" [strokeWidth]="3"></svg>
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
      'disabled:cursor-not-allowed disabled:bg-apagado disabled:text-sobre-apagado disabled:ring-0',
      this.seleccionado()
        ? 'bg-accion text-sobre-accion ring-1 ring-accion'
        : 'bg-superficie text-texto ring-1 ring-borde-fuerte hover:bg-superficie-alta hover:ring-enlace',
    ].join(' '),
  );

  protected alternar(): void {
    this.seleccionado.update((actual) => !actual);
    vibrar();
  }
}
