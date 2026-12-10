import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { LucideTrash2, LucideTriangleAlert } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../../core/errores/mensajes';
import { Boton } from '../../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../../shared/ui/dialogo/dialogo';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { formatearSoles } from '../../../../../shared/util/formato-dinero';
import { VIBRACION, vibrar } from '../../../../../shared/util/haptica';
import {
  leerCuentaAnulada,
  leerItemAnulado,
  rutaAnularCuenta,
  rutaAnularItem,
  type CuentaAnulada,
  type ItemAnulado,
} from '../../data-access/cuenta';

const MAX_MOTIVO_CUENTA = 200;
const MAX_MOTIVO_ITEM = 120;

export type ObjetivoAnulacion =
  | {
      readonly tipo: 'CUENTA';
      readonly cuentaId: number;
      readonly etiqueta: string;
      readonly total: number;
    }
  | {
      readonly tipo: 'ITEM';
      readonly pedidoId: number;
      readonly itemId: number;
      readonly descripcion: string;
      readonly importe: number;
    };

export type ResultadoAnulacion =
  | { readonly tipo: 'CUENTA'; readonly respuesta: CuentaAnulada }
  | { readonly tipo: 'ITEM'; readonly respuesta: ItemAnulado };

/**
 * F-18: dialogo de anulacion logica como ADMIN (RN-10, RN-20, HU-31, HU-12).
 * Soporta anular una cuenta ABIERTA (`POST /cuentas/{id}/anulacion`, motivo max 200) o anular un item
 * (`DELETE /pedidos/{id}/items/{itemId}`, motivo max 120).
 */
