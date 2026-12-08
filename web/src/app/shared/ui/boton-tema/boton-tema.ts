import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideMoon, LucideSun } from '@lucide/angular';
import { TemaService } from '../../../core/tema/tema.service';

/**
 * Boton sol/luna para cambiar entre tema claro y oscuro en este dispositivo. Va sobre el degradado de la cabecera
 * (texto blanco). Es un interruptor: el nombre no cambia ("Tema oscuro") y aria-pressed dice si esta activo;
 * el icono muestra a que tema se pasa (luna en claro, sol en oscuro).
 */
@Component({
  selector: 'app-boton-tema',
  imports: [LucideMoon, LucideSun],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      class="press inline-flex min-h-toque min-w-toque items-center justify-center rounded-xl text-white ring-1 ring-vidrio-borde hover:bg-vidrio"
      [attr.aria-pressed]="tema.oscuro()"
      [title]="tema.oscuro() ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'"
      (click)="tema.alternar()"
    >
      @if (tema.oscuro()) {
        <svg lucideSun class="size-5 shrink-0" aria-hidden="true"></svg>
      } @else {
        <svg lucideMoon class="size-5 shrink-0" aria-hidden="true"></svg>
      }
      <span class="sr-only">Tema oscuro</span>
    </button>
  `,
})
export class BotonTema {
  protected readonly tema = inject(TemaService);
}
