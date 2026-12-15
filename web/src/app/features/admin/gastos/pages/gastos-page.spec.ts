import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { sesionDe } from '../../../../../testing/sesiones';
import { AuthStore } from '../../../../core/auth/auth.store';
import { ENCABEZADO_IDEMPOTENCIA } from '../../../../core/http/idempotencia.interceptor';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { HoraServidor } from '../../../../core/tiempo/hora-servidor';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { RUTA_GASTOS } from '../data-access/gastos';
import { GastosPage } from './gastos-page';

describe('GastosPage (F-22)', () => {
  let fixture: ComponentFixture<GastosPage>;
  let http: HttpTestingController;
  let vista: HTMLElement;

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const boton = (texto: string): HTMLButtonElement => {
    const b = [...vista.querySelectorAll('button')].find(
      (x) =>
        x.getAttribute('aria-label') === texto ||
        (x.textContent ?? '').replace(/\s+/g, ' ').trim().includes(texto),
    );
    if (!b) {
      throw new Error(`no hay boton ${texto}`);
    }
    return b;
  };

  function tecla(digito: string): void {
    const grupo = vista.querySelector('[aria-label="Teclado numérico"]')!;
    const btn = [...grupo.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === digito || b.getAttribute('aria-label') === digito,
    );
    if (!btn) {
      throw new Error(`no hay tecla ${digito}`);
    }
    (btn as HTMLButtonElement).click();
  }

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors(INTERCEPTORES)), provideHttpClientTesting()],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    // Simula hora del servidor medida desde cabecera Date (2026-12-15 15:00 UTC = 10:00 Lima)
    const ahoraLocal = Date.now();
    TestBed.inject(HoraServidor).medir('Tue, 15 Dec 2026 15:00:00 GMT', ahoraLocal, ahoraLocal);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GastosPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('muestra la fecha operativa desde HoraServidor, bloquea monto 0 y registra gasto diario y fijo con Idempotency-Key', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    expect(vista.querySelector('[data-testid="periodo-gasto"]')?.textContent).toContain(
      '2026-12-15',
    );
    expect(vista.textContent).toContain('Sin gastos registrados ahora');

    // Monto 0 muestra aviso y mantiene deshabilitado el envio
    tecla('0');
    await render();
    expect(vista.querySelector('[data-testid="aviso-monto-invalido"]')).not.toBeNull();
    expect(boton('Registrar gasto diario').disabled).toBe(true);

    // 1. Registrar gasto diario: Pota S/ 125.50 con nota
    boton('Limpiar').click();
    boton('Pota').click();
    for (const d of ['1', '2', '5', 'Punto decimal', '5', '0']) {
      tecla(d);
    }
    const inputNota = vista.querySelector('#gasto-nota') as HTMLInputElement;
    inputNota.value = 'Terminal pesquero';
    inputNota.dispatchEvent(new Event('input'));
    await render();

    boton('Registrar gasto diario').click();
    await render();
    const reqDiario = http.expectOne(RUTA_GASTOS);
    expect(reqDiario.request.method).toBe('POST');
    const claveDiario = reqDiario.request.headers.get(ENCABEZADO_IDEMPOTENCIA) ?? '';
    expect(claveDiario.length).toBeGreaterThanOrEqual(32);
    expect(reqDiario.request.body).toEqual({
      categoria: 'POTA',
      monto: 125.5,
      nota: 'Terminal pesquero',
    });
    reqDiario.flush(
      {
        id: 50,
        tipo: 'DIARIO',
        categoria: 'POTA',
        monto: 125.5,
        fecha: '2026-12-15',
        mes: '2026-12',
        nota: 'Terminal pesquero',
        registradoPor: 1,
        registradoEn: '2026-12-15T14:58:00Z',
      },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(exito).toHaveBeenCalled();
    expect(vista.querySelector('[data-testid="gastos-recientes"]')?.textContent).toContain('Pota');
    expect(vista.querySelector('[data-testid="gastos-recientes"]')?.textContent).toContain('125.50');

    // 2. Cambiar a Gasto fijo mensual -> muestra mes 2026-12 y selecciona LOCAL por defecto
    boton('Gasto fijo mensual').click();
    await render();
    expect(vista.querySelector('[data-testid="periodo-gasto"]')?.textContent).toContain('2026-12');

    boton('Luz').click();
    for (const d of ['2', '4', '0']) {
      tecla(d);
    }
    await render();
    boton('Registrar gasto fijo').click();
    await render();

    const reqFijo = http.expectOne(RUTA_GASTOS);
    const claveFijo = reqFijo.request.headers.get(ENCABEZADO_IDEMPOTENCIA) ?? '';
    expect(claveFijo.length).toBeGreaterThanOrEqual(32);
    expect(claveFijo).not.toBe(claveDiario);
    expect(reqFijo.request.body).toEqual({ categoria: 'LUZ', monto: 240 });
    reqFijo.flush(
      {
        id: 51,
        tipo: 'FIJO',
        categoria: 'LUZ',
        monto: 240,
        fecha: null,
        mes: '2026-12',
        nota: null,
        registradoPor: 1,
        registradoEn: '2026-12-15T15:00:00Z',
      },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(vista.querySelector('[data-testid="gastos-recientes"]')?.textContent).toContain('Luz');
    expect(vista.querySelector('[data-testid="gastos-recientes"]')?.textContent).toContain(
      'Mes 2026-12',
    );
  });

  it('muestra error por code en alerta y reusa la misma Idempotency-Key al reintentar', async () => {
    tecla('8');
    tecla('0');
    await render();

    boton('Registrar gasto diario').click();
    await render();
    const req1 = http.expectOne(RUTA_GASTOS);
    const clave1 = req1.request.headers.get(ENCABEZADO_IDEMPOTENCIA);
    req1.flush({ code: 'MONTO_INVALIDO' }, { status: 422, statusText: 'Unprocessable Entity' });
    await render();

    expect(vista.querySelector('[data-testid="alerta-gastos"]')?.textContent).toContain(
      'Revisa el monto',
    );

    // Reintentar sin cambiar el cuerpo conserva la misma Idempotency-Key
    boton('Registrar gasto diario').click();
    await render();
    const req2 = http.expectOne(RUTA_GASTOS);
    expect(req2.request.headers.get(ENCABEZADO_IDEMPOTENCIA)).toBe(clave1);
    req2.flush(
      {
        id: 60,
        tipo: 'DIARIO',
        categoria: 'PESCADO_MARISCOS',
        monto: 80,
        fecha: '2026-12-15',
        mes: '2026-12',
        nota: null,
        registradoPor: 1,
        registradoEn: '2026-12-15T15:00:00Z',
      },
      { status: 201, statusText: 'Created' },
    );
    await render();
    expect(vista.querySelector('[data-testid="alerta-gastos"]')).toBeNull();
  });
});
