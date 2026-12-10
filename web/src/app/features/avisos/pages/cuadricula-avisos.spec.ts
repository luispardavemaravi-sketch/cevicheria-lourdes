import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { sesionDe } from '../../../../testing/sesiones';
import { TiempoRealFalso } from '../../../../testing/tiempo-real-falso';
import { AuthStore } from '../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../core/http/interceptores';
import { TiempoRealService } from '../../../core/realtime/tiempo-real.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { SonidoService } from '../../../shared/util/sonido';
import {
  RUTA_AVISOS,
  RUTA_ENVIAR_AVISO,
  RUTA_INSUMOS,
  rutaEstadoAviso,
} from '../data-access/avisos';
import { CuadriculaAvisos } from './cuadricula-avisos';

const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

function pagina(contenido: object[]): object {
  return {
    contenido,
    pagina: 0,
    tamano: 100,
    totalElementos: contenido.length,
    totalPaginas: contenido.length > 0 ? 1 : 0,
  };
}

const INSUMOS = [
  { id: 1, nombre: 'Ceviche', orden: 1, activo: true },
  { id: 2, nombre: 'Cancha', orden: 2, activo: true },
  { id: 3, nombre: 'Camote', orden: 3, activo: true },
  { id: 4, nombre: 'Cebolla', orden: 4, activo: true },
  { id: 5, nombre: 'Fideos', orden: 5, activo: true },
];

function aviso(id: number, insumoId: number, extra: object): object {
  return {
    id,
    insumoId,
    insumo: 'x',
    prioridad: 'NORMAL',
    estado: 'PENDIENTE',
    creadoEn: '2026-12-08T14:50:00Z',
    ...extra,
  };
}

const AVISOS = [
  aviso(10, 1, { prioridad: 'NORMAL', estado: 'PENDIENTE' }),
  aviso(11, 2, { prioridad: 'URGENTE', estado: 'PREPARANDO', preparandoEn: '2026-12-08T14:58:00Z' }),
  aviso(12, 3, { estado: 'LISTO', listoEn: '2026-12-08T14:59:50Z' }),
  aviso(13, 4, { estado: 'LISTO', listoEn: '2026-12-08T14:58:00Z' }),
];

