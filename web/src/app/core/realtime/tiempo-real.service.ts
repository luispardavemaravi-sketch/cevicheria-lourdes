import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AuthStore } from '../auth/auth.store';
import { FinSesion } from '../auth/fin-sesion';
import { ConfigService } from '../config/config.service';
import { advertir } from '../registro/registro';
import { esperaDeReconexion } from './backoff';
import { FABRICA_CONEXION_STOMP, type ConexionStomp } from './cliente-stomp';
import { ConexionService, type EstadoConexion } from './conexion.service';
import { leerMensaje, TOPICOS_POR_ROL, type MensajePorTopico, type Topico } from './contrato-ws';

/** inactivo = sin socket (sin sesion o fuera de un panel). */
export type EstadoTiempoReal = 'inactivo' | 'conectado' | 'reconectando' | 'desconectado';

const PARA_EL_INDICADOR: Record<Exclude<EstadoTiempoReal, 'inactivo'>, EstadoConexion> = {
  conectado: 'conectado',
  reconectando: 'reconectando',
  desconectado: 'sin-conexion',
};

type Oyente<T extends Topico> = (mensaje: MensajePorTopico[T]) => void;

/**
 * Cliente de tiempo real (CLAUDE.md, seccion WebSocket y regla 6 del frontend). Unico dueno del socket STOMP.
 *
 * - Arranca solo con `iniciar()`: lo llama el layout de cada panel (/mozo, /caja, /cocina, /admin) al montarse con
 *   sesion, tras el login o al recargar. Nunca en el login. El audio se desbloquea aparte (`SonidoService`).
 * - JWT en el header del CONNECT, nunca en la URL. URL del mismo origen con la ruta de /config.json.
 * - Se suscribe a los topicos que el backend permite al rol (TOPICOS_POR_ROL).
 * - Reconexion con backoff exponencial (1 s -> 30 s) y jitter; al volver la red reintenta en seguida.
 * - Cada CONNECT aceptado (el primero y cada reconexion) avisa `alResincronizar`: los eventos no son la fuente de
 *   verdad, solo dicen que algo cambio. Cada pantalla recarga por REST lo que pudo perderse mientras no escuchaba.
 * - CONNECT rechazado por CREDENCIALES_INVALIDAS (token vencido o revocado: claim "ver"): mismo flujo que un 401.
 *   SERVICIO_NO_DISPONIBLE (base caida): no cierra sesion, muestra "Sin conexion" y sigue reintentando.
 * - Logout o cambio de usuario: cierra el socket (y con el las suscripciones STOMP) y deja de escuchar.
 * - Un mensaje que no calza con el contrato se descarta con un warn, sin romper la pantalla.
 */
@Injectable({ providedIn: 'root' })
export class TiempoRealService {
  private readonly auth = inject(AuthStore);
  private readonly finSesion = inject(FinSesion);
  private readonly config = inject(ConfigService);
  private readonly indicador = inject(ConexionService);
  private readonly fabrica = inject(FABRICA_CONEXION_STOMP);
  private readonly ventana = inject(DOCUMENT).defaultView;

  private readonly actual = signal<EstadoTiempoReal>('inactivo');
  private readonly vueltas = signal(0);
  private readonly oyentes = new Map<Topico, Set<(mensaje: never) => void>>();
  private readonly alResincronizarOyentes = new Set<() => void>();

  private conexion: ConexionStomp | null = null;
  private token: string | null = null;
  private intento = 0;
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  /** inactivo / conectado / reconectando / desconectado. */
  readonly estado = this.actual.asReadonly();
  /** Hay o se busca un socket. */
  readonly activo = computed(() => this.actual() !== 'inactivo');
  /** Sube en cada CONNECT aceptado: alternativa con signals a `alResincronizar`. */
  readonly resincronizaciones = this.vueltas.asReadonly();
  /** Topicos de la sesion actual. */
  readonly topicos = computed(() => {
    const rol = this.auth.rol();
    return rol ? TOPICOS_POR_ROL[rol] : [];
  });

  constructor() {
    // Logout o cambio de usuario (tambien desde otra pestana): fuera el socket y el turno.
    effect(() => {
      const token = this.auth.token();
      untracked(() => {
        if (this.activo() && token !== this.token) {
          this.detener();
        }
      });
    });

    const alVolverLaRed = (): void => {
      if (this.temporizador !== null) {
        this.intento = 0;
        this.reintentarYa();
      }
    };
    this.ventana?.addEventListener('online', alVolverLaRed);
    inject(DestroyRef).onDestroy(() => {
      this.ventana?.removeEventListener('online', alVolverLaRed);
      this.detener();
    });
  }

