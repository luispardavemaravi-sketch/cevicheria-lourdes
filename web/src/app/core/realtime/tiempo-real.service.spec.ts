import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { sesionDe } from '../../../testing/sesiones';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from '../auth/auth.store';
import type { Rol } from '../auth/sesion';
import { ESPERA_INICIAL_MS, ESPERA_MAXIMA_MS } from './backoff';
import { FABRICA_CONEXION_STOMP, type ConexionStomp, type OpcionesConexion } from './cliente-stomp';
import { ConexionService } from './conexion.service';
import { TiempoRealService } from './tiempo-real.service';

/** Conexion STOMP falsa: la prueba decide cuando conecta, rechaza o se cae. */
class ConexionFalsa implements ConexionStomp {
  abierta = false;
  cerrada = false;
  readonly suscripciones = new Map<string, (cuerpo: string) => void>();

  constructor(readonly opciones: OpcionesConexion) {}

  abrir(): void {
    this.abierta = true;
  }
  cerrar(): void {
    this.cerrada = true;
  }
  suscribir(destino: string, alRecibir: (cuerpo: string) => void): void {
    this.suscripciones.set(destino, alRecibir);
  }

  conectar(): void {
    this.opciones.alConectar();
  }
  rechazar(codigo: string): void {
    this.opciones.alRechazar(codigo);
    this.opciones.alCerrar();
  }
  caer(): void {
    this.opciones.alCerrar();
  }
  recibir(destino: string, cuerpo: unknown): void {
    this.suscripciones.get(destino)?.(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo));
  }
}

const MESA_OCUPADA = { tipo: 'MESA_ESTADO_CAMBIADO', mesa: 3, estado: 'OCUPADA' };

