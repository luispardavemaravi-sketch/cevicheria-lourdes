import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../testing/sesiones';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { rutaPagos, type CobroRealizado, type CuentaPorCobrar } from '../../data-access/caja';
import { DialogoCobro } from './dialogo-cobro';

const CUENTA_MESA: CuentaPorCobrar = {
  id: 21,
  tipo: 'MESA',
  mesa: 5,
  cliente: null,
  total: 42.5,
  abiertaEn: '2026-12-10T13:00:00Z',
};

const CUENTA_LLEVAR: CuentaPorCobrar = {
  id: 22,
  tipo: 'PARA_LLEVAR',
  mesa: null,
  cliente: 'Rosa',
  total: 25,
  abiertaEn: '2026-12-10T13:10:00Z',
};

function detalleDe(c: CuentaPorCobrar): object {
  return {
    id: c.id,
    tipo: c.tipo,
    mesa: c.mesa,
    cliente: c.cliente,
    estado: 'ABIERTA',
    total: c.total,
    abiertaEn: c.abiertaEn,
    pedidos: [
      {
        id: 100,
        estado: c.tipo === 'MESA' ? 'LISTO' : 'PENDIENTE',
        creadoEn: c.abiertaEn,
        items: [
          {
            id: 1,
            descripcion: 'Ceviche mixto',
            cantidad: 1,
            importe: c.total,
            sinAcompanamientos: [],
          },
        ],
      },
    ],
  };
}

