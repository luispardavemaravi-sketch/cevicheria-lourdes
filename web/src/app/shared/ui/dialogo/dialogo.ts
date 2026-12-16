import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { LucideX } from '@lucide/angular';
import { Toasts } from '../toast/toasts';
import { CapaSuperiorService } from './capa-superior.service';

export type ModoDialogo = 'centro' | 'hoja';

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
  imports: [LucideX, Toasts],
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
      <div class="flex min-h-0 flex-1 flex-col gap-3 p-4 sm:gap-4 sm:p-5">
        <header class="flex shrink-0 items-start justify-between gap-3">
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
            <svg lucideX class="size-5"></svg>
          </button>
        </header>
        <div class="min-h-0 flex-1 overflow-y-auto text-texto" tabindex="0"><ng-content /></div>
        <footer class="flex shrink-0 flex-col-reverse gap-2 empty:hidden sm:flex-row sm:justify-end">
          <ng-content select="[acciones]" />
        </footer>
      </div>
      <!-- Lo de fuera de un dialogo modal queda inerte: los toasts se muestran aqui mientras este arriba. -->
      <app-toasts [dialogo]="id" />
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
  private readonly capa = inject(CapaSuperiorService);
  protected readonly id = this.capa.nuevoId();
  protected readonly idTitulo = `dialogo-titulo-${this.id}`;
  protected readonly idDescripcion = `dialogo-descripcion-${this.id}`;

  protected readonly clases = computed(() =>
    [
      'bg-superficie text-texto shadow-elevada ring-1 ring-borde open:flex open:flex-col overflow-hidden',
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
        this.capa.abrir(this.id);
      } else if (!this.abierto() && elemento.open) {
        elemento.close();
      }
      if (!this.abierto()) {
        this.capa.cerrar(this.id);
      }
    });
    inject(DestroyRef).onDestroy(() => this.capa.cerrar(this.id));
  }

  /** Un clic cuyo destino es el propio <dialog> cayo sobre el fondo oscuro, fuera del contenido. */
  protected cerrarSiEsFondo(evento: MouseEvent): void {
    if (this.cerrarAlTocarFondo() && evento.target === this.dialogo().nativeElement) {
      this.abierto.set(false);
    }
  }
}
