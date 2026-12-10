import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { sesionDe } from '../../../../../testing/sesiones';
import { TiempoRealFalso } from '../../../../../testing/tiempo-real-falso';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { SonidoService } from '../../../../shared/util/sonido';
import { RUTA_AVISOS, RUTA_INSUMOS } from '../../../avisos/data-access/avisos';
import { RUTA_COLA_COCINA } from '../data-access/cola-cocina';
import { ColaCocinaPage } from './cola-cocina-page';

const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

function pagina(contenido: object[] = []): object {
  return {
    contenido,
    pagina: 0,
    tamano: 100,
    totalElementos: contenido.length,
    totalPaginas: contenido.length > 0 ? 1 : 0,
  };
}

const COMANDAS = [
  {
    pedidoId: 90,
    cuentaId: 40,
    mesa: 5,
    llegoEn: '2026-12-08T14:38:00Z',
    minutosEspera: 22,
    items: [
      {
        detalleId: 100,
        descripcion: 'Ceviche de pescado',
        cantidad: 2,
        nota: 'bien picante',
        sin: ['Camote'],
      },
      {
        detalleId: 101,
        descripcion: 'Arroz con mariscos',
        cantidad: 1,
        sin: [],
      },
    ],
  },
  {
    pedidoId: 91,
    cuentaId: 41,
    cliente: 'Rosa',
    llegoEn: '2026-12-08T14:48:00Z',
    minutosEspera: 12,
    items: [
      {
        detalleId: 102,
        descripcion: 'Chicharrón de pota',
        cantidad: 1,
        sin: [],
      },
    ],
  },
  {
    pedidoId: 92,
    cuentaId: 42,
    mesa: 2,
    llegoEn: '2026-12-08T14:56:00Z',
    minutosEspera: 4,
    items: [
      {
        detalleId: 103,
        descripcion: 'Leche de tigre',
        cantidad: 1,
        sin: [],
      },
    ],
  },
];

