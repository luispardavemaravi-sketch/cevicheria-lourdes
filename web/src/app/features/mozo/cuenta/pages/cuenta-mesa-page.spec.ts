import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { simularDialogoNativo } from '../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../testing/sesiones';
import { TiempoRealFalso } from '../../../../../testing/tiempo-real-falso';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { CuentaMesaPage } from './cuenta-mesa-page';

const URL = '/api/v1/cuentas/40';

function cuenta(cambios: object = {}): object {
  return {
    id: 40,
    tipo: 'MESA',
    mesa: 6,
    estado: 'ABIERTA',
    total: 53,
    abiertaEn: '2026-12-08T14:40:00Z',
    pedidos: [
      {
        id: 90,
        estado: 'LISTO',
        creadoEn: '2026-12-08T14:40:00Z',
        subtotal: 50,
        items: [
          {
            id: 100,
            productoId: 1,
            descripcion: 'Ceviche de pescado',
            cantidad: 2,
            precioUnitario: 25,
            importe: 50,
            nota: 'bien picante',
            sinAcompanamientos: [{ id: 7, nombre: 'Camote' }],
          },
        ],
      },
      {
        id: 91,
        estado: 'ENTREGADO',
        creadoEn: '2026-12-08T14:55:00Z',
        subtotal: 3,
        items: [
          {
            id: 101,
            productoId: 3,
            presentacionId: 31,
            descripcion: 'Chicha morada Vaso',
            cantidad: 1,
            precioUnitario: 3,
            importe: 3,
          },
        ],
      },
    ],
    ...cambios,
  };
}