@Component({
  imports: [DialogoCobro],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo-cobro
      [cuenta]="cuenta()"
      [(abierto)]="abierto"
      (cobrado)="realizados.push($event)"
    />
  `,
})
class Anfitrion {
  readonly cuenta = signal<CuentaPorCobrar | null>(CUENTA_MESA);
  readonly abierto = signal(false);
  readonly realizados: CobroRealizado[] = [];
}

describe('DialogoCobro (F-16)', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let http: HttpTestingController;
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

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors(INTERCEPTORES)), provideHttpClientTesting()],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Anfitrion);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('cobra mesa en EFECTIVO con vuelto calculado por backend e Idempotency-Key', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();

    http.expectOne('/api/v1/cuentas/21').flush(detalleDe(CUENTA_MESA));
    await render();
    expect(vista.querySelector('[data-testid="total-cobro"]')?.textContent).toContain('42.50');
    expect(boton('Confirmar cobro').disabled).toBe(true);

    boton('5').click();
    boton('0').click();
    await render();

    boton('Confirmar cobro').click();
    await render();

    const req = http.expectOne(rutaPagos(21));
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(req.request.body).toEqual({ metodo: 'EFECTIVO', recibido: 50 });

    req.flush(
      {
        pagoId: 1,
        cuentaId: 21,
        mesa: 5,
        metodo: 'EFECTIVO',
        total: 42.5,
        recibido: 50,
        vuelto: 7.5,
      },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(vista.querySelector('[data-testid="vuelto-cobro"]')?.textContent).toContain('7.50');
    expect(vista.querySelector('[data-testid="efecto-cobro"]')?.textContent).toContain(
      'Mesa 5 liberada',
    );
    expect(fixture.componentInstance.realizados).toHaveLength(1);
  });

  it('cobra PARA_LLEVAR por YAPE con nroOperacion opcional y avisa envio a cocina', async () => {
    fixture.componentInstance.cuenta.set(CUENTA_LLEVAR);
    fixture.componentInstance.abierto.set(true);
    await render();

    http.expectOne('/api/v1/cuentas/22').flush(detalleDe(CUENTA_LLEVAR));
    await render();

    boton('Yape').click();
    await render();
    expect(boton('Confirmar cobro').disabled).toBe(false);

    const input = vista.querySelector<HTMLInputElement>('#yape-operacion')!;
    input.value = '987654';
    input.dispatchEvent(new Event('input'));
    await render();

    boton('Confirmar cobro').click();
    await render();

    const req = http.expectOne(rutaPagos(22));
    expect(req.request.body).toEqual({ metodo: 'YAPE', nroOperacion: '987654' });
    req.flush(
      {
        pagoId: 2,
        cuentaId: 22,
        cliente: 'Rosa',
        metodo: 'YAPE',
        total: 25,
        nroOperacion: '987654',
      },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(vista.querySelector('[data-testid="efecto-cobro"]')?.textContent).toContain(
      'enviado a cocina',
    );
  });

  it('Exacto copia el total y 422 EFECTIVO_INSUFICIENTE muestra alerta dentro del dialogo', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();
    http.expectOne('/api/v1/cuentas/21').flush(detalleDe(CUENTA_MESA));
    await render();

    boton('Exacto').click();
    await render();
    expect(vista.querySelector('[data-testid="display-recibido"]')?.textContent).toContain('42.50');

    boton('Limpiar').click();
    boton('1').click();
    boton('0').click();
    await render();
    boton('Confirmar cobro').click();
    await render();

    http
      .expectOne(rutaPagos(21))
      .flush({ code: 'EFECTIVO_INSUFICIENTE' }, { status: 422, statusText: 'Unprocessable' });
    await render();

    expect(vista.querySelector('[data-testid="error-cobro"]')?.textContent).toContain(
      'no alcanza para el total',
    );
  });

  it('cobra mesa en MIXTO (Efectivo + Yape) con Exacto, Idempotency-Key y muestra desglose', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();
    http.expectOne('/api/v1/cuentas/21').flush(detalleDe(CUENTA_MESA));
    await render();

    boton('Mixto').click();
    await render();
    expect(boton('Confirmar cobro').disabled).toBe(true);

    // Campo activo inicial: Monto en efectivo -> 20
    boton('2').click();
    boton('0').click();
    await render();

    // Selecciona Efectivo recibido y pulsa Exacto (copia string sin aritmetica)
    vista.querySelector<HTMLButtonElement>('[data-testid="campo-mixto-recibido"]')?.click();
    await render();
    boton('Exacto').click();
    await render();
    expect(vista.querySelector('[data-testid="campo-mixto-recibido"]')?.textContent).toContain(
      '20.00',
    );

    // Cambia recibido a 25 para probar vuelto (borra 0 y escribe 5)
    boton('Borrar').click();
    boton('5').click();
    await render();

    // Selecciona Monto en Yape -> 22.50
    vista.querySelector<HTMLButtonElement>('[data-testid="campo-mixto-yape"]')?.click();
    await render();
    boton('2').click();
    boton('2').click();
    boton('.').click();
    boton('5').click();
    await render();

    const inputOp = vista.querySelector<HTMLInputElement>('#yape-operacion-mixto')!;
    inputOp.value = '554433';
    inputOp.dispatchEvent(new Event('input'));
    await render();

    expect(boton('Confirmar cobro').disabled).toBe(false);
    boton('Confirmar cobro').click();
    await render();

    const req = http.expectOne(rutaPagos(21));
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(req.request.body).toEqual({
      metodo: 'MIXTO',
      montoEfectivo: 20,
      recibido: 25,
      montoYape: 22.5,
      nroOperacion: '554433',
    });

    req.flush(
      {
        pagoId: 10,
        cuentaId: 21,
        estadoCuenta: 'PAGADA',
        mesa: 5,
        metodo: 'MIXTO',
        total: 42.5,
        recibido: 25,
        vuelto: 5,
        nroOperacion: '554433',
        pagos: [
          { id: 10, metodo: 'EFECTIVO', monto: 20, recibido: 25, vuelto: 5 },
          { id: 11, metodo: 'YAPE', monto: 22.5, nroOperacion: '554433' },
        ],
      },
      { status: 201, statusText: 'Created' },
    );
    await render();

    const desglose = vista.querySelector('[data-testid="desglose-cobro"]')?.textContent ?? '';
    expect(desglose).toContain('Efectivo');
    expect(desglose).toContain('20.00');
    expect(desglose).toContain('Yape');
    expect(desglose).toContain('22.50');
    expect(vista.querySelector('[data-testid="vuelto-cobro"]')?.textContent).toContain('5.00');
    expect(boton('Imprimir / ver constancia')).toBeTruthy();
  });

  it('muestra alerta 422 SUMA_PAGOS_NO_COINCIDE en MIXTO sin cerrar el dialogo', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();
    http.expectOne('/api/v1/cuentas/21').flush(detalleDe(CUENTA_MESA));
    await render();

    boton('Mixto').click();
    await render();

    // Efectivo 10, recibido exacto 10, Yape 10 (suma 20 != 42.50)
    boton('1').click();
    boton('0').click();
    await render();
    vista.querySelector<HTMLButtonElement>('[data-testid="campo-mixto-recibido"]')?.click();
    await render();
    boton('Exacto').click();
    await render();
    vista.querySelector<HTMLButtonElement>('[data-testid="campo-mixto-yape"]')?.click();
    await render();
    boton('1').click();
    boton('0').click();
    await render();

    boton('Confirmar cobro').click();
    await render();

    http
      .expectOne(rutaPagos(21))
      .flush({ code: 'SUMA_PAGOS_NO_COINCIDE' }, { status: 422, statusText: 'Unprocessable' });
    await render();

    expect(fixture.componentInstance.abierto()).toBe(true);
    expect(vista.querySelector('[data-testid="error-cobro"]')?.textContent).toContain(
      'debe coincidir exactamente con el total',
    );
  });
});
