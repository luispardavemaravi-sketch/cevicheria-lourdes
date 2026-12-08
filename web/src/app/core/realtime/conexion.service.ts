import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type EstadoConexion = 'conectado' | 'reconectando' | 'sin-conexion';

/**
 * Estado de conexion que muestra la cabecera. Hasta F-06 solo refleja la red del dispositivo (eventos
 * online/offline); F-06 lo alimenta desde el StompService (conectado / reconectando / sin conexion con el
 * servidor) llamando a `informar`.
 */
@Injectable({ providedIn: 'root' })
export class ConexionService {
  private readonly ventana = inject(DOCUMENT).defaultView;
  private readonly actual = signal<EstadoConexion>(
    this.ventana?.navigator.onLine === false ? 'sin-conexion' : 'conectado',
  );

  readonly estado = this.actual.asReadonly();

  constructor() {
    const enLinea = (): void => this.actual.set('conectado');
    const sinRed = (): void => this.actual.set('sin-conexion');
    this.ventana?.addEventListener('online', enLinea);
    this.ventana?.addEventListener('offline', sinRed);
    inject(DestroyRef).onDestroy(() => {
      this.ventana?.removeEventListener('online', enLinea);
      this.ventana?.removeEventListener('offline', sinRed);
    });
  }

  informar(estado: EstadoConexion): void {
    this.actual.set(estado);
  }
}
