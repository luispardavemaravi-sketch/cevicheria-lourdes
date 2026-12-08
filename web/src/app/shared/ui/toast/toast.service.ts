import { Injectable, signal } from '@angular/core';

export type TipoToast = 'exito' | 'error' | 'info' | 'aviso';

export interface AccionToast {
  /** Verbo corto: "Deshacer", "Reintentar". */
  readonly texto: string;
  readonly ejecutar: () => void;
}

export interface Toast {
  readonly id: number;
  readonly tipo: TipoToast;
  readonly mensaje: string;
  readonly accion?: AccionToast;
}

export interface OpcionesToast {
  /** Milisegundos en pantalla; por defecto segun el tipo. 0 = hasta que se cierre a mano. */
  readonly duracionMs?: number;
  readonly accion?: AccionToast;
}

/** Los errores se quedan mas tiempo: hay que alcanzar a leerlos con las manos ocupadas. */
export const DURACION_POR_TIPO: Record<TipoToast, number> = {
  exito: 3500,
  info: 3500,
  aviso: 5000,
  error: 6000,
};

/** Mas de 3 tapan la pantalla del celular: se descarta el mas antiguo. */
export const MAXIMO_TOASTS = 3;

/**
 * Mensajes breves y animados. Los muestra <app-toasts>, que vive una sola vez en la raiz de la app.
 *
 *   toast.exito('Pedido enviado a cocina');
 *   toast.info('Mesa 4 lista', { accion: { texto: 'Deshacer', ejecutar: () => ... }, duracionMs: 10_000 });
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly lista = signal<readonly Toast[]>([]);
  private readonly temporizadores = new Map<number, ReturnType<typeof setTimeout>>();
  private siguienteId = 1;

  readonly toasts = this.lista.asReadonly();

  mostrar(tipo: TipoToast, mensaje: string, opciones: OpcionesToast = {}): number {
    const toast: Toast = { id: this.siguienteId++, tipo, mensaje, accion: opciones.accion };
    const actuales = this.lista();
    const sobrantes = actuales.slice(0, Math.max(0, actuales.length - (MAXIMO_TOASTS - 1)));
    sobrantes.forEach((t) => this.cancelarTemporizador(t.id));
    this.lista.set([...actuales.slice(sobrantes.length), toast]);

    const duracion = opciones.duracionMs ?? DURACION_POR_TIPO[tipo];
    if (duracion > 0) {
      this.temporizadores.set(
        toast.id,
        setTimeout(() => this.cerrar(toast.id), duracion),
      );
    }
    return toast.id;
  }

  exito(mensaje: string, opciones?: OpcionesToast): number {
    return this.mostrar('exito', mensaje, opciones);
  }

  error(mensaje: string, opciones?: OpcionesToast): number {
    return this.mostrar('error', mensaje, opciones);
  }

  info(mensaje: string, opciones?: OpcionesToast): number {
    return this.mostrar('info', mensaje, opciones);
  }

  aviso(mensaje: string, opciones?: OpcionesToast): number {
    return this.mostrar('aviso', mensaje, opciones);
  }

  cerrar(id: number): void {
    this.cancelarTemporizador(id);
    this.lista.update((actuales) => actuales.filter((t) => t.id !== id));
  }

  /** Ejecuta la accion del toast y lo cierra. */
  ejecutarAccion(id: number): void {
    const toast = this.lista().find((t) => t.id === id);
    if (!toast?.accion) {
      return;
    }
    this.cerrar(id);
    toast.accion.ejecutar();
  }

  private cancelarTemporizador(id: number): void {
    const temporizador = this.temporizadores.get(id);
    if (temporizador !== undefined) {
      clearTimeout(temporizador);
      this.temporizadores.delete(id);
    }
  }
}
