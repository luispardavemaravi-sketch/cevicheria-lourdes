import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LucideVolumeX } from '@lucide/angular';
import { SonidoService } from '../../shared/util/sonido';

/**
 * Chip compacto de la cabecera (CLAUDE.md, regla 13). El tiempo real arranca solo, pero el navegador no deja sonar
 * nada sin un gesto previo: mientras el audio siga bloqueado (p. ej. tras un F5, antes del primer toque) se ofrece
 * "Activar sonido". Al tocarlo, o al primer toque en cualquier parte, desaparece.
 */
@Component({
  selector: 'app-activar-sonido',
  imports: [LucideVolumeX],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (sonido.bloqueado()) {
      <button
        type="button"
        class="press inline-flex min-h-toque min-w-toque items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white ring-1 ring-vidrio-borde hover:bg-vidrio"
        (click)="sonido.activar()"
      >
        <svg lucideVolumeX class="size-5 shrink-0" aria-hidden="true"></svg>
        <span class="sr-only sm:not-sr-only">Activar sonido</span>
      </button>
    }
  `,
})
export class ActivarSonido {
  protected readonly sonido = inject(SonidoService);
}
