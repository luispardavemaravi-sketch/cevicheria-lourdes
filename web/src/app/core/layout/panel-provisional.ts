import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { EstadoVacio } from '../../shared/ui/estado-vacio/estado-vacio';

/**
 * Contenido de un panel que aun no tiene pantalla (cada F-HU lo reemplaza por la suya). Titulo y texto llegan por
 * `data` de la ruta.
 */
@Component({
  selector: 'app-panel-provisional',
  imports: [EstadoVacio],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex flex-1 flex-col gap-6' },
  template: `
    <h1 class="font-display text-2xl font-bold tracking-tight text-texto">{{ titulo() }}</h1>
    <div
      class="grid flex-1 place-items-center rounded-2xl bg-superficie shadow-tarjeta ring-1 ring-borde"
    >
      <app-estado-vacio titulo="Pantalla en preparación" [descripcion]="descripcion()" />
    </div>
  `,
})
export class PanelProvisional {
  readonly titulo = input('');
  readonly descripcion = input('');
}