describe('CuadriculaAvisos en modo pedir (F-12)', () => {
  let fixture: ComponentFixture<CuadriculaAvisos>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
  let vista: HTMLElement;

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const botones = (): HTMLButtonElement[] => [
    ...vista.querySelectorAll<HTMLButtonElement>('app-boton-insumo button'),
  ];
  const boton = (nombre: string): HTMLButtonElement => {
    const b = botones().find((x) => (x.textContent ?? '').includes(nombre));
    if (!b) {
      throw new Error(`no hay boton ${nombre}`);
    }
    return b;
  };
  const texto = (b: HTMLElement): string => (b.textContent ?? '').replace(/\s+/g, ' ').trim();

  async function cargar(insumos: object[] = INSUMOS, avisos: object[] = AVISOS): Promise<void> {
    http.expectOne(RUTA_INSUMOS).flush(pagina(insumos), { headers: { Date: HORA_SERVIDOR } });
    http.expectOne(RUTA_AVISOS).flush(pagina(avisos), { headers: { Date: HORA_SERVIDOR } });
    await render();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T15:00:00Z'));
    localStorage.clear();
    tiempoReal = new TiempoRealFalso();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        { provide: TiempoRealService, useValue: tiempoReal },
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('MOZO'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CuadriculaAvisos);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('mientras carga muestra el esqueleto', () => {
    expect(vista.querySelector('[aria-busy="true"]')?.textContent).toContain('Cargando insumos');
    http.expectOne(RUTA_INSUMOS);
    http.expectOne(RUTA_AVISOS);
  });

  it('sin insumos activos muestra el estado vacio', async () => {
    await cargar([], []);

    expect(vista.textContent).toContain('No hay insumos para avisar');
  });

  it('pinta cada estado con texto: pendiente, preparando (urgente), listo reciente y listo viejo en gris', async () => {
    await cargar();

    expect(botones()).toHaveLength(5);
    expect(texto(boton('Ceviche'))).toContain('Pedido a cocina');
    expect(vista.querySelectorAll('[data-testid="chip-urgente"]')).toHaveLength(1);
    expect(texto(boton('Cancha'))).toContain('Cocina preparando');
    expect(texto(boton('Cancha'))).toContain('URGENTE');
    expect(boton('Cancha').querySelector('.animate-parpadeo')).toBeNull();
    expect(texto(boton('Camote'))).toContain('Listo');
    expect(texto(boton('Cebolla'))).toContain('Sin aviso');
    expect(texto(boton('Fideos'))).toContain('Sin aviso');
  });

  it('un URGENTE pendiente parpadea y lleva el chip coral', async () => {
    await cargar(INSUMOS, [aviso(20, 5, { prioridad: 'URGENTE' })]);

    expect(boton('Fideos').querySelector('[data-testid="chip-urgente"]')?.className).toContain(
      'animate-parpadeo',
    );
  });

  it('gris -> POST NORMAL, bloquea el boton mientras espera, vibra y avisa; luego recarga avisos', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    await cargar();

    boton('Fideos').click();
    await render();
    const req = http.expectOne(RUTA_ENVIAR_AVISO);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ insumoId: 5, prioridad: 'NORMAL' });
    expect(boton('Fideos').disabled).toBe(true);
    expect(boton('Ceviche').disabled).toBe(false);

    req.flush(aviso(30, 5, {}), { status: 201, statusText: 'Created' });
    await render();

    expect(exito).toHaveBeenCalledWith('Fideos: cocina avisada');
    expect(boton('Fideos').disabled).toBe(false);
    http.expectOne(RUTA_AVISOS).flush(pagina([aviso(30, 5, {}), ...AVISOS]));
  });

  it('verde -> POST NORMAL (otro aviso del mismo insumo)', async () => {
    await cargar();

    boton('Camote').click();
    await render();
    const req = http.expectOne(RUTA_ENVIAR_AVISO);
    expect(req.request.body).toEqual({ insumoId: 3, prioridad: 'NORMAL' });
    req.flush(aviso(31, 3, {}), { status: 201, statusText: 'Created' });
    await render();
    http.expectOne(RUTA_AVISOS).flush(pagina(AVISOS));
  });

  it('rojo NORMAL -> POST URGENTE (escala, RN-19) y avisa que ahora es urgente', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    await cargar();

    boton('Ceviche').click();
    await render();
    const req = http.expectOne(RUTA_ENVIAR_AVISO);
    expect(req.request.body).toEqual({ insumoId: 1, prioridad: 'URGENTE' });
    req.flush(aviso(10, 1, { prioridad: 'URGENTE' }), { status: 200, statusText: 'OK' });
    await render();

    expect(exito).toHaveBeenCalledWith('Ceviche: ahora es urgente');
    http.expectOne(RUTA_AVISOS).flush(pagina(AVISOS));
  });

  it('rojo URGENTE y ambar: toast sin llamada', async () => {
    const info = vi.spyOn(TestBed.inject(ToastService), 'info');
    await cargar(INSUMOS, [
      aviso(20, 1, { prioridad: 'URGENTE' }),
      aviso(21, 2, { estado: 'PREPARANDO' }),
    ]);

    boton('Ceviche').click();
    boton('Cancha').click();
    await render();

    expect(info).toHaveBeenNthCalledWith(1, 'Ceviche: ya está como urgente');
    expect(info).toHaveBeenNthCalledWith(2, 'Cancha: cocina ya lo está preparando');
    http.expectNone(RUTA_ENVIAR_AVISO);
  });

  it('409 AVISO_YA_PENDIENTE: mensaje en espanol, desbloquea y recarga', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await cargar();

    boton('Fideos').click();
    await render();
    http
      .expectOne(RUTA_ENVIAR_AVISO)
      .flush({ code: 'AVISO_YA_PENDIENTE' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('Ese insumo ya fue pedido');
    expect(boton('Fideos').disabled).toBe(false);
    http.expectOne(RUTA_AVISOS).flush(pagina(AVISOS));
  });

  it('un evento de /topic/avisos y resincronizar recargan insumos y avisos por REST', async () => {
    await cargar();

    tiempoReal.emitir('/topic/avisos', {
      id: 12,
      insumoId: 3,
      insumo: 'Camote',
      prioridad: 'NORMAL',
      estado: 'LISTO',
      creadoEn: '2026-12-08T14:50:00Z',
    });
    await render();
    expect(vista.querySelector('[data-testid="cargando-avisos"]')).toBeNull();
    await cargar();

    tiempoReal.resincronizar?.();
    await render();
    await cargar();
  });

  it('error por codigo con Reintentar', async () => {
    http
      .expectOne(RUTA_INSUMOS)
      .flush({ code: 'ACCESO_DENEGADO' }, { status: 403, statusText: 'Forbidden' });
    http.expectOne(RUTA_AVISOS).flush(pagina([]));
    await render();

    expect(vista.querySelector('[role="alert"]')?.textContent).toContain('Tu rol no tiene permiso');
    [...vista.querySelectorAll('button')].find((b) => b.textContent?.includes('Reintentar'))!.click();
    await render();
    await cargar();
  });

  it('en modo pedir no reproduce sonido cuando llega un evento en /topic/avisos', async () => {
    const sonido = vi.spyOn(TestBed.inject(SonidoService), 'sonar');
    await cargar();

    tiempoReal.emitir('/topic/avisos', {
      id: 99,
      insumoId: 5,
      insumo: 'Fideos',
      prioridad: 'URGENTE',
      estado: 'PENDIENTE',
      creadoEn: '2026-12-08T15:00:00Z',
    });
    await render();
    expect(sonido).not.toHaveBeenCalled();
    await cargar();
  });
});