describe('TiempoRealService', () => {
  let conexiones: ConexionFalsa[];
  let servicio: TiempoRealService;
  let auth: AuthStore;

  const ultima = (): ConexionFalsa => {
    const c = conexiones.at(-1);
    if (!c) {
      throw new Error('aun no hay conexion');
    }
    return c;
  };

  function preparar(rol: Rol): void {
    auth.iniciar(sesionDe(rol));
    TestBed.tick();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // jitter neutro: esperas exactas
    localStorage.clear();
    conexiones = [];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: FABRICA_CONEXION_STOMP,
          useValue: (o: OpcionesConexion) => {
            const c = new ConexionFalsa(o);
            conexiones.push(c);
            return c;
          },
        },
      ],
    });
    auth = TestBed.inject(AuthStore);
    servicio = TestBed.inject(TiempoRealService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('no abre ningun socket hasta el gesto "Iniciar turno"', () => {
    preparar('MOZO');
    vi.advanceTimersByTime(60_000);

    expect(conexiones).toHaveLength(0);
    expect(servicio.estado()).toBe('inactivo');
  });

  it('sin sesion, "Iniciar turno" no hace nada', () => {
    servicio.iniciarTurno();

    expect(conexiones).toHaveLength(0);
  });

  it('usa el mismo origen con la ruta de config.json y manda el JWT aparte, nunca en la URL', () => {
    preparar('MOZO');
    servicio.iniciarTurno();

    expect(ultima().opciones.url).toBe(`ws://${location.host}/ws`);
    expect(ultima().opciones.url).not.toContain('jwt');
    expect(ultima().opciones.token).toBe('jwt.mozo');
    expect(ultima().abierta).toBe(true);
  });

  it.each([
    ['COCINA', ['/topic/cocina', '/topic/avisos']],
    ['MOZO', ['/topic/mesas', '/topic/pedidos-listos', '/topic/avisos']],
    ['ADMIN', ['/topic/cocina', '/topic/avisos', '/topic/mesas', '/topic/pedidos-listos']],
  ] as const)('%s se suscribe solo a lo que el backend le permite', (rol, topicos) => {
    preparar(rol);
    servicio.iniciarTurno();
    ultima().conectar();

    expect([...ultima().suscripciones.keys()]).toEqual(topicos);
  });

  it('pasa el estado al indicador de la cabecera: reconectando, conectado y de vuelta a la red', () => {
    const indicador = TestBed.inject(ConexionService);
    preparar('MOZO');

    servicio.iniciarTurno();
    expect(indicador.estado()).toBe('reconectando');
    ultima().conectar();
    expect(servicio.estado()).toBe('conectado');
    expect(indicador.estado()).toBe('conectado');
    ultima().caer();
    expect(indicador.estado()).toBe('reconectando');

    servicio.detener();
    expect(indicador.estado()).toBe('conectado'); // la red del dispositivo
  });

  it('reintenta con backoff exponencial 1 s, 2 s, 4 s... hasta 30 s, y vuelve a 1 s al conectar', () => {
    preparar('MOZO');
    servicio.iniciarTurno();
    const esperas: number[] = [];

    for (let i = 0; i < 7; i++) {
      const antes = conexiones.length;
      ultima().caer();
      let ms = 0;
      while (conexiones.length === antes) {
        vi.advanceTimersByTime(100);
        ms += 100;
      }
      esperas.push(ms);
    }
    expect(esperas).toEqual([
      1_000,
      2_000,
      4_000,
      8_000,
      16_000,
      ESPERA_MAXIMA_MS,
      ESPERA_MAXIMA_MS,
    ]);

    ultima().conectar();
    ultima().caer();
    vi.advanceTimersByTime(ESPERA_INICIAL_MS - 100);
    const antes = conexiones.length;
    vi.advanceTimersByTime(100);
    expect(conexiones.length).toBe(antes + 1);
  });

  it('al volver la red reintenta en seguida, sin esperar el backoff', () => {
    preparar('MOZO');
    servicio.iniciarTurno();
    for (let i = 0; i < 5; i++) {
      ultima().caer();
      vi.advanceTimersByTime(ESPERA_MAXIMA_MS);
    }
    ultima().caer();
    const antes = conexiones.length;

    window.dispatchEvent(new Event('online'));

    expect(conexiones.length).toBe(antes + 1);
  });

  it('avisa "resincronizar" en cada CONNECT aceptado: el primero y cada reconexion', () => {
    preparar('MOZO');
    const resincronizar = vi.fn();
    servicio.alResincronizar(resincronizar);
    servicio.iniciarTurno();

    ultima().conectar();
    expect(resincronizar).toHaveBeenCalledTimes(1);

    ultima().caer();
    vi.advanceTimersByTime(ESPERA_INICIAL_MS);
    expect(resincronizar).toHaveBeenCalledTimes(1); // aun no conecta
    ultima().conectar();

    expect(resincronizar).toHaveBeenCalledTimes(2);
    expect(servicio.resincronizaciones()).toBe(2);
  });

  it('reparte los mensajes validos, tipados, a quien escucha el topico', () => {
    preparar('MOZO');
    const oyente = vi.fn();
    servicio.escuchar('/topic/mesas', oyente);
    servicio.iniciarTurno();
    ultima().conectar();

    ultima().recibir('/topic/mesas', MESA_OCUPADA);

    expect(oyente).toHaveBeenCalledWith(MESA_OCUPADA);
  });

  it('descarta un mensaje desconocido con un warn y sigue funcionando', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    preparar('MOZO');
    const oyente = vi.fn();
    servicio.escuchar('/topic/mesas', oyente);
    servicio.iniciarTurno();
    ultima().conectar();

    ultima().recibir('/topic/mesas', { tipo: 'OTRA_COSA', mesa: 3 });
    ultima().recibir('/topic/mesas', 'no es json');
    ultima().recibir('/topic/mesas', MESA_OCUPADA);

    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]?.[0]).toContain('/topic/mesas');
    expect(oyente).toHaveBeenCalledTimes(1);
    expect(servicio.estado()).toBe('conectado');
  });

  it('en logout cierra el socket, no reintenta y no vuelve a conectar solo', () => {
    preparar('MOZO');
    servicio.iniciarTurno();
    ultima().conectar();
    const conexion = ultima();

    auth.cerrar();
    TestBed.tick();
    vi.advanceTimersByTime(60_000);

    expect(conexion.cerrada).toBe(true);
    expect(conexiones).toHaveLength(1);
    expect(servicio.estado()).toBe('inactivo');
  });

  it('si cambia el usuario cierra el socket del anterior y espera un nuevo "Iniciar turno"', () => {
    preparar('MOZO');
    servicio.iniciarTurno();
    ultima().conectar();
    const delMozo = ultima();

    auth.iniciar(sesionDe('COCINA', 'Julio'));
    TestBed.tick();

    expect(delMozo.cerrada).toBe(true);
    expect(servicio.activo()).toBe(false);
    servicio.iniciarTurno();
    expect(ultima().opciones.token).toBe('jwt.cocina');
  });

  it('credenciales revocadas (CREDENCIALES_INVALIDAS): cierra sesion como un 401 y no reintenta', () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const aviso = vi.spyOn(TestBed.inject(ToastService), 'aviso');
    preparar('MOZO');
    servicio.iniciarTurno();

    ultima().rechazar('CREDENCIALES_INVALIDAS');
    vi.advanceTimersByTime(60_000);

    expect(auth.autenticado()).toBe(false);
    expect(localStorage.getItem('cl.sesion')).toBeNull();
    expect(navegar).toHaveBeenCalledWith('/login');
    expect(aviso).toHaveBeenCalledWith('Tu sesión terminó. Vuelve a ingresar');
    expect(conexiones).toHaveLength(1);
    expect(servicio.estado()).toBe('inactivo');
  });

  it('base caida (SERVICIO_NO_DISPONIBLE): no cierra sesion, muestra "Sin conexion" y reintenta', () => {
    const indicador = TestBed.inject(ConexionService);
    preparar('MOZO');
    servicio.iniciarTurno();

    ultima().rechazar('SERVICIO_NO_DISPONIBLE');

    expect(auth.autenticado()).toBe(true);
    expect(servicio.estado()).toBe('desconectado');
    expect(indicador.estado()).toBe('sin-conexion');
    vi.advanceTimersByTime(ESPERA_INICIAL_MS);
    expect(conexiones).toHaveLength(2);

    ultima().conectar();
    expect(indicador.estado()).toBe('conectado');
  });

  it('ignora lo que llega de una conexion vieja (ya reemplazada)', () => {
    preparar('MOZO');
    servicio.iniciarTurno();
    const vieja = ultima();
    vieja.caer();
    vi.advanceTimersByTime(ESPERA_INICIAL_MS);

    vieja.conectar();

    expect(servicio.estado()).toBe('reconectando');
  });
});
