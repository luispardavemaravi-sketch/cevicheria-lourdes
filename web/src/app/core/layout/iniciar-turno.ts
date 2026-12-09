import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { LucidePlay } from '@lucide/angular';
import { Boton } from '../../shared/ui/boton/boton';
import { SonidoService } from '../../shared/util/sonido';
import { TiempoRealService } from '../realtime/tiempo-real.service';

/**
 * Gesto de inicio del turno (CLAUDE.md, regla 13). El navegador no deja sonar nada sin un toque previo, y el tiempo
 * real arranca con ese mismo toque: sin turno no hay socket. En cocina ademas pide pantalla completa. Se muestra
 * hasta que se toca; al recargar la tablet se vuelve a pedir (el audio tambien se vuelve a bloquear).
 */
@Component({
  selector: 'app-iniciar-turno',
  imports: [Boton, LucidePlay],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class:
      'flex flex-col items-start gap-3 rounded-2xl bg-superficie p-4 shadow-tarjeta ring-1 ring-borde sm:flex-row sm:items-center sm:justify-between',
  },
  template: `
    <div>
      <p class="font-semibold text-texto">Tu turno aún no empieza</p>
      <p class="text-texto-suave">
        {{
          pantallaCompleta()
            ? 'Al iniciarlo recibes los pedidos en vivo, con sonido y pantalla completa.'
            : 'Al iniciarlo recibes los pedidos y avisos en vivo, con sonido.'
        }}
      </p>
    </div>
    <button appBoton type="button" tamano="grande" (click)="iniciar()">
      <svg lucidePlay class="size-5 shrink-0" aria-hidden="true"></svg>
      Iniciar turno
    </button>
  `,
})
export class IniciarTurno {
  /** En cocina (kiosko) solicita pantalla completa ademas de activar sonido y WebSocket. */
  readonly pantallaCompleta = input(false);

  private readonly documento = inject(DOCUMENT);
  private readonly sonido = inject(SonidoService);
  protected readonly tiempoReal = inject(TiempoRealService);

  protected iniciar(): void {
    this.sonido.activar();
    this.tiempoReal.iniciarTurno();
    if (this.pantallaCompleta() && !this.documento.fullscreenElement) {
      void this.documento.documentElement.requestFullscreen?.()?.catch(() => undefined);
    }
  }
}