  /** Lo llama el layout de cada panel al montarse con sesion (tras el login o al recargar). Idempotente. */
  iniciar(): void {
    const token = this.auth.token();
    if (this.activo() || token === null) {
      return;
    }
    this.token = token;
    this.intento = 0;
    this.cambiar('reconectando');
    this.conectar();
  }

  /**
   * Cierra el socket (con el se van las suscripciones STOMP) y deja de escuchar. Los oyentes de `escuchar` y
   * `alResincronizar` son de cada pantalla, que los suelta al destruirse (DestroyRef).
   */
  detener(): void {
    this.limpiarTemporizador();
    const conexion = this.conexion;
    this.conexion = null;
    conexion?.cerrar();
    this.token = null;
    this.intento = 0;
    this.actual.set('inactivo');
    this.indicador.informar(null);
  }

  /** Mensajes de un topico, ya validados y tipados. Devuelve la funcion para dejar de escuchar. */
  escuchar<T extends Topico>(topico: T, oyente: Oyente<T>): () => void {
    let lista = this.oyentes.get(topico);
    if (!lista) {
      lista = new Set();
      this.oyentes.set(topico, lista);
    }
    const guardado = oyente as (mensaje: never) => void;
    lista.add(guardado);
    return () => this.oyentes.get(topico)?.delete(guardado);
  }

  /** Cada CONNECT aceptado: recargar por REST. Devuelve la funcion para dejar de escuchar. */
  alResincronizar(oyente: () => void): () => void {
    this.alResincronizarOyentes.add(oyente);
    return () => this.alResincronizarOyentes.delete(oyente);
  }

  private conectar(): void {
    const token = this.token;
    if (token === null) {
      return;
    }
    const ruta = this.config.config().tiempoRealRuta;
    const ubicacion = this.ventana?.location;
    const esquema = ubicacion?.protocol === 'https:' ? 'wss' : 'ws';
    const conexion: ConexionStomp = this.fabrica({
      url: `${esquema}://${ubicacion?.host ?? 'localhost'}${ruta}`,
      token,
      alConectar: () => this.alConectar(conexion),
      alRechazar: (codigo) => this.alRechazar(conexion, codigo),
      alCerrar: () => this.alCerrar(conexion),
    });
    this.conexion = conexion;
    conexion.abrir();
  }

  private alConectar(conexion: ConexionStomp): void {
    if (conexion !== this.conexion) {
      return;
    }
    this.intento = 0;
    for (const topico of this.topicos()) {
      conexion.suscribir(topico, (cuerpo) => this.repartir(topico, cuerpo));
    }
    this.cambiar('conectado');
    this.vueltas.update((n) => n + 1);
    for (const oyente of [...this.alResincronizarOyentes]) {
      oyente();
    }
  }

  private alRechazar(conexion: ConexionStomp, codigo: string): void {
    if (conexion !== this.conexion) {
      return;
    }
    if (codigo === 'CREDENCIALES_INVALIDAS') {
      this.detener();
      this.finSesion.terminar();
      return;
    }
    if (codigo === 'SERVICIO_NO_DISPONIBLE') {
      // La base no responde: la sesion sigue siendo valida. El socket se cierra y `alCerrar` agenda el reintento.
      this.cambiar('desconectado');
      return;
    }
    advertir('El servidor rechazó el tiempo real', codigo || 'sin código');
  }

  private alCerrar(conexion: ConexionStomp): void {
    if (conexion !== this.conexion) {
      return;
    }
    this.conexion = null;
    if (this.actual() !== 'desconectado') {
      this.cambiar(this.ventana?.navigator.onLine === false ? 'desconectado' : 'reconectando');
    }
    this.agendarReintento();
  }

  private agendarReintento(): void {
    this.limpiarTemporizador();
    const espera = esperaDeReconexion(this.intento);
    this.intento++;
    this.temporizador = setTimeout(() => this.reintentarYa(), espera);
  }

  private reintentarYa(): void {
    this.limpiarTemporizador();
    if (this.token !== null && this.conexion === null) {
      this.conectar();
    }
  }

  private limpiarTemporizador(): void {
    if (this.temporizador !== null) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
  }

  private repartir<T extends Topico>(topico: T, cuerpo: string): void {
    const mensaje = leerMensaje(topico, cuerpo);
    if (mensaje === null) {
      advertir('Mensaje de tiempo real desconocido, descartado', topico);
      return;
    }
    for (const oyente of [...(this.oyentes.get(topico) ?? [])]) {
      (oyente as Oyente<T>)(mensaje);
    }
  }

  private cambiar(estado: Exclude<EstadoTiempoReal, 'inactivo'>): void {
    this.actual.set(estado);
    this.indicador.informar(PARA_EL_INDICADOR[estado]);
  }
}
