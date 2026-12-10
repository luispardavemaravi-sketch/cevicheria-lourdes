import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../testing/sesiones';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import {
  rutaCierreCaja,
  type CajaActual,
  type CierreCajaRealizado,
} from '../../data-access/caja';
import { DialogoCierre } from './dialogo-cierre';

const CAJA_BASE: CajaActual = {
  id: 8,
  fecha: '2026-12-10',
  montoInicial: 50,
  estado: 'ABIERTA',
  efectivo: 120,
  yape: 45,
  totalVentas: 165,
  efectivoEsperado: 170,
  abiertaEn: '2026-12-10T12:30:00Z',
};

@Component({
  imports: [DialogoCierre],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo-cierre
      [caja]="caja()"
      [(abierto)]="abierto"
      (cerrado)="cierres.push($event)"
      (irACobrar)="solicitudesCobro = solicitudesCobro + 1"
    />
  `,
})
class Anfitrion {
  readonly caja = signal<CajaActual | null>(CAJA_BASE);
  readonly abierto = signal(false);
  readonly cierres: CierreCajaRealizado[] = [];
  solicitudesCobro = 0;
}

describe('DialogoCierre (F-17)', () => {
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
      imports: [Anfitrion],
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
      ],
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

  it('cierra caja con monto exacto usando Esperado y muestra el arqueo cuadrado', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();

    expect(vista.querySelector('[data-testid="resumen-arqueo"]')?.textContent).toContain('170.00');
    expect(boton('Confirmar cierre').disabled).toBe(true);

    boton('Esperado').click();
    await render();
    expect(vista.querySelector('[data-testid="display-contado"]')?.textContent).toContain('170.00');
    expect(vista.querySelector('[data-testid="aviso-diferencia"]')).toBeNull();

    boton('Confirmar cierre').click();
    await render();

    const req = http.expectOne(rutaCierreCaja(8));
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ efectivoContado: 170 });

    req.flush({
      id: 8,
      fecha: '2026-12-10',
      estado: 'CERRADA',
      montoInicial: 50,
      ventasPorMetodo: { EFECTIVO: 120, YAPE: 45 },
      totalVentas: 165,
      efectivoEsperado: 170,
      efectivoContado: 170,
      diferencia: 0,
      observacion: null,
      abiertaPor: 1,
      cerradaPor: 1,
      cerradaEn: '2026-12-10T22:00:00Z',
    });
    await render();

    const confirmacion = vista.querySelector('[data-testid="confirmacion-cierre"]')?.textContent ?? '';
    expect(confirmacion).toContain('Cuadra exacto');
    expect(confirmacion).toContain('0.00');
    expect(fixture.componentInstance.cierres).toHaveLength(1);
  });

  it('avisa diferencia, maneja 422 OBSERVACION_REQUERIDA y cierra al ingresar observacion', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();

    boton('1').click();
    boton('6').click();
    boton('5').click();
    await render();

    expect(vista.querySelector('[data-testid="aviso-diferencia"]')?.textContent).toContain(
      'observación',
    );
    boton('Confirmar cierre').click();
    await render();

    http
      .expectOne(rutaCierreCaja(8))
      .flush({ code: 'OBSERVACION_REQUERIDA' }, { status: 422, statusText: 'Unprocessable' });
    await render();

    expect(vista.querySelector('[data-testid="error-cierre"]')?.textContent).toContain(
      'Explica la diferencia',
    );

    const textarea = vista.querySelector<HTMLTextAreaElement>('#cierre-observacion')!;
    textarea.value = 'Faltaron monedas';
    textarea.dispatchEvent(new Event('input'));
    await render();

    boton('Confirmar cierre').click();
    await render();

    const req = http.expectOne(rutaCierreCaja(8));
    expect(req.request.body).toEqual({ efectivoContado: 165, observacion: 'Faltaron monedas' });
    req.flush({
      id: 8,
      fecha: '2026-12-10',
      estado: 'CERRADA',
      montoInicial: 50,
      ventasPorMetodo: { EFECTIVO: 120, YAPE: 45 },
      totalVentas: 165,
      efectivoEsperado: 170,
      efectivoContado: 165,
      diferencia: -5,
      observacion: 'Faltaron monedas',
      abiertaPor: 1,
      cerradaPor: 1,
      cerradaEn: '2026-12-10T22:05:00Z',
    });
    await render();

    const conf = vista.querySelector('[data-testid="confirmacion-cierre"]')?.textContent ?? '';
    expect(conf).toContain('Faltante');
    expect(conf).toContain('Faltaron monedas');
  });

  it('muestra la lista de cuentas pendientes ante 409 CUENTAS_ABIERTAS y permite ir a cobrar', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();

    boton('Esperado').click();
    await render();
    boton('Confirmar cierre').click();
    await render();

    http.expectOne(rutaCierreCaja(8)).flush(
      {
        code: 'CUENTAS_ABIERTAS',
        totalCuentas: 2,
        cuentas: [
          {
            id: 21,
            tipo: 'MESA',
            mesa: 5,
            cliente: null,
            total: 42.5,
            creadaEn: '2026-12-10T13:00:00Z',
          },
          {
            id: 22,
            tipo: 'PARA_LLEVAR',
            mesa: null,
            cliente: 'Rosa',
            total: 25,
            creadaEn: '2026-12-10T13:10:00Z',
          },
        ],
      },
      { status: 409, statusText: 'Conflict' },
    );
    await render();

    const alerta = vista.querySelector('[data-testid="alerta-cuentas-abiertas"]')?.textContent ?? '';
    expect(alerta).toContain('2 cuentas pendientes');
    expect(alerta).toContain('Mesa 5');
    expect(alerta).toContain('Para llevar · Rosa');

    boton('Ir a cobrar cuentas').click();
    await render();
    expect(fixture.componentInstance.solicitudesCobro).toBe(1);
    expect(fixture.componentInstance.abierto()).toBe(false);
  });
});
