import { ChangeDetectionStrategy, Component } from '@angular/core';
import { EstadoVacio } from '../../../shared/ui/estado-vacio/estado-vacio';
import { CuadriculaAvisos } from '../../avisos/pages/cuadricula-avisos';

/**
 * Panel de Caja (ADMIN). La apertura de caja llega en F-15 y el cobro en F-16; mientras tanto el panel ya ofrece la
 * cuadricula de avisos de insumo en modo pedir (F-12, HU-28), que tambien va en Caja.
 */
@Component({
  selector: 'app-caja-page',
  imports: [EstadoVacio, CuadriculaAvisos],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-6' },
  template: `
    <h1 class="font-display text-2xl font-bold tracking-tight text-texto">Caja</h1>
    <div class="grid place-items-center rounded-2xl bg-superficie py-6 shadow-tarjeta ring-1 ring-borde">
      <app-estado-vacio
        titulo="Pantalla en preparación"
        descripcion="Aquí abrirás la caja del día y cobrarás las cuentas."
      />
    </div>
    <app-cuadricula-avisos />
  `,
})
export class CajaPage {}
