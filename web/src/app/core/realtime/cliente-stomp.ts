import { InjectionToken } from '@angular/core';
import { Client } from '@stomp/stompjs';

/** Heartbeats de 10 s en ambos sentidos (el backend late igual): un socket muerto se detecta en ~20 s. */
export const LATIDO_MS = 10_000;

/** Lo que el TiempoRealService necesita de una conexion STOMP. Una conexion = un intento. */
export interface ConexionStomp {
  /** Abre el socket y manda CONNECT. */
  abrir(): void;
  /** Cierra sin avisar a `alCerrar` (logout, cambio de usuario). */
  cerrar(): void;
  suscribir(destino: string, alRecibir: (cuerpo: string) => void): void;
}

export interface OpcionesConexion {
  readonly url: string;
  /** Va en el header Authorization del frame CONNECT, nunca en la URL. */
  readonly token: string;
  readonly alConectar: () => void;
  /** Frame ERROR del servidor: `codigo` es su header `message` (StompErrorHandler del backend). */
  readonly alRechazar: (codigo: string) => void;
  /** El socket se cerro (por error, por la red o por el servidor). */
  readonly alCerrar: () => void;
}

export type FabricaConexionStomp = (opciones: OpcionesConexion) => ConexionStomp;

/**
 * Conexion real con @stomp/stompjs. La reconexion propia de la libreria va apagada (`reconnectDelay: 0`):
 * la maneja TiempoRealService con backoff exponencial y jitter, y cada intento usa un cliente nuevo.
 */
export const conexionStompJs: FabricaConexionStomp = (o) => {
  let cerradoAPedido = false;
  const cliente = new Client({
    brokerURL: o.url,
    connectHeaders: { Authorization: `Bearer ${o.token}` },
    heartbeatIncoming: LATIDO_MS,
    heartbeatOutgoing: LATIDO_MS,
    reconnectDelay: 0,
    onConnect: () => o.alConectar(),
    onStompError: (frame) => o.alRechazar(frame.headers['message'] ?? ''),
    onWebSocketClose: () => {
      if (!cerradoAPedido) {
        o.alCerrar();
      }
    },
  });
  return {
    abrir: () => cliente.activate(),
    cerrar: () => {
      cerradoAPedido = true;
      void cliente.deactivate();
    },
    suscribir: (destino, alRecibir) => {
      cliente.subscribe(destino, (mensaje) => alRecibir(mensaje.body));
    },
  };
};

export const FABRICA_CONEXION_STOMP = new InjectionToken<FabricaConexionStomp>(
  'FABRICA_CONEXION_STOMP',
  { providedIn: 'root', factory: () => conexionStompJs },
);
