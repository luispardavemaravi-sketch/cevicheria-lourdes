import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  input,
  model,
  viewChild,
} from '@angular/core';

export type ModoDialogo = 'centro' | 'hoja';

let contador = 0;

/**
 * Dialogo modal sobre <dialog> nativo: el navegador atrapa el foco, cierra con Esc, vuelve el foco al boton
 * que lo abrio y oscurece el fondo. Modo 'hoja': sube desde abajo en el celular (y se centra en tablet).
 *
 *   <app-dialogo titulo="Anular cuenta" [(abierto)]="confirmando">
 *     <p>La mesa 4 quedara libre.</p>
 *     <ng-container acciones>
 *       <button appBoton type="button" variante="secundario" (click)="confirmando.set(false)">Volver</button>
 *       <button appBoton type="button" variante="peligro" (click)="anular()">Anular cuenta</button>
 *     </ng-container>
 *   </app-dialogo>
 */
@Component({
  selector: 'app-dialogo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- El teclado ya cierra con Esc (nativo de <dialog>); el clic en el fondo es solo un atajo de puntero. -->
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -->
    <dialog
      #dialogo
      [class]="clases()"
      [attr.aria-labelledby]="idTitulo"
      [attr.aria-describedby]="descripcion() ? idDescripcion : null"
      (close)="abierto.set(false)"
      (click)="cerrarSiEsFondo($event)"
    >
      <div class="flex flex-col gap-4 p-5">
        <header class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 [id]="idTitulo" class="text-xl font-semibold text-texto">{{ titulo() }}</h2>
            @if (descripcion(); as texto) {
              <p [id]="idDescripcion" class="mt-1 text-texto-suave">{{ texto }}</p>
            }
          </div>
          <button
            type="button"
            class="press -mt-2 -mr-2 grid size-toque shrink-0 place-items-center rounded-xl text-texto-suave hover:bg-superficie-alta"
            aria-label="Cerrar"
            (click)="abierto.set(false)"
          >
            <svg class="size-5" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="m5 5 10 10M15 5 5 15"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </header>
        <div class="text-texto"><ng-content /></div>
        <footer class="flex flex-col-reverse gap-2 empty:hidden sm:flex-row sm:justify-end">
          <ng-content select="[acciones]" />
        </footer>
      </div>
    </dialog>
  `,
})
export class Dialogo {
  readonly abierto = model(false);
  readonly titulo = input.required<string>();
  readonly descripcion = input<string>();
  readonly modo = input<ModoDialogo>('centro');
  /** false si cerrar tocando fuera podria perder datos (p. ej. un cobro a medio ingresar). */
  readonly cerrarAlTocarFondo = input(true);

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly id = ++contador;
  protected readonly idTitulo = `dialogo-titulo-${this.id}`;
  protected readonly idDescripcion = `dialogo-descripcion-${this.id}`;

  protected readonly clases = computed(() =>
    [
      'bg-superficie text-texto shadow-xl backdrop:bg-neutral-950/50',
      this.modo() === 'hoja'
        ? 'mx-0 mt-auto mb-0 w-full max-w-none rounded-t-3xl pb-seguro open:animate-subir sm:m-auto sm:max-w-lg sm:rounded-3xl sm:pb-0 sm:open:animate-entrada'
        : 'm-auto w-11/12 max-w-lg rounded-3xl open:animate-entrada',
    ].join(' '),
  );

  constructor() {
    effect(() => {
      const elemento = this.dialogo().nativeElement;
      if (this.abierto() && !elemento.open) {
        elemento.showModal();
      } else if (!this.abierto() && elemento.open) {
        elemento.close();
      }
    });
  }

  /** Un clic cuyo destino es el propio <dialog> cayo sobre el fondo oscuro, fuera del contenido. */
  protected cerrarSiEsFondo(evento: MouseEvent): void {
    if (this.cerrarAlTocarFondo() && evento.target === this.dialogo().nativeElement) {
      this.abierto.set(false);
    }
  }
}
