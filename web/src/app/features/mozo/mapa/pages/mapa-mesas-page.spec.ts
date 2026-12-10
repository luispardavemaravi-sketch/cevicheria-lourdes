import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { sesionDe } from '../../../../../testing/sesiones';
import { TiempoRealFalso } from '../../../../../testing/tiempo-real-falso';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { RUTA_PEDIDOS_LISTOS } from '../../listos/data-access/pedidos-listos';
import { MapaMesasPage } from './mapa-mesas-page';

const SIN_LISTOS = { contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 };

function mesas(ocupadas: Record<number, object> = {}): object[] {
  return Array.from({ length: 14 }, (_, i) => ({
    numero: i + 1,
    estado: 'LIBRE',
    pedidosListos: 0,
    ...ocupadas[i + 1],
  }));
}

describe('MapaMesasPage (F-07)', () => {
  let fixture: ComponentFixture<MapaMesasPage>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
  let vista: HTMLElement;

  /** Sin whenStable: esperaria al httpResource pendiente, justo lo que algunas pruebas dejan abierto. */
  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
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
        provideRouter([]),
        { provide: TiempoRealService, useValue: tiempoReal },
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('MOZO'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MapaMesasPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    // F-12: la cuadricula de avisos tambien pide insumos y avisos; aqui no se prueban.
    http.match((r) => /\/api\/v1\/(insumos|avisos)/.test(r.url)).forEach((r) => r.flush(SIN_LISTOS));
    http.verify();
    vi.useRealTimers();
  });

  const tarjetas = (): string[] =>
    [...vista.querySelectorAll('app-tarjeta-mesa button')].map((b) =>
      (b.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );

  it('mientras carga muestra el esqueleto, ocupado para el lector', () => {
    expect(vista.querySelector('[aria-busy="true"]')?.textContent).toContain('Cargando mesas');
    http.expectOne('/api/v1/mesas');
    http.expectOne(RUTA_PEDIDOS_LISTOS);
  });

  it('muestra las 14 mesas con estado, total del backend y minutos con la hora del servidor', async () => {
    const req = http.expectOne('/api/v1/mesas');
    expect(req.request.headers.get('Authorization')).toBe('Bearer jwt.mozo');
    req.flush(
      mesas({
        4: { estado: 'OCUPADA', cuentaId: 9, total: 42.5, abiertaEn: '2026-12-08T14:41:00Z' },
        7: {
          estado: 'PEDIDO_LISTO',
          cuentaId: 10,
          total: 30,
          abiertaEn: '2026-12-08T14:50:00Z',
          pedidosListos: 1,
        },
      }),
      { headers: { Date: 'Tue, 08 Dec 2026 15:00:00 GMT' } },
    );
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    await render();

    const textos = tarjetas();
    expect(textos).toHaveLength(14);
    expect(textos[0]).toContain('Libre');
    expect(textos[3]).toMatch(/Mesa 4.*Ocupada.*S\/\s?42\.50.*19 min/);
    expect(textos[6]).toMatch(/Mesa 7.*Pedido listo.*S\/\s?30\.00.*10 min/);
    expect(vista.querySelector('[data-testid="resumen-mesas"]')?.textContent).toContain(
      '12 libres · 1 ocupadas · 1 con pedido listo',
    );
  });

  it('error por codigo: mensaje en espanol y Reintentar vuelve a pedir', async () => {
    http
      .expectOne('/api/v1/mesas')
      .flush({ code: 'ACCESO_DENEGADO' }, { status: 403, statusText: 'Forbidden' });
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    await render();

    const alerta = vista.querySelector('[role="alert"]');
    expect(alerta?.textContent).toBeTruthy();
    expect(alerta?.textContent).not.toContain('Forbidden');
    (alerta?.querySelector('button') as HTMLButtonElement).click();
    await render();
    http.expectOne('/api/v1/mesas').flush(mesas());
    await render();

    expect(tarjetas()).toHaveLength(14);
  });

  it('un cambio de mesa en vivo recarga por REST (la fuente de verdad), sin volver al esqueleto', async () => {
    http.expectOne('/api/v1/mesas').flush(mesas());
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    await render();

    tiempoReal.oyentes.get('/topic/mesas')?.({
      tipo: 'MESA_ESTADO_CAMBIADO',
      mesa: 3,
      estado: 'OCUPADA',
    });
    await render();
    expect(tarjetas()).toHaveLength(14); // sigue el mapa anterior mientras recarga
    http.expectOne('/api/v1/mesas').flush(
      mesas({
        3: { estado: 'OCUPADA', cuentaId: 1, total: 15, abiertaEn: '2026-12-08T15:00:00Z' },
      }),
    );
    await render();

    expect(tarjetas()[2]).toContain('Ocupada');
  });

  it('al reconectar el tiempo real (resincronizar) vuelve a cargar mesas y listos', async () => {
    http.expectOne('/api/v1/mesas').flush(mesas());
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    await render();

    tiempoReal.resincronizar?.();
    await render();

    http.expectOne('/api/v1/mesas').flush(mesas());
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
  });

  it('una fila que no calza con el contrato se descarta sin romper el mapa', async () => {
    const filas = mesas();
    filas[13] = { numero: 14, estado: 'SUCIA' };
    http.expectOne('/api/v1/mesas').flush(filas);
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    await render();

    expect(tarjetas()).toHaveLength(13);
  });

  it('tocar una mesa libre abre un pedido nuevo; una ocupada, su cuenta (F-09)', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.expectOne('/api/v1/mesas').flush(
      mesas({
        6: { estado: 'OCUPADA', cuentaId: 40, total: 25, abiertaEn: '2026-12-08T14:50:00Z' },
      }),
    );
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    await render();
    const botones = vista.querySelectorAll<HTMLButtonElement>('app-tarjeta-mesa button');

    botones[4]!.click();
    botones[5]!.click();

    expect(navegar).toHaveBeenNthCalledWith(1, ['/mozo/mesa', 5]);
    expect(navegar).toHaveBeenNthCalledWith(2, ['/mozo/cuenta', 40]);
  });

  it('muestra la franja de pedidos listos en vivo y permite marcar entregado desde el mapa (F-11)', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    http.expectOne('/api/v1/mesas').flush(mesas());
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    await render();
    expect(vista.querySelector('[data-testid="barra-pedidos-listos"]')).toBeNull();

    tiempoReal.emitir('/topic/pedidos-listos', {
      tipo: 'PEDIDO_LISTO',
      pedidoId: 91,
      cuentaId: 41,
      cliente: 'Rosa',
      en: '2026-12-08T14:58:00Z',
    });
    await render();
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush({
      ...SIN_LISTOS,
      contenido: [
        {
          id: 41,
          tipo: 'PARA_LLEVAR',
          cliente: 'Rosa',
          estado: 'PAGADA',
          total: 25,
          abiertaEn: '2026-12-08T14:50:00Z',
          pedidosListos: [{ id: 91, listoEn: '2026-12-08T14:58:00Z' }],
        },
      ],
      totalElementos: 1,
      totalPaginas: 1,
    });
    await render();

    expect(vista.querySelector('[data-testid="contador-listos"]')?.textContent?.trim()).toBe('1');
    const barra = vista.querySelector('[data-testid="barra-pedidos-listos"]')!;
    expect(barra.textContent).toContain('Para llevar · Rosa');
    const btnEntregado = [...barra.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('Entregado'),
    )!;
    btnEntregado.click();
    await render();

    const patch = http.expectOne('/api/v1/pedidos/91/estado');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ accion: 'MARCAR_ENTREGADO' });
    patch.flush({ id: 91, estado: 'ENTREGADO' });
    await render();

    expect(exito).toHaveBeenCalledWith('Para llevar · Rosa: entregado');
    http.expectOne(RUTA_PEDIDOS_LISTOS).flush(SIN_LISTOS);
    http.expectOne('/api/v1/mesas').flush(mesas());
    await render();
    expect(vista.querySelector('[data-testid="barra-pedidos-listos"]')).toBeNull();
  });
});
