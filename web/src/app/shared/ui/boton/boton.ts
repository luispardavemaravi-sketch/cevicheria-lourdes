import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { LucideLoaderCircle } from '@lucide/angular';

export type VarianteBoton =
  | 'primario'
  | 'secundario'
  | 'exito'
  | 'peligro'
  | 'peligro-suave'
  | 'fantasma';
export type TamanoBoton = 'normal' | 'grande';

const VARIANTES: Record<VarianteBoton, string> = {
  primario:
    'bg-accion text-sobre-accion shadow-tarjeta hover:bg-accion-hover hover:shadow-brillo-accion focus-visible:shadow-brillo-accion',
  secundario:
    'bg-superficie text-texto shadow-tarjeta ring-1 ring-borde-fuerte hover:bg-superficie-alta hover:ring-enlace',
  exito: 'bg-confirmar text-sobre-confirmar shadow-tarjeta hover:bg-confirmar-hover',
  peligro: 'bg-anular text-sobre-anular shadow-tarjeta hover:bg-anular-hover',
  /** Accion destructiva discreta (anular cuenta): borde y texto de peligro, sin bloque rojo que invite al clic. */
  'peligro-suave':
    'bg-superficie text-tinta-peligro ring-1 ring-trazo-peligro hover:bg-tinte-peligro',
  fantasma:
    'bg-transparent text-enlace ring-1 ring-enlace/40 hover:bg-superficie-alta hover:ring-enlace',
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
  // eslint-disable-next-line @angular-eslint/component-selector -- sobre <button> o <a> nativos: conserva foco, teclado y semantica.
  selector: 'button[appBoton], a[appBoton]',
  imports: [LucideLoaderCircle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class]': 'clases()',
    '[attr.disabled]': 'esBoton && (deshabilitado() || cargando()) ? "" : null',
    '[attr.aria-disabled]': '!esBoton && (deshabilitado() || cargando()) ? "true" : null',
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
      <svg lucideLoaderCircle class="relative size-5 shrink-0 animate-spin"></svg>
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

  private readonly host = inject<ElementRef<HTMLButtonElement | HTMLAnchorElement>>(ElementRef);
  protected readonly esBoton = this.host.nativeElement.tagName === 'BUTTON';
  private siguienteId = 0;
  protected readonly ondas = signal<readonly Onda[]>([]);

  protected readonly clases = computed(() =>
    [
      'press relative isolate inline-flex select-none items-center justify-center gap-2 overflow-hidden no-underline',
      'rounded-xl font-semibold disabled:cursor-not-allowed disabled:bg-apagado disabled:text-sobre-apagado disabled:shadow-none disabled:ring-0',
      VARIANTES[this.variante()],
      TAMANOS[this.tamano()],
      this.bloque() ? 'w-full' : '',
    ].join(' '),
  );

  protected crearOnda(evento: Event): void {
    if (this.deshabilitado() || this.cargando() || !('clientX' in evento) || !('clientY' in evento)) {
      return;
    }
    const { clientX, clientY } = evento as PointerEvent;
    const caja = this.host.nativeElement.getBoundingClientRect();
    const onda: Onda = {
      id: this.siguienteId++,
      x: clientX - caja.left,
      y: clientY - caja.top,
      diametro: Math.max(caja.width, caja.height) * 2,
    };
    this.ondas.update((actuales) => [...actuales, onda]);
    setTimeout(() => this.quitarOnda(onda.id), VIDA_MAXIMA_ONDA_MS);
  }

  protected quitarOnda(id: number): void {
    this.ondas.update((actuales) => actuales.filter((o) => o.id !== id));
  }
}
