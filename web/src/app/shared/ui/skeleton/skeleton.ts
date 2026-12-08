import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type FormaSkeleton = 'texto' | 'bloque' | 'circulo';

/**
 * Marcador mientras carga. Es decorativo (aria-hidden): quien lo usa marca su contenedor con aria-busy="true"
 * y un texto para lectores de pantalla ("Cargando mesas").
 */
@Component({
  selector: 'app-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'block' },
  template: `
    @switch (forma()) {
      @case ('texto') {
        <div class="flex flex-col gap-2">
          @for (n of filas(); track n; let ultima = $last) {
            <div
              class="h-4 animate-brillo rounded-md bg-superficie-alta"
              [class]="ultima && filas().length > 1 ? 'w-3/5' : 'w-full'"
            ></div>
          }
        </div>
      }
      @case ('circulo') {
        <div class="size-12 animate-brillo rounded-full bg-superficie-alta"></div>
      }
      @default {
        <div class="h-24 animate-brillo rounded-2xl bg-superficie-alta"></div>
      }
    }
  `,
})
export class Skeleton {
  readonly forma = input<FormaSkeleton>('texto');
  /** Filas de texto (solo forma 'texto'). */
  readonly lineas = input(1);

  protected readonly filas = computed(() =>
    Array.from({ length: Math.max(1, this.lineas()) }, (_, i) => i),
  );
}
