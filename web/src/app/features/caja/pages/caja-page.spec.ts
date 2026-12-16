import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { simularDialogoNativo } from '../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../testing/sesiones';
import { TiempoRealFalso } from '../../../../testing/tiempo-real-falso';
import { AuthStore } from '../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../core/http/interceptores';
import { TiempoRealService } from '../../../core/realtime/tiempo-real.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { RUTA_AVISOS, RUTA_INSUMOS } from '../../avisos/data-access/avisos';
import { rutaAnularCuenta } from '../../mozo/cuenta/data-access/cuenta';
import {
  RUTA_APERTURA_CAJA,
  RUTA_CAJA_ACTUAL,
  RUTA_CUENTAS_ABIERTAS,
  rutaCierreCaja,
  rutaPagos,
} from '../data-access/caja';
import { CajaPage } from './caja-page';

const CAJA_ABIERTA = {
  id: 8,
  fecha: '2026-12-10',
  montoInicial: 50,
  estado: 'ABIERTA',
  ventasPorMetodo: { EFECTIVO: 30, YAPE: 20 },
  totalVentas: 50,
  efectivoEsperado: 80,
  abiertaPor: 1,
  abiertaEn: '2026-12-10T12:30:00Z',
};

const CUENTAS = [
  {
    id: 21,
    tipo: 'MESA',
    mesa: 5,
    estado: 'ABIERTA',
    total: 42.5,
    abiertaEn: '2026-12-10T13:00:00Z',
    pedidosListos: [],
  },
  {
    id: 22,
    tipo: 'PARA_LLEVAR',
    cliente: 'Rosa',
    estado: 'ABIERTA',
    total: 25,
    abiertaEn: '2026-12-10T13:10:00Z',
    pedidosListos: [],
  },
];

