import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type EstadoConexion = 'conectado' | 'reconectando' | 'sin-conexion';

/**
 * Estado de conexion que muestra la cabecera. Sin turno iniciado refleja la red del dispositivo (eventos
 * online/offline); con el turno iniciado manda el TiempoRealService (`informar`), que sabe si el servidor responde.
 */
@Injectable({ providedIn: 'root' })
export class ConexionService {
  private readonly ventana = inject(DOCUMENT).defaultView;
  private readonly red = signal<EstadoConexion>(
    this.ventana?.navigator.onLine === false ? 'sin-conexion' : 'conectado',
  );
  private readonly tiempoReal = signal<EstadoConexion | null>(null);

  readonly estado = computed(() =>
    this.red() === 'sin-conexion' ? 'sin-conexion' : (this.tiempoReal() ?? this.red()),
  );

  constructor() {
    const enLinea = (): void => this.red.set('conectado');
    const sinRed = (): void => this.red.set('sin-conexion');
    this.ventana?.addEventListener('online', enLinea);
    this.ventana?.addEventListener('offline', sinRed);
    inject(DestroyRef).onDestroy(() => {
      this.ventana?.removeEventListener('online', enLinea);
      this.ventana?.removeEventListener('offline', sinRed);
    });
  }

  /** Estado del tiempo real; `null` (turno detenido) vuelve a mostrar el de la red. */
  informar(estado: EstadoConexion | null): void {
    this.tiempoReal.set(estado);
  }
}
