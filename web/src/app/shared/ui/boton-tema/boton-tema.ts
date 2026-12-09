import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LucideMoon, LucideSun, LucideSunMoon } from '@lucide/angular';
import { NOMBRE_MODO_TEMA, TemaService } from '../../../core/tema/tema.service';

/**
 * Boton de tema del login (sobre el degradado, texto blanco). Cada toque cicla Automatico -> Claro -> Oscuro.
 * El nombre dice el modo actual ("Tema: Automático") y el icono lo muestra.
 */
@Component({
  selector: 'app-boton-tema',
  imports: [LucideMoon, LucideSun, LucideSunMoon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      class="press inline-flex min-h-toque min-w-toque items-center justify-center rounded-xl text-white ring-1 ring-vidrio-borde hover:bg-vidrio"
      [title]="'Cambiar tema (ahora: ' + nombre() + ')'"
      (click)="tema.ciclar()"
    >
      @switch (tema.modo()) {
        @case ('claro') {
          <svg lucideSun class="size-5 shrink-0" aria-hidden="true"></svg>
        }
        @case ('oscuro') {
          <svg lucideMoon class="size-5 shrink-0" aria-hidden="true"></svg>
        }
        @default {
          <svg lucideSunMoon class="size-5 shrink-0" aria-hidden="true"></svg>
        }
      }
      <span class="sr-only">Tema: {{ nombre() }}</span>
    </button>
  `,
})
export class BotonTema {
  protected readonly tema = inject(TemaService);
  protected readonly nombre = computed(() => NOMBRE_MODO_TEMA[this.tema.modo()]);
}