describe('CajaPage (F-15)', () => {
  let fixture: ComponentFixture<CajaPage>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
  let vista: HTMLElement;

  beforeAll(simularDialogoNativo);

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const boton = (texto: string): HTMLButtonElement => {
    const b = [...vista.querySelectorAll('button')].find(
      (x) =>
        x.textContent?.replace(/\s+/g, ' ').trim() === texto ||
        x.getAttribute('aria-label') === texto,
    );
    if (!b) {
      throw new Error(`no hay boton ${texto}`);
    }
    return b;
  };

  function flushAvisosYCuentas(): void {
    for (const r of http.match(RUTA_INSUMOS)) {
      r.flush({ contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 });
    }
    for (const r of http.match(RUTA_AVISOS)) {
      r.flush({ contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 });
    }
    for (const r of http.match(RUTA_CUENTAS_ABIERTAS)) {
      r.flush({ contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 });
    }
  }

  beforeEach(async () => {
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
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CajaPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    flushAvisosYCuentas();
    http.verify();
  });

  it('mientras carga GET /cajas/actual muestra el esqueleto', () => {
    expect(vista.querySelector('[data-testid="cargando-caja"]')).not.toBeNull();
    http.expectOne(RUTA_CAJA_ACTUAL);
  });

  it('200: muestra detalle de la caja abierta y recarga al reconectar tiempo real', async () => {
    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
    await render();

    const bloque = vista.querySelector('[data-testid="estado-caja-abierta"]')?.textContent ?? '';
    expect(bloque).toContain('Caja del 2026-12-10');
    expect(bloque).toContain('Abierta');
    expect(bloque).toContain('50.00');
    expect(bloque).toContain('80.00');

    tiempoReal.resincronizar?.();
    await render();
    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
  });

  it('404: permite ingresar sencillo inicial con el teclado numerico y abrir caja (HU-18)', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    http
      .expectOne(RUTA_CAJA_ACTUAL)
      .flush({ code: 'CAJA_NO_ABIERTA' }, { status: 404, statusText: 'Not Found' });
    await render();

    expect(vista.querySelector('[data-testid="apertura-caja"]')).not.toBeNull();
    expect(boton('Abrir caja').disabled).toBe(true);

    boton('5').click();
    boton('0').click();
    boton('Punto decimal').click();
    boton('5').click();
    await render();

    expect(vista.querySelector('[data-testid="display-sencillo"]')?.textContent?.trim()).toBe('S/ 50.5');
    expect(boton('Abrir caja').disabled).toBe(false);

    boton('Abrir caja').click();
    await render();
    expect(boton('Abrir caja').disabled).toBe(true);

    const req = http.expectOne(RUTA_APERTURA_CAJA);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ montoInicial: 50.5 });
    req.flush(
      { id: 8, fecha: '2026-12-10', montoInicial: 50.5, estado: 'ABIERTA', abiertaPor: 1, abiertaEn: '2026-12-10T12:30:00Z' },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(exito).toHaveBeenCalledWith('Caja abierta');
    http.expectOne(RUTA_CAJA_ACTUAL).flush({ ...CAJA_ABIERTA, montoInicial: 50.5, efectivoEsperado: 50.5, totalVentas: 0, ventasPorMetodo: { EFECTIVO: 0, YAPE: 0 } });
    await render();

    expect(vista.querySelector('[data-testid="estado-caja-abierta"]')).not.toBeNull();
  });

  it('admite apertura con S/ 0.00 y maneja 409 CAJA_YA_CERRADA (RN-11)', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    http
      .expectOne(RUTA_CAJA_ACTUAL)
      .flush({ code: 'CAJA_NO_ABIERTA' }, { status: 404, statusText: 'Not Found' });
    await render();

    boton('0').click();
    await render();
    expect(boton('Abrir caja').disabled).toBe(false);

    boton('Abrir caja').click();
    await render();
    http
      .expectOne(RUTA_APERTURA_CAJA)
      .flush({ code: 'CAJA_YA_CERRADA' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('La caja de hoy ya se cerró');
    http
      .expectOne(RUTA_CAJA_ACTUAL)
      .flush({ code: 'CAJA_NO_ABIERTA' }, { status: 404, statusText: 'Not Found' });
    await render();
    expect(vista.querySelector('[data-testid="aviso-caja-cerrada"]')).not.toBeNull();
  });

  it('error no 404 muestra alerta por code y permite Reintentar', async () => {
    http
      .expectOne(RUTA_CAJA_ACTUAL)
      .flush({ code: 'ACCESO_DENEGADO' }, { status: 403, statusText: 'Forbidden' });
    await render();

    expect(vista.querySelector('[role="alert"]')?.textContent).toContain('Tu rol no tiene permiso');
    boton('Reintentar').click();
    await render();
    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
  });

  it('lista cuentas abiertas (mesa y para llevar), recarga en vivo y actualiza tras cobrar (F-16)', async () => {
    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
    await render();
    http.expectOne(RUTA_CUENTAS_ABIERTAS).flush({ contenido: CUENTAS, pagina: 0, tamano: 100 });
    await render();

    const lista = vista.querySelector('[data-testid="lista-cuentas-cobrar"]')?.textContent ?? '';
    expect(lista).toContain('Mesa 5');
    expect(lista).toContain('Para llevar · Rosa');

    // Abre modal de cobro para Mesa 5 y cobra Yape
    boton('Cobrar · Mesa 5').click();
    await render();
    http.expectOne('/api/v1/cuentas/21').flush({
      id: 21,
      tipo: 'MESA',
      mesa: 5,
      estado: 'ABIERTA',
      total: 42.5,
      abiertaEn: '2026-12-10T13:00:00Z',
      pedidos: [],
    });
    await render();

    boton('Yape').click();
    await render();
    boton('Confirmar cobro').click();
    await render();

    http.expectOne(rutaPagos(21)).flush(
      { pagoId: 5, cuentaId: 21, mesa: 5, metodo: 'YAPE', total: 42.5 },
      { status: 201, statusText: 'Created' },
    );
    await render();

    http.expectOne(RUTA_CAJA_ACTUAL).flush({ ...CAJA_ABIERTA, totalVentas: 92.5 });
    http.expectOne(RUTA_CUENTAS_ABIERTAS).flush({ contenido: [CUENTAS[1]!], pagina: 0, tamano: 100 });
    await render();

    // Evento /topic/mesas recarga las cuentas abiertas
    tiempoReal.emitir('/topic/mesas', { tipo: 'MESA_ESTADO_CAMBIADO', mesa: 3, estado: 'OCUPADA' });
    await render();
    http.expectOne(RUTA_CUENTAS_ABIERTAS).flush({ contenido: [CUENTAS[1]!], pagina: 0, tamano: 100 });
  });

  it('cierra la caja desde CajaPage y muestra resumen de cierre bloqueando reapertura hoy (F-17)', async () => {
    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
    await render();
    http.expectOne(RUTA_CUENTAS_ABIERTAS).flush({ contenido: [], pagina: 0, tamano: 100 });
    await render();

    boton('Cerrar caja').click();
    await render();
    boton('Esperado').click();
    await render();
    boton('Confirmar cierre').click();
    await render();

    http.expectOne(rutaCierreCaja(8)).flush({
      id: 8,
      fecha: '2026-12-10',
      estado: 'CERRADA',
      montoInicial: 50,
      ventasPorMetodo: { EFECTIVO: 30, YAPE: 20 },
      totalVentas: 50,
      efectivoEsperado: 80,
      efectivoContado: 80,
      diferencia: 0,
      observacion: null,
      abiertaPor: 1,
      cerradaPor: 1,
      cerradaEn: '2026-12-10T22:00:00Z',
    });
    await render();

    http
      .expectOne(RUTA_CAJA_ACTUAL)
      .flush({ code: 'CAJA_NO_ABIERTA' }, { status: 404, statusText: 'Not Found' });
    await render();

    const resumen = vista.querySelector('[data-testid="resumen-caja-cerrada"]')?.textContent ?? '';
    expect(resumen).toContain('Cerrada');
    expect(resumen).toContain('RN-11');
  });

  it('anula cuenta abierta desde Cuentas por cobrar en CajaPage y recarga la lista (F-18)', async () => {
    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
    await render();
    http.expectOne(RUTA_CUENTAS_ABIERTAS).flush({ contenido: CUENTAS, pagina: 0, tamano: 100 });
    await render();

    boton('Anular · Mesa 5').click();
    await render();

    const motivo = vista.querySelector<HTMLTextAreaElement>('#anulacion-motivo')!;
    motivo.value = 'Se retiró sin pagar';
    motivo.dispatchEvent(new Event('input'));
    await render();

    boton('Confirmar anulación').click();
    await render();

    const req = http.expectOne(rutaAnularCuenta(21));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ motivo: 'Se retiró sin pagar' });
    req.flush({
      cuentaId: 21,
      tipo: 'MESA',
      mesa: 5,
      estado: 'ANULADA',
      total: 42.5,
      motivo: 'Se retiró sin pagar',
      anuladaPor: 1,
      anuladaEn: '2026-12-10T18:00:00Z',
      pedidosRetiradosDeCocina: 0,
    });
    await render();

    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
    http.expectOne(RUTA_CUENTAS_ABIERTAS).flush({ contenido: [CUENTAS[1]!], pagina: 0, tamano: 100 });
    await render();

    expect(vista.querySelector('[data-testid="lista-cuentas-cobrar"]')?.textContent).not.toContain(
      'Mesa 5',
    );
  });

  it('filtra cuentas por tipo (Todas / Mesas / Para llevar) y busca sin acentos por mesa o cliente', async () => {
    http.expectOne(RUTA_CAJA_ACTUAL).flush(CAJA_ABIERTA);
    await render();
    http.expectOne(RUTA_CUENTAS_ABIERTAS).flush({ contenido: CUENTAS, pagina: 0, tamano: 100 });
    await render();

    boton('Mesas').click();
    await render();
    let lista = vista.querySelector('[data-testid="lista-cuentas-cobrar"]')?.textContent ?? '';
    expect(lista).toContain('Mesa 5');
    expect(lista).not.toContain('Rosa');

    boton('Para llevar').click();
    await render();
    lista = vista.querySelector('[data-testid="lista-cuentas-cobrar"]')?.textContent ?? '';
    expect(lista).not.toContain('Mesa 5');
    expect(lista).toContain('Rosa');

    boton('Todas').click();
    await render();
    const buscador = vista.querySelector<HTMLInputElement>('input[type="search"]')!;
    buscador.value = 'rosa';
    buscador.dispatchEvent(new Event('input'));
    await render();
    lista = vista.querySelector('[data-testid="lista-cuentas-cobrar"]')?.textContent ?? '';
    expect(lista).toContain('Rosa');
    expect(lista).not.toContain('Mesa 5');
  });
});