@Component({
  selector: 'app-dialogo-anulacion',
  imports: [Dialogo, Boton, LucideTrash2, LucideTriangleAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      [titulo]="titulo()"
      modo="hoja"
      [cerrarAlTocarFondo]="false"
      [(abierto)]="abierto"
    >
      @if (objetivo(); as obj) {
        <div class="flex flex-col gap-3">
          <div
            class="flex items-start gap-2.5 rounded-xl bg-tinte-peligro p-3.5 text-tinta-peligro ring-1 ring-trazo-peligro"
            data-testid="aviso-anulacion"
          >
            <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0" aria-hidden="true"></svg>
            <div class="flex min-w-0 flex-col gap-1 text-sm">
              @if (obj.tipo === 'CUENTA') {
                <p class="font-bold">
                  Consumo actual: <span class="cifras">{{ soles(obj.total) }}</span>
                </p>
                <p>
                  La cuenta quedará anulada, no sumará en las ventas del día y sus pedidos
                  pendientes saldrán de cocina (RN-20).
                </p>
              } @else {
                <p class="font-bold">
                  {{ obj.descripcion }} · <span class="cifras">{{ soles(obj.importe) }}</span>
                </p>
                <p>
                  El importe se descontará de la cuenta y, si aún estaba pendiente en cocina, se
                  retirará o tachará en la comanda (RN-10).
                </p>
              }
            </div>
          </div>

          @if (errorEnvio(); as errEnvio) {
            <div
              role="alert"
              class="rounded-xl bg-tinte-peligro p-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
              data-testid="error-anulacion"
            >
              {{ errEnvio }}
            </div>
          }

          <div class="flex flex-col gap-1.5">
            <div class="flex items-baseline justify-between gap-2">
              <label for="anulacion-motivo" class="text-sm font-semibold text-texto">
                Motivo de anulación (obligatorio)
              </label>
              <span class="text-sm text-texto-suave cifras">
                {{ motivo().length }}/{{ maxMotivo() }}
              </span>
            </div>
            <textarea
              id="anulacion-motivo"
              rows="3"
              required
              aria-required="true"
              [maxLength]="maxMotivo()"
              [placeholder]="
                obj.tipo === 'CUENTA'
                  ? 'Ej. El cliente se retiró antes de atender'
                  : 'Ej. El cliente cambió de plato'
              "
              class="w-full rounded-xl bg-superficie-alta px-3.5 py-2.5 text-base text-texto ring-1 ring-borde focus:ring-2 focus:ring-foco"
              [value]="motivo()"
              [disabled]="enviando()"
              (input)="actualizarMotivo($event)"
            ></textarea>
          </div>
        </div>
      }

      <ng-container acciones>
        <button
          appBoton
          type="button"
          variante="secundario"
          [deshabilitado]="enviando()"
          (click)="abierto.set(false)"
        >
          Cancelar
        </button>
        <button
          appBoton
          type="button"
          variante="peligro"
          [cargando]="enviando()"
          [deshabilitado]="!puedeEnviar()"
          (click)="confirmar()"
        >
          <svg lucideTrash2 class="size-5 shrink-0" aria-hidden="true"></svg>
          Confirmar anulación
        </button>
      </ng-container>
    </app-dialogo>
  `,
})
export class DialogoAnulacion {
  readonly abierto = model(false);
  readonly objetivo = input<ObjetivoAnulacion | null>(null);
  readonly anulado = output<ResultadoAnulacion>();

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  protected readonly motivo = signal('');
  protected readonly enviando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);

  protected readonly maxMotivo = computed(() =>
    this.objetivo()?.tipo === 'ITEM' ? MAX_MOTIVO_ITEM : MAX_MOTIVO_CUENTA,
  );
  protected readonly titulo = computed(() => {
    const obj = this.objetivo();
    if (!obj) {
      return 'Anular';
    }
    return obj.tipo === 'CUENTA' ? `Anular · ${obj.etiqueta}` : 'Anular ítem';
  });
  protected readonly puedeEnviar = computed(
    () => !this.enviando() && this.objetivo() !== null && this.motivo().trim().length > 0,
  );

  constructor() {
    effect(() => {
      const estaAbierto = this.abierto();
      const obj = this.objetivo();
      if (estaAbierto && obj) {
        untracked(() => this.reiniciar());
      }
    });
  }

  private reiniciar(): void {
    this.motivo.set('');
    this.errorEnvio.set(null);
  }

  protected actualizarMotivo(evento: Event): void {
    this.errorEnvio.set(null);
    const valor = (evento.target as HTMLTextAreaElement).value;
    this.motivo.set(valor.slice(0, this.maxMotivo()));
  }

  protected async confirmar(): Promise<void> {
    const obj = this.objetivo();
    const motivoLimpio = this.motivo().trim();
    if (!obj || motivoLimpio.length === 0 || this.enviando()) {
      return;
    }

    this.enviando.set(true);
    this.errorEnvio.set(null);
    try {
      if (obj.tipo === 'CUENTA') {
        const crudo = await firstValueFrom(
          this.http.post(rutaAnularCuenta(obj.cuentaId), { motivo: motivoLimpio }),
        );
        const respuesta = leerCuentaAnulada(crudo);
        vibrar(VIBRACION.confirmacion);
        this.toast.exito('Cuenta anulada');
        this.abierto.set(false);
        this.anulado.emit({ tipo: 'CUENTA', respuesta });
      } else {
        const crudo = await firstValueFrom(
          this.http.delete(rutaAnularItem(obj.pedidoId, obj.itemId), {
            body: { motivo: motivoLimpio },
          }),
        );
        const respuesta = leerItemAnulado(crudo);
        vibrar(VIBRACION.confirmacion);
        this.toast.exito('Ítem anulado');
        this.abierto.set(false);
        this.anulado.emit({ tipo: 'ITEM', respuesta });
      }
    } catch (error) {
      vibrar(VIBRACION.error);
      const texto = mensajeDeError(error);
      this.errorEnvio.set(texto);
      this.toast.error(texto);
    } finally {
      this.enviando.set(false);
    }
  }

  protected soles(monto: number): string {
    return formatearSoles(monto);
  }
}
