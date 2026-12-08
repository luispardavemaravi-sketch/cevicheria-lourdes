import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';

export type VarianteBoton = 'primario' | 'secundario' | 'exito' | 'peligro' | 'fantasma';
export type TamanoBoton = 'normal' | 'grande';

const VARIANTES: Record<VarianteBoton, string> = {
  primario: 'bg-primary-700 text-white hover:bg-primary-800',
  secundario: 'bg-superficie text-texto ring-1 ring-borde hover:bg-superficie-alta',
  exito: 'bg-accent-500 text-neutral-900 hover:bg-accent-400',
  peligro: 'bg-peligro-600 text-white hover:bg-peligro-700',
  fantasma: 'bg-transparent text-primary-700 hover:bg-primary-50',
};

const TAMANOS: Record<TamanoBoton, string> = {
  normal: 'min-h-toque px-4 text-base',
  grande: 'min-h-toque-grande px-6 text-lg',
};

interface Onda {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly diametro: number;
}

/** Ripple: se quita al terminar su animacion, o a la fuerza si el navegador no la emite. */
const VIDA_MAXIMA_ONDA_MS = 600;

/**
 * Boton del sistema: se aplica sobre un <button> nativo para conservar teclado, foco y semantica.
 *
 *   <button appBoton type="button" variante="primario" [cargando]="enviando()">Enviar pedido</button>
 *
 * Usa `deshabilitado` (no `[disabled]`): el boton tambien se deshabilita solo mientras `cargando` es true,
 * lo que evita el doble toque al enviar.
 */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- sobre <button> nativo: conserva foco, teclado y semantica.
  selector: 'button[appBoton]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'clases()',
    '[disabled]': 'deshabilitado() || cargando()',
    '[attr.aria-busy]': 'cargando() || null',
    '(pointerdown)': 'crearOnda($event)',
  },
  template: `
    @for (onda of ondas(); track onda.id) {
      <span
        class="onda"
        aria-hidden="true"
        [style.left.px]="onda.x"
        [style.top.px]="onda.y"
        [style.width.px]="onda.diametro"
        [style.height.px]="onda.diametro"
        (animationend)="quitarOnda(onda.id)"
      ></span>
    }
    @if (cargando()) {
      <svg class="size-5 shrink-0 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="3" opacity="0.25" />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
        />
      </svg>
    }
    <span class="relative inline-flex items-center gap-2"><ng-content /></span>
  `,
})
export class Boton {
  readonly variante = input<VarianteBoton>('primario');
  readonly tamano = input<TamanoBoton>('normal');
  /** Ocupa todo el ancho disponible (acciones principales en celular). */
  readonly bloque = input(false);
  readonly cargando = input(false);
  readonly deshabilitado = input(false);

  private readonly host = inject<ElementRef<HTMLButtonElement>>(ElementRef);
  private siguienteId = 0;
  protected readonly ondas = signal<readonly Onda[]>([]);

  protected readonly clases = computed(() =>
    [
      'press relative isolate inline-flex select-none items-center justify-center gap-2 overflow-hidden',
      'rounded-xl font-semibold disabled:cursor-not-allowed disabled:opacity-50',
      VARIANTES[this.variante()],
      TAMANOS[this.tamano()],
      this.bloque() ? 'w-full' : '',
    ].join(' '),
  );

  protected crearOnda(evento: PointerEvent): void {
    if (this.deshabilitado() || this.cargando()) {
      return;
    }
    const caja = this.host.nativeElement.getBoundingClientRect();
    const onda: Onda = {
      id: this.siguienteId++,
      x: evento.clientX - caja.left,
      y: evento.clientY - caja.top,
      diametro: Math.max(caja.width, caja.height) * 2,
    };
    this.ondas.update((actuales) => [...actuales, onda]);
    setTimeout(() => this.quitarOnda(onda.id), VIDA_MAXIMA_ONDA_MS);
  }

  protected quitarOnda(id: number): void {
    this.ondas.update((actuales) => actuales.filter((o) => o.id !== id));
  }
}
