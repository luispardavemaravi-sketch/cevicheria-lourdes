import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideRefreshCw, LucideWifi, LucideWifiOff } from '@lucide/angular';
import type { EstadoConexion } from '../../../core/realtime/conexion.service';

const TEXTO: Record<EstadoConexion, string> = {
  conectado: 'En línea',
  reconectando: 'Reconectando…',
  'sin-conexion': 'Sin conexión',
};

const PUNTO: Record<EstadoConexion, string> = {
  conectado: 'bg-exito-400',
  reconectando: 'bg-atencion-400 animate-pulso',
  'sin-conexion': 'bg-peligro-400',
};

/**
 * Estado de la conexion para la cabecera (sobre el degradado oceano). Se distingue por icono y texto, no solo por
 * el color del punto (regla 11). En celular el texto queda solo para lectores de pantalla.
 *
 *   <app-indicador-conexion [estado]="conexion.estado()" />
 */
@Component({
  selector: 'app-indicador-conexion',
  imports: [LucideWifi, LucideWifiOff, LucideRefreshCw],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'inline-flex min-h-10 items-center gap-2 rounded-full bg-vidrio px-3 text-sm font-medium text-white ring-1 ring-vidrio-borde',
    role: 'status',
    '[attr.data-estado]': 'estado()',
    '[attr.title]': 'texto()',
  },
  template: `
    <span class="relative grid size-2.5 place-items-center" aria-hidden="true">
      <span class="size-2.5 rounded-full" [class]="punto()"></span>
    </span>
    @switch (estado()) {
      @case ('conectado') {
        <svg lucideWifi class="size-4 shrink-0" aria-hidden="true"></svg>
      }
      @case ('reconectando') {
        <svg lucideRefreshCw class="size-4 shrink-0 animate-spin" aria-hidden="true"></svg>
      }
      @default {
        <svg lucideWifiOff class="size-4 shrink-0" aria-hidden="true"></svg>
      }
    }
    <span class="sr-only sm:not-sr-only">{{ texto() }}</span>
  `,
})
export class IndicadorConexion {
  readonly estado = input.required<EstadoConexion>();

  protected readonly texto = computed(() => TEXTO[this.estado()]);
  protected readonly punto = computed(() => PUNTO[this.estado()]);
}
