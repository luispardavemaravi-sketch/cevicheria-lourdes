import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { LucideMaximize } from '@lucide/angular';

/**
 * Boton compacto de /cocina: pide pantalla completa para el kiosko (el navegador exige un gesto, por eso es un
 * boton y no algo automatico). Se oculta cuando ya esta en pantalla completa o el navegador no la soporta.
 */
@Component({
  selector: 'app-pantalla-completa',
  imports: [LucideMaximize],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'contents' },
  template: `
    @if (disponible && !completa()) {
      <button
        type="button"
        class="press inline-flex min-h-toque min-w-toque items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white ring-1 ring-vidrio-borde hover:bg-vidrio"
        (click)="pedir()"
      >
        <svg lucideMaximize class="size-5 shrink-0" aria-hidden="true"></svg>
        <span class="sr-only sm:not-sr-only">Pantalla completa</span>
      </button>
    }
  `,
})
export class PantallaCompleta {
  private readonly documento = inject(DOCUMENT);
  protected readonly disponible = !!this.documento.documentElement.requestFullscreen;
  protected readonly completa = signal(!!this.documento.fullscreenElement);

  constructor() {
    const alCambiar = (): void => this.completa.set(!!this.documento.fullscreenElement);
    this.documento.addEventListener('fullscreenchange', alCambiar);
    inject(DestroyRef).onDestroy(() =>
      this.documento.removeEventListener('fullscreenchange', alCambiar),
    );
  }

  protected pedir(): void {
    void this.documento.documentElement.requestFullscreen?.()?.catch(() => undefined);
  }
}