describe('CuentaMesaPage (F-09)', () => {
  let fixture: ComponentFixture<CuentaMesaPage>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
  let vista: HTMLElement;

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const texto = () => (vista.textContent ?? '').replace(/\s+/g, ' ');
  const boton = (t: string): HTMLButtonElement | undefined =>
    [...vista.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').replace(/\s+/g, ' ').includes(t),
    );

  /** El boton "Agregar" de la hoja del taper (no "Agregar platos"). */
  const agregarEnHoja = (): HTMLButtonElement =>
    [...vista.querySelectorAll<HTMLButtonElement>('dialog button')].find(
      (b) => (b.textContent ?? '').trim() === 'Agregar',
    )!;

  async function cargar(cuerpo: object = cuenta()): Promise<void> {
    http.expectOne(URL).flush(cuerpo);
    await render();
  }

  beforeAll(simularDialogoNativo);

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
    fixture = TestBed.createComponent(CuentaMesaPage);
    fixture.componentRef.setInput('cuentaId', '40');
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('mientras carga muestra el esqueleto', () => {
    expect(vista.querySelector('[aria-busy="true"]')?.textContent).toContain('Cargando la cuenta');
    http.expectOne(URL);
  });

  it('muestra pedidos con estado, items con importe y el total del backend', async () => {
    await cargar();

    expect(vista.querySelector('h1')?.textContent).toContain('Mesa 6');
    expect(texto()).toContain('Pedido 1 · hace 20 min');
    expect(texto()).toContain('Listo para llevar');
    expect(texto()).toContain('Entregado');
    expect(texto()).toContain('2× Ceviche de pescado');
    expect(texto()).toContain('Sin camote · bien picante');
    expect(texto()).toMatch(/S\/\s?50\.00/);
    expect(vista.querySelector('[data-testid="total-cuenta"]')?.textContent).toMatch(
      /S\/\s?53\.00/,
    );
    expect(boton('Agregar platos')).toBeDefined();
    expect(boton('Táper')).toBeDefined();
  });

  it('cuenta pagada: lo dice y no ofrece agregar', async () => {
    await cargar(cuenta({ estado: 'PAGADA' }));

    expect(vista.querySelector('[role="status"]')?.textContent).toContain('ya está pagada');
    expect(boton('Agregar platos')).toBeUndefined();
    expect(boton('Táper')).toBeUndefined();
  });

  it('404 por codigo con Reintentar', async () => {
    http
      .expectOne(URL)
      .flush({ code: 'CUENTA_NO_ENCONTRADA' }, { status: 404, statusText: 'Not Found' });
    await render();

    expect(vista.querySelector('[role="alert"]')?.textContent).toContain('La cuenta no existe');
    boton('Reintentar')!.click();
    await render();
    await cargar();
  });

  it('Agregar platos va a la pantalla de platos de esta cuenta', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await cargar();

    boton('Agregar platos')!.click();

    expect(navegar).toHaveBeenCalledWith(['/mozo/cuenta', 40, 'agregar'], {
      queryParams: { numero: 6 },
    });
  });

  it('Táper: POST con cantidad e Idempotency-Key, toast con el total del backend y recarga', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    await cargar();
    boton('Táper')!.click();
    await render();
    boton('Un táper más')!.click();
    await render();

    agregarEnHoja().click();
    await render();
    const req = http.expectOne('/api/v1/cuentas/40/taper');
    expect(req.request.body).toEqual({ cantidad: 2 });
    expect(req.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    req.flush(
      { cuentaId: 40, totalCuenta: 55, pedido: { id: 92, estado: 'ENTREGADO' } },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(exito.mock.calls[0]?.[0]).toMatch(/Táper agregado\. Total S\/\s?55\.00/);
    await cargar(cuenta({ total: 55 }));
  });

  it('TAPER_SOLO_EN_MESA u otro error: toast en espanol y la hoja sigue abierta', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await cargar();
    boton('Táper')!.click();
    await render();
    agregarEnHoja().click();
    await render();

    http
      .expectOne('/api/v1/cuentas/40/taper')
      .flush({ code: 'CUENTA_PAGADA' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('Esa cuenta ya está pagada');
    expect(vista.querySelector('dialog[open]')).not.toBeNull();
  });

  it('recarga por REST con su mesa, con un aviso de su cuenta y al resincronizar; ignora lo ajeno', async () => {
    await cargar();

    tiempoReal.emitir('/topic/mesas', { tipo: 'MESA_ESTADO_CAMBIADO', mesa: 2, estado: 'OCUPADA' });
    tiempoReal.emitir('/topic/pedidos-listos', { tipo: 'PEDIDO_LISTO', pedidoId: 1, cuentaId: 7 });
    await render();
    http.expectNone(URL);

    tiempoReal.emitir('/topic/mesas', { tipo: 'MESA_ESTADO_CAMBIADO', mesa: 6, estado: 'LIBRE' });
    await render();
    await cargar(cuenta({ estado: 'PAGADA' }));
    expect(texto()).toContain('ya está pagada');

    tiempoReal.emitir('/topic/pedidos-listos', {
      tipo: 'PEDIDO_ENTREGADO',
      pedidoId: 90,
      cuentaId: 40,
    });
    await render();
    await cargar();

    tiempoReal.resincronizar?.();
    await render();
    await cargar();
  });

  it('Marcar entregado en un pedido LISTO: PATCH MARCAR_ENTREGADO, toast y recarga (F-11)', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    await cargar();

    boton('Marcar entregado')!.click();
    await render();
    const req = http.expectOne('/api/v1/pedidos/90/estado');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ accion: 'MARCAR_ENTREGADO' });
    req.flush({ id: 90, estado: 'ENTREGADO' });
    await render();

    expect(exito).toHaveBeenCalledWith('Pedido 1 marcado como entregado');
    await cargar(cuenta({ pedidos: [{ ...((cuenta() as { pedidos: object[] }).pedidos[0]!), estado: 'ENTREGADO' }] }));
    expect(boton('Marcar entregado')).toBeUndefined();
  });

  it('cuenta anulada: no ofrece Marcar entregado aunque el pedido siga LISTO (RN-20)', async () => {
    await cargar(cuenta({ estado: 'ANULADA' }));

    expect(boton('Marcar entregado')).toBeUndefined();
  });

  it('MOZO no ve botones de anulacion ni de cuenta ni de items (RN-10, RN-20)', async () => {
    await cargar();

    expect(boton('Anular cuenta')).toBeUndefined();
    expect(vista.querySelector('button[aria-label^="Anular "]')).toBeNull();
  });

  it('ADMIN puede anular un item (DELETE /pedidos/{id}/items/{itemId}) y anular la cuenta (F-18)', async () => {
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    await render();
    await cargar();

    const btnAnularItem = vista.querySelector<HTMLButtonElement>(
      'button[aria-label="Anular Ceviche de pescado (Pedido 1)"]',
    )!;
    expect(btnAnularItem).not.toBeNull();
    btnAnularItem.click();
    await render();

    const motivoInput = vista.querySelector<HTMLTextAreaElement>('#anulacion-motivo')!;
    motivoInput.value = 'El cliente canceló el plato';
    motivoInput.dispatchEvent(new Event('input'));
    await render();

    boton('Confirmar anulación')!.click();
    await render();

    const reqItem = http.expectOne('/api/v1/pedidos/90/items/100');
    expect(reqItem.request.method).toBe('DELETE');
    expect(reqItem.request.body).toEqual({ motivo: 'El cliente canceló el plato' });
    reqItem.flush({
      pedidoId: 90,
      itemId: 100,
      estadoPedido: 'ANULADO',
      importeAnulado: 50,
      cuentaId: 40,
      totalCuenta: 3,
      motivo: 'El cliente canceló el plato',
      anuladoPor: 1,
      anuladoEn: '2026-12-10T18:02:00Z',
      retiradoDeCocina: true,
    });
    await render();

    await cargar(cuenta({ total: 3, pedidos: [(cuenta() as { pedidos: object[] }).pedidos[1]!] }));
    expect(vista.querySelector('[data-testid="total-cuenta"]')?.textContent).toContain('3.00');

    // Ahora ADMIN anula toda la cuenta abierta
    boton('Anular cuenta')!.click();
    await render();
    const motivoCuenta = vista.querySelector<HTMLTextAreaElement>('#anulacion-motivo')!;
    motivoCuenta.value = 'Mesa se retiró sin consumir';
    motivoCuenta.dispatchEvent(new Event('input'));
    await render();

    boton('Confirmar anulación')!.click();
    await render();

    const reqCuenta = http.expectOne('/api/v1/cuentas/40/anulacion');
    expect(reqCuenta.request.method).toBe('POST');
    expect(reqCuenta.request.body).toEqual({ motivo: 'Mesa se retiró sin consumir' });
    reqCuenta.flush({
      cuentaId: 40,
      tipo: 'MESA',
      mesa: 6,
      estado: 'ANULADA',
      total: 3,
      motivo: 'Mesa se retiró sin consumir',
      anuladaPor: 1,
      anuladaEn: '2026-12-10T18:05:00Z',
      pedidosRetiradosDeCocina: 0,
    });
    await render();

    await cargar(cuenta({ estado: 'ANULADA', total: 3 }));
    expect(texto()).toContain('Esta cuenta fue anulada');
    expect(boton('Anular cuenta')).toBeUndefined();
  });
});
