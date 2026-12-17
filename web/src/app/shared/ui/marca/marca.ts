import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Logo de Cevicheria Lourdes: un pez sobre una ola dentro de un sello, y el nombre en la tipografia de marca.
 * Pensado para ir sobre el degradado oceano de la cabecera (texto blanco).
 */
@Component({
  selector: 'app-marca',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex min-w-0 items-center gap-2 sm:gap-3' },
  template: `
    <svg
      class="shrink-0"
      [class]="compacta() ? 'size-9' : 'size-9 sm:size-11'"
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="22" cy="22" r="21" class="fill-white" />
      <circle cx="22" cy="22" r="21" class="fill-none stroke-borde-fuerte" stroke-width="1" />
      <circle cx="22" cy="22" r="17.5" class="stroke-primary-200" stroke-width="1.5" />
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
    @if (!soloLogo()) {
      <span class="flex min-w-0 flex-col leading-none">
        <span
          class="truncate font-display font-bold tracking-tight"
          [class]="[
            sobreFondoClaro() ? 'text-texto' : 'text-white',
            compacta() ? 'text-lg' : 'text-base sm:text-xl',
          ]"
          >Cevichería</span
        >
        <span
          class="truncate font-display font-medium"
          [class]="[
            sobreFondoClaro() ? 'text-enlace' : 'text-primary-100',
            compacta() ? 'text-sm' : 'text-xs sm:text-base',
          ]"
          >Lourdes</span
        >
      </span>
    }
  `,
})
export class Marca {
  /** Solo el sello, sin el nombre (cabeceras estrechas). El sello sigue siendo decorativo. */
  readonly soloLogo = input(false);
  /** Nombre en colores de texto del tema (para superficies claras o la superficie del tema cocina). */
  readonly sobreFondoClaro = input(false);
  /** Sello y nombre mas chicos (franja del login en celular). */
  readonly compacta = input(false);
}
