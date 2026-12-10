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
import { LucideCheck } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { mensajeDeError } from '../../../../../core/errores/mensajes';
import { Boton } from '../../../../../shared/ui/boton/boton';
import { Dialogo } from '../../../../../shared/ui/dialogo/dialogo';
import { IndicadorPin } from '../../../../../shared/ui/indicador-pin/indicador-pin';
import { TecladoNumerico } from '../../../../../shared/ui/teclado-numerico/teclado-numerico';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../../../shared/util/haptica';
import {
  LONGITUD_PIN,
  esPinValido,
  leerUsuario,
  rutaUsuario,
  type UsuarioItem,
} from '../../data-access/usuarios';

/**
 * F-21: dialogo para cambiar el PIN de 4 digitos de un usuario (`PATCH /usuarios/{id}`, HU-02).
 * Reutiliza IndicadorPin + TecladoNumerico para que nunca se muestre el PIN ingresado en claro.
 */
@Component({
  selector: 'app-dialogo-pin',
  imports: [Dialogo, Boton, IndicadorPin, TecladoNumerico, LucideCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      [titulo]="titulo()"
      descripcion="Ingresa un nuevo PIN de 4 dígitos. También desbloquea al usuario y cierra su sesión actual."
      modo="hoja"
      [cerrarAlTocarFondo]="false"
      [(abierto)]="abierto"
    >
      <div class="flex flex-col gap-4">
        @if (errorEnvio(); as errEnvio) {
          <div
            role="alert"
            class="rounded-xl bg-tinte-peligro p-3 text-sm font-semibold text-tinta-peligro ring-1 ring-trazo-peligro"
            data-testid="error-pin-usuario"
          >
            {{ errEnvio }}
          </div>
        }

        <div class="py-1">
          <app-indicador-pin [cantidad]="pin().length" [errores]="sacudidas()" />
        </div>

        <app-teclado-numerico
          [deshabilitado]="guardando()"
          (digito)="agregarDigito($event)"
          (borrar)="borrarDigito()"
          (limpiar)="limpiarPin()"
        />
      </div>

      <ng-container acciones>
        <button
          appBoton
          type="button"
          variante="secundario"
          [deshabilitado]="guardando()"
          (click)="abierto.set(false)"
        >
          Cancelar
        </button>
        <button
          appBoton
          type="button"
          variante="primario"
          [cargando]="guardando()"
          [deshabilitado]="!puedeGuardar()"
          (click)="guardar()"
        >
          <svg lucideCheck class="size-5 shrink-0" aria-hidden="true"></svg>
          Guardar PIN
        </button>
      </ng-container>
    </app-dialogo>
  `,
})
export class DialogoPin {
  readonly abierto = model(false);
  readonly usuario = input<UsuarioItem | null>(null);
  readonly guardado = output<UsuarioItem>();

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);

  protected readonly pin = signal('');
  protected readonly sacudidas = signal(0);
  protected readonly guardando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);

  protected readonly titulo = computed(() => {
    const u = this.usuario();
    return u ? `Cambiar PIN · ${u.nombre}` : 'Cambiar PIN';
  });
  protected readonly puedeGuardar = computed(
    () => !this.guardando() && this.usuario() !== null && esPinValido(this.pin()),
  );

  constructor() {
    effect(() => {
      const estaAbierto = this.abierto();
      const u = this.usuario();
      if (estaAbierto && u) {
        untracked(() => this.reiniciar());
      }
    });
  }

  private reiniciar(): void {
    this.pin.set('');
    this.sacudidas.set(0);
    this.errorEnvio.set(null);
  }

  protected agregarDigito(digito: string): void {
    if (this.pin().length >= LONGITUD_PIN || !/^\d$/.test(digito)) {
      return;
    }
    this.errorEnvio.set(null);
    this.pin.update((p) => `${p}${digito}`);
  }

  protected borrarDigito(): void {
    this.errorEnvio.set(null);
    this.pin.update((p) => p.slice(0, -1));
  }

  protected limpiarPin(): void {
    this.errorEnvio.set(null);
    this.pin.set('');
  }

  protected async guardar(): Promise<void> {
    const u = this.usuario();
    const nuevoPin = this.pin();
    if (!u || !esPinValido(nuevoPin) || this.guardando()) {
      return;
    }

    this.guardando.set(true);
    this.errorEnvio.set(null);
    try {
      const crudo = await firstValueFrom(this.http.patch(rutaUsuario(u.id), { pin: nuevoPin }));
      const actualizado = leerUsuario(crudo);
      vibrar(VIBRACION.confirmacion);
      this.toast.exito(`PIN de ${actualizado.nombre} actualizado`);
      this.abierto.set(false);
      this.guardado.emit(actualizado);
    } catch (error) {
      vibrar(VIBRACION.error);
      this.sacudidas.update((n) => n + 1);
      const texto = mensajeDeError(error);
      this.errorEnvio.set(texto);
      this.toast.error(texto);
    } finally {
      this.guardando.set(false);
    }
  }
}
