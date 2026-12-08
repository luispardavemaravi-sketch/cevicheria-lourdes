import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { BadgeEstado } from '../../../shared/ui/badge-estado/badge-estado';
import { Boton } from '../../../shared/ui/boton/boton';
import { Chip } from '../../../shared/ui/chip/chip';
import { Dialogo } from '../../../shared/ui/dialogo/dialogo';
import { Skeleton } from '../../../shared/ui/skeleton/skeleton';
import { Tarjeta } from '../../../shared/ui/tarjeta/tarjeta';
import { TecladoNumerico } from '../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../shared/util/haptica';

/**
 * Catalogo del design system (solo desarrollo, ruta /ui). Sirve para revisar a ojo cada componente y para
 * que los e2e les pasen axe en los tres dispositivos. No es una pantalla del producto.
 */
@Component({
  selector: 'app-catalogo-ui-page',
  imports: [Boton, Chip, Tarjeta, Skeleton, BadgeEstado, Dialogo, TecladoNumerico],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="mx-auto flex max-w-3xl flex-col gap-8 p-4 sm:p-8" [class.tema-cocina]="oscuro()">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-semibold">Catálogo de componentes</h1>
        <button appChip type="button" [(seleccionado)]="oscuro">Tema cocina</button>
      </header>

      <section class="flex flex-col gap-3" aria-labelledby="t-botones">
        <h2 id="t-botones" class="text-lg font-semibold">Botones</h2>
        <div class="flex flex-wrap gap-3">
          <button appBoton type="button" (click)="toast.exito('Pedido enviado a cocina')">
            Enviar pedido
          </button>
          <button appBoton type="button" variante="secundario">Ver cuenta</button>
          <button appBoton type="button" variante="exito" (click)="confirmar()">Cobrar</button>
          <button appBoton type="button" variante="peligro" (click)="confirmando.set(true)">
            Anular cuenta
          </button>
          <button appBoton type="button" variante="fantasma">Cancelar</button>
          <button appBoton type="button" [cargando]="true">Enviando</button>
          <button appBoton type="button" [deshabilitado]="true">Sin caja abierta</button>
        </div>
        <button appBoton type="button" tamano="grande" [bloque]="true">Tomar pedido</button>
      </section>

      <section class="flex flex-col gap-3" aria-labelledby="t-chips">
        <h2 id="t-chips" class="text-lg font-semibold">Chips</h2>
        <div class="flex flex-wrap gap-2">
          <button appChip type="button">Sin cebolla</button>
          <button appChip type="button" [seleccionado]="true">Sin camote</button>
          <button appChip type="button">Sin cancha</button>
        </div>
      </section>

      <section class="flex flex-col gap-3" aria-labelledby="t-estados">
        <h2 id="t-estados" class="text-lg font-semibold">Estados</h2>
        <div class="flex flex-wrap gap-2">
          <app-badge-estado tono="libre">Libre</app-badge-estado>
          <app-badge-estado tono="ocupada">Ocupada</app-badge-estado>
          <app-badge-estado tono="listo" [pulso]="true">Pedido listo</app-badge-estado>
          <app-badge-estado tono="pendiente">Pendiente</app-badge-estado>
          <app-badge-estado tono="preparando">Preparando</app-badge-estado>
          <app-badge-estado tono="hecho">Listo</app-badge-estado>
          <app-badge-estado tono="urgente">Urgente</app-badge-estado>
          <app-badge-estado tono="peligro">Anulada</app-badge-estado>
          <app-badge-estado tono="neutro">Para llevar</app-badge-estado>
        </div>
      </section>

      <section class="flex flex-col gap-3" aria-labelledby="t-tarjetas">
        <h2 id="t-tarjetas" class="text-lg font-semibold">Tarjetas (entrada en cascada)</h2>
        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          @for (mesa of mesas; track mesa; let i = $index) {
            <button appTarjeta type="button" [interactiva]="true" [indice]="i">
              <span class="block text-sm text-texto-suave">Mesa</span>
              <span class="block text-3xl font-semibold cifras">{{ mesa }}</span>
            </button>
          }
        </div>
      </section>

      <section class="flex flex-col gap-3" aria-labelledby="t-cargando">
        <h2 id="t-cargando" class="text-lg font-semibold">Cargando</h2>
        <app-tarjeta aria-busy="true">
          <span class="sr-only">Cargando mesas</span>
          <app-skeleton [lineas]="3" />
        </app-tarjeta>
      </section>

      <section class="flex flex-col gap-3" aria-labelledby="t-toasts">
        <h2 id="t-toasts" class="text-lg font-semibold">Toasts</h2>
        <div class="flex flex-wrap gap-3">
          <button
            appBoton
            type="button"
            variante="secundario"
            (click)="toast.error('No se pudo enviar el pedido')"
          >
            Error
          </button>
          <button
            appBoton
            type="button"
            variante="secundario"
            (click)="toast.aviso('Falta cebolla en cocina')"
          >
            Aviso
          </button>
          <button appBoton type="button" variante="secundario" (click)="conDeshacer()">
            Con deshacer
          </button>
        </div>
      </section>

      <section class="flex max-w-xs flex-col gap-3" aria-labelledby="t-teclado">
        <h2 id="t-teclado" class="text-lg font-semibold">Teclado numérico</h2>
        <p class="cifras text-center text-3xl tracking-widest" aria-live="polite" data-testid="pin">
          {{ pin() || '—' }}
        </p>
        <app-teclado-numerico
          etiquetaAccion="Entrar"
          [accionDeshabilitada]="pin().length < 4"
          (digito)="pin.set((pin() + $event).slice(0, 4))"
          (borrar)="pin.set(pin().slice(0, -1))"
          (accion)="toast.exito('PIN completo'); pin.set('')"
        />
      </section>

      <button appBoton type="button" variante="secundario" (click)="hojaAbierta.set(true)">
        Abrir hoja inferior
      </button>

      <app-dialogo
        titulo="Anular cuenta"
        descripcion="La mesa 4 quedará libre. Lo ya preparado en cocina no se revierte."
        [(abierto)]="confirmando"
      >
        <ng-container acciones>
          <button appBoton type="button" variante="secundario" (click)="confirmando.set(false)">
            Volver
          </button>
          <button appBoton type="button" variante="peligro" (click)="anular()">
            Anular cuenta
          </button>
        </ng-container>
      </app-dialogo>

      <app-dialogo titulo="Sin acompañamientos" modo="hoja" [(abierto)]="hojaAbierta">
        <div class="flex flex-wrap gap-2">
          <button appChip type="button">Sin cebolla</button>
          <button appChip type="button">Sin camote</button>
        </div>
        <ng-container acciones>
          <button appBoton type="button" [bloque]="true" (click)="hojaAbierta.set(false)">
            Listo
          </button>
        </ng-container>
      </app-dialogo>
    </main>
  `,
})
export class CatalogoUiPage {
  protected readonly toast = inject(ToastService);
  protected readonly oscuro = signal(false);
  protected readonly confirmando = signal(false);
  protected readonly hojaAbierta = signal(false);
  protected readonly pin = signal('');
  protected readonly mesas = [1, 2, 3, 4, 5, 6, 7, 8];

  protected confirmar(): void {
    vibrar(VIBRACION.confirmacion);
    this.toast.exito('Cobro registrado. Vuelto S/ 4.50');
  }

  protected conDeshacer(): void {
    this.toast.info('Mesa 4: pedido listo', {
      duracionMs: 10_000,
      accion: { texto: 'Deshacer', ejecutar: () => this.toast.info('Se deshizo') },
    });
  }

  protected anular(): void {
    this.confirmando.set(false);
    this.toast.exito('Cuenta anulada');
  }
}
