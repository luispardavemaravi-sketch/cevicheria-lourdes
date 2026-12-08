import { ChangeDetectionStrategy, Component, DestroyRef, inject, output } from '@angular/core';

/** Duracion total maxima (CLAUDE.md, revision de F-03): coincide con el fin de animate-splash-salida. */
export const DURACION_SPLASH_MS = 1800;

/**
 * Splash de entrada: el sello del pez aparece, una ola lo cruza y el velo se desvanece dejando ver la app.
 * Un toque o una tecla lo saltan. Decorativo (aria-hidden); quien lo usa decide si se muestra (SplashService).
 */
@Component({
  selector: 'app-splash',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'fixed inset-0 z-50 grid animate-splash-salida place-items-center overflow-hidden bg-linear-to-br from-cabecera-desde via-cabecera-medio to-cabecera-hasta',
    'aria-hidden': 'true',
    'data-testid': 'splash',
    '(pointerdown)': 'terminar()',
    '(document:keydown)': 'terminar()',
    '(animationend)': 'alTerminarAnimacion($event)',
  },
  template: `
    <svg class="size-28 animate-splash-pez" viewBox="0 0 44 44" fill="none">
      <circle cx="22" cy="22" r="21" class="fill-white" />
      <path
        d="M10 21c3.5-6 11-8 17-4.5L33 12v13.5l-6-4c-6 3.5-13.5 1.5-17-4.5Z"
        class="fill-primary-700"
      />
      <circle cx="15.5" cy="19.5" r="1.4" class="fill-white" />
      <path
        d="M8 29c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2 2.5-2 5-2 2.5 2 3 2"
        class="stroke-accent-500"
        stroke-width="2.2"
        stroke-linecap="round"
      />
    </svg>
    <!-- La ola: una banda de espuma con borde ondulado que cruza la pantalla de izquierda a derecha. -->
    <svg
      class="absolute inset-0 size-full animate-splash-ola"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
    >
      <path
        d="M0 0h70c8 10-6 20 2 30s-6 20 2 30-6 20 2 30-4 10 0 10H0Z"
        class="fill-primary-400"
        opacity="0.35"
      />
      <path
        d="M0 0h52c8 10-6 20 2 30s-6 20 2 30-6 20 2 30-4 10 0 10H0Z"
        class="fill-primary-200"
        opacity="0.25"
      />
    </svg>
  `,
})
export class Splash {
  readonly terminado = output<void>();
  private emitido = false;

  constructor() {
    // Respaldo: si el navegador no emite animationend, igual se va a los 1,8 s.
    const temporizador = setTimeout(() => this.terminar(), DURACION_SPLASH_MS);
    inject(DestroyRef).onDestroy(() => clearTimeout(temporizador));
  }

  protected alTerminarAnimacion(evento: AnimationEvent): void {
    if (evento.animationName === 'splash-salida') {
      this.terminar();
    }
  }

  protected terminar(): void {
    if (!this.emitido) {
      this.emitido = true;
      this.terminado.emit();
    }
  }
}