describe('ColaCocinaPage (F-13)', () => {
  let fixture: ComponentFixture<ColaCocinaPage>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
  let sonido: { sonar: ReturnType<typeof vi.fn>; activar: ReturnType<typeof vi.fn> };
  let vista: HTMLElement;

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const boton = (texto: string): HTMLButtonElement => {
    const b = [...vista.querySelectorAll('button')].find((x) =>
      (x.textContent ?? '').replace(/\s+/g, ' ').includes(texto),
    );
    if (!b) {
      throw new Error(`no hay boton ${texto}`);
    }
    return b;
  };

  async function cargar(contenido: object[] = COMANDAS): Promise<void> {
    http
      .expectOne(RUTA_COLA_COCINA)
      .flush(pagina(contenido), { headers: { Date: HORA_SERVIDOR } });
    await render();
  }

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-08T15:00:00Z'));
    localStorage.clear();
    tiempoReal = new TiempoRealFalso();
    sonido = { sonar: vi.fn(), activar: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        { provide: TiempoRealService, useValue: tiempoReal },
        { provide: SonidoService, useValue: sonido },
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('COCINA'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ColaCocinaPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    for (const req of http.match(RUTA_INSUMOS)) req.flush(pagina([]));
    for (const req of http.match(RUTA_AVISOS)) req.flush(pagina([]));
    http.verify();
    vi.useRealTimers();
  });

  it('mientras carga muestra el esqueleto', () => {
    expect(vista.querySelector('[aria-busy="true"]')?.textContent).toContain(
      'Cargando cola de cocina',
    );
    http.expectOne(RUTA_COLA_COCINA);
  });

  it('cola vacia muestra el estado vacio', async () => {
    await cargar([]);

    expect(vista.textContent).toContain('Sin pedidos en cola');
    expect(vista.querySelector('[data-testid="resumen-cola"]')?.textContent).toContain(
      'Sin pedidos pendientes',
    );
  });

  it('muestra comandas con espera verde/ambar/rojo, notas y acompanamientos quitados', async () => {
    await cargar();

    const tarjetas = [...vista.querySelectorAll('[data-testid="cola-cocina"] article')];
    expect(tarjetas).toHaveLength(3);
    expect(tarjetas[0]?.getAttribute('data-nivel')).toBe('alta');
    expect(tarjetas[0]?.textContent).toContain('Urgente · 22 min');
    expect(tarjetas[0]?.textContent).toContain('2×');
    expect(tarjetas[0]?.textContent).toContain('Ceviche de pescado');
    expect(tarjetas[0]?.textContent).toContain('Sin Camote');
    expect(tarjetas[0]?.textContent).toContain('Nota: bien picante');

    expect(tarjetas[1]?.getAttribute('data-nivel')).toBe('media');
    expect(tarjetas[1]?.textContent).toContain('Rosa');
    expect(tarjetas[1]?.textContent).toContain('Demorando · 12 min');

    expect(tarjetas[2]?.getAttribute('data-nivel')).toBe('ok');
    expect(tarjetas[2]?.textContent).toContain('A tiempo · 4 min');
  });

  it('error por codigo con Reintentar', async () => {
    http
      .expectOne(RUTA_COLA_COCINA)
      .flush({ code: 'ACCESO_DENEGADO' }, { status: 403, statusText: 'Forbidden' });
    await render();

    expect(vista.querySelector('[role="alert"]')?.textContent).toContain('Tu rol no tiene permiso');
    boton('Reintentar').click();
    await render();
    await cargar([]);
  });

  it('Listo + Deshacer dentro de 10 s: PATCH MARCAR_LISTO, toast con Deshacer y PATCH DESHACER_LISTO', async () => {
    const toast = TestBed.inject(ToastService);
    await cargar();

    boton('Listo · Mesa 5').click();
    await render();
    const listoReq = http.expectOne('/api/v1/pedidos/90/estado');
    expect(listoReq.request.method).toBe('PATCH');
    expect(listoReq.request.body).toEqual({ accion: 'MARCAR_LISTO' });
    listoReq.flush({
      id: 90,
      estado: 'LISTO',
      listoEn: '2026-12-08T15:00:00Z',
      deshacerHasta: '2026-12-08T15:00:10Z',
    });
    await render();
    await cargar(COMANDAS.slice(1));

    const aviso = toast.toasts().at(-1);
    expect(aviso?.mensaje).toBe('Mesa 5: marcado listo');
    expect(aviso?.accion?.texto).toBe('Deshacer');

    toast.ejecutarAccion(aviso!.id);
    await render();
    const deshacerReq = http.expectOne('/api/v1/pedidos/90/estado');
    expect(deshacerReq.request.method).toBe('PATCH');
    expect(deshacerReq.request.body).toEqual({ accion: 'DESHACER_LISTO' });
    deshacerReq.flush({ id: 90, estado: 'PENDIENTE' });
    await render();
    await cargar(COMANDAS);

    expect(toast.toasts().at(-1)?.mensaje).toBe('Mesa 5: volvió a la cola');
  });

  it('DESHACER_EXPIRADO (409) muestra el mensaje en espanol', async () => {
    const toast = TestBed.inject(ToastService);
    await cargar();

    boton('Listo · Mesa 5').click();
    await render();
    http.expectOne('/api/v1/pedidos/90/estado').flush({
      id: 90,
      estado: 'LISTO',
      deshacerHasta: '2026-12-08T15:00:10Z',
    });
    await render();
    await cargar(COMANDAS.slice(1));

    const aviso = toast.toasts().at(-1)!;
    toast.ejecutarAccion(aviso.id);
    await render();
    http
      .expectOne('/api/v1/pedidos/90/estado')
      .flush({ code: 'DESHACER_EXPIRADO' }, { status: 409, statusText: 'Conflict' });
    await render();
    await cargar(COMANDAS.slice(1));

    expect(toast.toasts().at(-1)?.mensaje).toBe('Ya pasaron los 10 segundos para deshacer');
  });

  it('eventos en vivo: comanda nueva suena y recarga; ITEM_ANULADO tacha; PEDIDO_ANULADO avisa', async () => {
    await cargar();

    // Nueva comanda
    tiempoReal.emitir('/topic/cocina', {
      pedidoId: 99,
      cuentaId: 50,
      mesa: 8,
      creadoEn: '2026-12-08T15:00:00Z',
      items: [{ detalleId: 200, descripcion: 'Ceviche mixto', cantidad: 1, sin: [] }],
    });
    await render();
    expect(sonido.sonar).toHaveBeenCalledWith('comanda');
    expect(vista.querySelector('[data-testid="cargando-cola"]')).toBeNull();
    await cargar();

    // ITEM_ANULADO: se tacha en la comanda de Mesa 5
    tiempoReal.emitir('/topic/cocina', {
      tipo: 'ITEM_ANULADO',
      pedidoId: 90,
      itemId: 101,
      mesa: 5,
    });
    await render();
    expect(sonido.sonar).toHaveBeenCalledWith('anulado');
    await cargar([
      { ...COMANDAS[0]!, items: [COMANDAS[0]!.items[0]!] },
      COMANDAS[1]!,
      COMANDAS[2]!,
    ]);
    const tachados = vista.querySelector('[data-testid="items-anulados"]');
    expect(tachados?.textContent).toContain('1× Arroz con mariscos');
    boton('Entendido sobre anulados de Mesa 5').click();
    await render();
    expect(vista.querySelector('[data-testid="items-anulados"]')).toBeNull();

    // PEDIDO_ANULADO: alerta visible "no preparar"
    tiempoReal.emitir('/topic/cocina', {
      tipo: 'PEDIDO_ANULADO',
      pedidoId: 92,
      cuentaId: 42,
      mesa: 2,
    });
    await render();
    await cargar(COMANDAS.slice(0, 2));
    expect(vista.querySelector('[data-testid="avisos-anulados"]')?.textContent).toContain('Mesa 2');
    boton('Entendido · Mesa 2').click();
    await render();
    expect(vista.querySelector('[data-testid="avisos-anulados"]')).toBeNull();

    // Resincronizar recarga por REST
    tiempoReal.resincronizar?.();
    await render();
    await cargar(COMANDAS.slice(0, 2));
  });

  it('incluye la cuadricula de avisos en modo atender y enlace a /cocina/porciones', async () => {
    await cargar();
    for (const req of http.match(RUTA_INSUMOS)) {
      req.flush(pagina([{ id: 1, nombre: 'Ceviche', orden: 1, activo: true }]));
    }
    for (const req of http.match(RUTA_AVISOS)) {
      req.flush(pagina([]));
    }
    await render();

    expect(vista.querySelector('[data-testid="enlace-porciones"]')?.getAttribute('href')).toBe(
      '/cocina/porciones',
    );
    expect(vista.textContent).toContain('Avisos de insumo');
  });
});