describe('CuadriculaAvisos en modo atender (F-14)', () => {
  let fixture: ComponentFixture<CuadriculaAvisos>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
  let sonido: { sonar: ReturnType<typeof vi.fn> };
  let vista: HTMLElement;

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const boton = (nombre: string): HTMLButtonElement => {
    const b = [...vista.querySelectorAll<HTMLButtonElement>('app-boton-insumo button')].find((x) =>
      (x.textContent ?? '').includes(nombre),
    );
    if (!b) {
      throw new Error(`no hay boton ${nombre}`);
    }
    return b;
  };

  async function cargar(insumos: object[] = INSUMOS, avisos: object[] = AVISOS): Promise<void> {
    http.expectOne(RUTA_INSUMOS).flush(pagina(insumos), { headers: { Date: HORA_SERVIDOR } });
    http.expectOne(RUTA_AVISOS).flush(pagina(avisos), { headers: { Date: HORA_SERVIDOR } });
    await render();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T15:00:00Z'));
    localStorage.clear();
    tiempoReal = new TiempoRealFalso();
    sonido = { sonar: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        { provide: TiempoRealService, useValue: tiempoReal },
        { provide: SonidoService, useValue: sonido },
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('COCINA'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CuadriculaAvisos);
    fixture.componentRef.setInput('modo', 'atender');
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('rojo -> PATCH PREPARANDO; ambar -> PATCH LISTO; gris o verde -> sin llamada', async () => {
    await cargar();
    expect(vista.textContent).toContain('Avisos de insumo');

    // Gris (Fideos) y verde reciente (Camote): tocar no llama a la API.
    boton('Fideos').click();
    boton('Camote').click();
    await render();

    // Rojo PENDIENTE (Ceviche, id 10) -> PREPARANDO y bloquea mientras espera respuesta.
    boton('Ceviche').click();
    await render();
    expect(boton('Ceviche').disabled).toBe(true);
    const reqPrep = http.expectOne(rutaEstadoAviso(10));
    expect(reqPrep.request.method).toBe('PATCH');
    expect(reqPrep.request.body).toEqual({ estado: 'PREPARANDO' });
    reqPrep.flush(aviso(10, 1, { estado: 'PREPARANDO' }));
    await render();
    expect(boton('Ceviche').disabled).toBe(false);
    http.expectOne(RUTA_AVISOS).flush(pagina(AVISOS));

    // Ambar PREPARANDO (Cancha, id 11) -> LISTO.
    boton('Cancha').click();
    await render();
    const reqListo = http.expectOne(rutaEstadoAviso(11));
    expect(reqListo.request.body).toEqual({ estado: 'LISTO' });
    reqListo.flush(aviso(11, 2, { estado: 'LISTO', listoEn: '2026-12-08T15:00:00Z' }));
    await render();
    http.expectOne(RUTA_AVISOS).flush(pagina(AVISOS));
  });

  it('409 AVISO_TRANSICION_INVALIDA: muestra error en espanol, desbloquea y recarga REST', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await cargar();

    boton('Ceviche').click();
    await render();
    http
      .expectOne(rutaEstadoAviso(10))
      .flush({ code: 'AVISO_TRANSICION_INVALIDA' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('Ese aviso ya cambió de estado');
    expect(boton('Ceviche').disabled).toBe(false);
    http.expectOne(RUTA_AVISOS).flush(pagina(AVISOS));
  });

  it('sonidos diferenciados en cocina al llegar aviso NORMAL, nuevo URGENTE o escalado RN-19', async () => {
    await cargar();

    // Nuevo aviso NORMAL
    tiempoReal.emitir('/topic/avisos', {
      id: 30,
      insumoId: 5,
      insumo: 'Fideos',
      prioridad: 'NORMAL',
      estado: 'PENDIENTE',
      creadoEn: '2026-12-08T15:00:00Z',
    });
    expect(sonido.sonar).toHaveBeenLastCalledWith('aviso-normal');
    await render();
    await cargar(INSUMOS, [aviso(30, 5, { prioridad: 'NORMAL' }), ...AVISOS]);

    // Escalado RN-19 a URGENTE -> sonido mas fuerte
    tiempoReal.emitir('/topic/avisos', {
      id: 30,
      insumoId: 5,
      insumo: 'Fideos',
      prioridad: 'URGENTE',
      estado: 'PENDIENTE',
      creadoEn: '2026-12-08T15:00:00Z',
    });
    expect(sonido.sonar).toHaveBeenLastCalledWith('aviso-urgente');
    await render();
    await cargar(INSUMOS, [aviso(30, 5, { prioridad: 'URGENTE' }), ...AVISOS]);

    // Avance a PREPARANDO sin cambio de prioridad -> no vuelve a sonar
    sonido.sonar.mockClear();
    tiempoReal.emitir('/topic/avisos', {
      id: 30,
      insumoId: 5,
      insumo: 'Fideos',
      prioridad: 'URGENTE',
      estado: 'PREPARANDO',
      creadoEn: '2026-12-08T15:00:00Z',
    });
    expect(sonido.sonar).not.toHaveBeenCalled();
    await render();
    await cargar(INSUMOS, [aviso(30, 5, { prioridad: 'URGENTE', estado: 'PREPARANDO' }), ...AVISOS]);
  });
});
