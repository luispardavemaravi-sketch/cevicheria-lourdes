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
import { RUTA_PEDIDOS_LISTOS } from '../data-access/pedidos-listos';
import { PedidosListosPage } from './pedidos-listos-page';

const HORA_SERVIDOR = 'Tue, 08 Dec 2026 15:00:00 GMT';

function paginaListos(contenido: object[] = []): object {
  return {
    contenido,
    pagina: 0,
    tamano: 100,
    totalElementos: contenido.length,
    totalPaginas: contenido.length > 0 ? 1 : 0,
  };
}

const DOS_CUENTAS = [
  {
    id: 40,
    tipo: 'MESA',
    mesa: 5,
    estado: 'ABIERTA',
    total: 50,
    abiertaEn: '2026-12-08T14:30:00Z',
    pedidosListos: [{ id: 90, listoEn: '2026-12-08T14:52:00Z' }],
  },
  {
    id: 41,
    tipo: 'PARA_LLEVAR',
    cliente: 'Rosa',
    estado: 'PAGADA',
    total: 25,
    abiertaEn: '2026-12-08T14:40:00Z',
    pagadaEn: '2026-12-08T14:41:00Z',
    pedidosListos: [{ id: 91, listoEn: '2026-12-08T14:57:00Z' }],
  },
];

describe('PedidosListosPage (F-11)', () => {
  let fixture: ComponentFixture<PedidosListosPage>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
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

  async function cargar(contenido: object[] = DOS_CUENTAS): Promise<void> {
    http
      .expectOne(RUTA_PEDIDOS_LISTOS)
      .flush(paginaListos(contenido), { headers: { Date: HORA_SERVIDOR } });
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
        provideRouter([]),
        { provide: TiempoRealService, useValue: tiempoReal },
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('MOZO'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PedidosListosPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('mientras carga muestra el esqueleto', () => {
    expect(vista.querySelector('[aria-busy="true"]')?.textContent).toContain(
      'Cargando pedidos listos',
    );
    http.expectOne(RUTA_PEDIDOS_LISTOS);
  });

  it('sin pedidos listos muestra el estado vacio', async () => {
    await cargar([]);

    expect(vista.textContent).toContain('No hay pedidos listos');
    expect(vista.querySelector('[data-testid="resumen-listos"]')?.textContent).toContain(
      'Todo entregado',
    );
  });

  it('muestra pedidos de mesa y para llevar con minutos desde listoEn y enlace a la cuenta', async () => {
    await cargar();

    const tarjetas = vista.querySelectorAll('[data-testid="lista-pedidos-listos"] article');
    expect(tarjetas).toHaveLength(2);
    expect(tarjetas[0]?.textContent).toContain('Mesa 5');
    expect(tarjetas[0]?.textContent).toContain('Listo hace 8 min');
    expect(tarjetas[0]?.querySelector('a')?.getAttribute('href')).toBe('/mozo/cuenta/40');
    expect(tarjetas[1]?.textContent).toContain('Para llevar · Rosa');
    expect(tarjetas[1]?.textContent).toContain('Listo hace 3 min');
    expect(tarjetas[1]?.querySelector('a')?.getAttribute('href')).toBe('/mozo/cuenta/41');
    expect(vista.querySelector('[data-testid="resumen-listos"]')?.textContent).toContain(
      '2 pedidos por llevar',
    );
  });

  it('error por codigo con Reintentar', async () => {
    http
      .expectOne(RUTA_PEDIDOS_LISTOS)
      .flush({ code: 'ACCESO_DENEGADO' }, { status: 403, statusText: 'Forbidden' });
    await render();

    expect(vista.querySelector('[role="alert"]')?.textContent).toContain('Tu rol no tiene permiso');
    boton('Reintentar').click();
    await render();
    await cargar([]);
  });

  it('Entregado: PATCH /pedidos/{id}/estado MARCAR_ENTREGADO, toast y recarga por REST', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    await cargar();

    boton('Entregado · Mesa 5').click();
    await render();
    const req = http.expectOne('/api/v1/pedidos/90/estado');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ accion: 'MARCAR_ENTREGADO' });
    req.flush({ id: 90, estado: 'ENTREGADO' });
    await render();

    expect(exito).toHaveBeenCalledWith('Mesa 5: entregado');
    await cargar([DOS_CUENTAS[1]!]);
    expect(vista.querySelectorAll('[data-testid="lista-pedidos-listos"] article')).toHaveLength(1);
  });

  it('409 PEDIDO_NO_LISTO al entregar: toast en espanol y refresca la lista', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await cargar();

    boton('Entregado · Mesa 5').click();
    await render();
    http
      .expectOne('/api/v1/pedidos/90/estado')
      .flush({ code: 'PEDIDO_NO_LISTO' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('Ese pedido todavía no está listo');
    await cargar([DOS_CUENTAS[1]!]);
  });

  it('eventos en /topic/pedidos-listos y resincronizar recargan por REST sin volver al esqueleto', async () => {
    await cargar();

    tiempoReal.emitir('/topic/pedidos-listos', {
      tipo: 'PEDIDO_ENTREGADO',
      pedidoId: 90,
      cuentaId: 40,
      mesa: 5,
      en: '2026-12-08T15:00:00Z',
    });
    await render();
    expect(vista.querySelector('[data-testid="cargando-listos"]')).toBeNull();
    await cargar([DOS_CUENTAS[1]!]);

    tiempoReal.resincronizar?.();
    await render();
    await cargar([]);
    expect(vista.textContent).toContain('No hay pedidos listos');
  });
});
