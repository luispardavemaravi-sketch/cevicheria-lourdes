import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HoraServidor } from '../../../../core/tiempo/hora-servidor';
import { ReportesPage } from './reportes-page';

describe('ReportesPage (F-23)', () => {
  let fixture: ComponentFixture<ReportesPage>;
  let vista: HTMLElement;
  let http: HttpTestingController;

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function boton(texto: string): HTMLButtonElement {
    const b = [...vista.querySelectorAll('button')].find((el) =>
      (el.textContent ?? '').includes(texto),
    );
    if (!b) throw new Error(`No existe boton "${texto}"`);
    return b;
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ReportesPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: HoraServidor,
          useValue: { ahora: signal(Date.parse('2026-12-15T18:00:00Z')) },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReportesPage);
    vista = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('muestra skeleton, carga ventas del dia con KPIs y filtra por categoria', async () => {
    expect(vista.querySelector('[data-testid="cargando-ventas-dia"]')).not.toBeNull();

    http.expectOne('/api/v1/reportes/ventas-dia?fecha=2026-12-15').flush({
      fecha: '2026-12-15',
      total: 184,
      porMetodo: { EFECTIVO: 104, YAPE: 80 },
      cuentas: { mesa: 4, paraLlevar: 2 },
      pedidos: { mesa: 5, paraLlevar: 2 },
      porProducto: [
        {
          productoId: 1,
          presentacionId: null,
          descripcion: 'Ceviche clásico',
          categoria: 'PLATO',
          cantidad: 8,
          importe: 160,
        },
        {
          productoId: 2,
          presentacionId: 10,
          descripcion: 'Chicha morada · Jarra',
          categoria: 'BEBIDA',
          cantidad: 2,
          importe: 24,
        },
      ],
    });
    await render();

    const kpis = vista.querySelector('[data-testid="kpis-ventas-dia"]')?.textContent ?? '';
    expect(kpis).toContain('184.00');
    expect(kpis).toContain('104.00');
    expect(kpis).toContain('80.00');
    expect(kpis).toContain('4 mesa · 2 para llevar');

    boton('Bebidas').click();
    await render();
    const lista = vista.querySelector('[data-testid="lista-ventas-productos"]')?.textContent ?? '';
    expect(lista).toContain('Chicha morada · Jarra');
    expect(lista).not.toContain('Ceviche clásico');
  });

  it('maneja 422 FECHA_FUTURA en ventas del dia', async () => {
    http
      .expectOne('/api/v1/reportes/ventas-dia?fecha=2026-12-15')
      .flush({ code: 'FECHA_FUTURA' }, { status: 422, statusText: 'Unprocessable Entity' });
    await render();

    expect(vista.querySelector('[data-testid="error-ventas-dia"]')?.textContent).toContain(
      'La fecha no puede ser futura',
    );
  });

  it('muestra ganancia del mes, alerta de diasConVentasSinGasto con enlace a /admin/gastos y maneja 422 MES_FUTURO', async () => {
    http.expectOne('/api/v1/reportes/ventas-dia?fecha=2026-12-15').flush({
      fecha: '2026-12-15',
      total: 0,
      porMetodo: { EFECTIVO: 0, YAPE: 0 },
      cuentas: { mesa: 0, paraLlevar: 0 },
      pedidos: { mesa: 0, paraLlevar: 0 },
      porProducto: [],
    });
    await render();

    boton('Ganancia del mes').click();
    fixture.detectChanges();

    http.expectOne('/api/v1/reportes/ganancia-mes?mes=2026-12').flush({
      mes: '2026-12',
      ventas: 2500,
      gastosDiarios: 900,
      gastosFijos: 1800,
      ganancia: -200,
      diasConVentasSinGasto: [{ fecha: '2026-12-12', ventas: 320 }],
    });
    await render();

    expect(vista.querySelector('[data-testid="kpi-ganancia-neta"]')?.textContent).toContain('200.00');
    const alerta = vista.querySelector('[data-testid="alerta-dias-sin-gasto"]');
    expect(alerta?.textContent).toContain('2026-12-12');
    expect(alerta?.querySelector('a')?.getAttribute('href')).toBe('/admin/gastos');

    // Cambiar a mes futuro -> 422 MES_FUTURO
    const inputMes = vista.querySelector<HTMLInputElement>('[data-testid="input-mes-ganancia"]')!;
    inputMes.value = '2027-01';
    inputMes.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    http
      .expectOne('/api/v1/reportes/ganancia-mes?mes=2027-01')
      .flush({ code: 'MES_FUTURO' }, { status: 422, statusText: 'Unprocessable Entity' });
    await render();
    expect(vista.querySelector('[data-testid="error-ganancia-mes"]')?.textContent).toContain(
      'El mes no puede ser futuro',
    );
  });

  it('muestra ranking paginado de platos y maneja 422 RANGO_INVALIDO', async () => {
    http.expectOne('/api/v1/reportes/ventas-dia?fecha=2026-12-15').flush({
      fecha: '2026-12-15',
      total: 0,
      porMetodo: { EFECTIVO: 0, YAPE: 0 },
      cuentas: { mesa: 0, paraLlevar: 0 },
      pedidos: { mesa: 0, paraLlevar: 0 },
      porProducto: [],
    });
    await render();

    boton('Ranking de platos').click();
    fixture.detectChanges();

    http.expectOne('/api/v1/reportes/ranking?page=0&size=15').flush({
      desde: '2026-12-01',
      hasta: '2026-12-15',
      platos: {
        contenido: [{ posicion: 1, productoId: 1, nombre: 'Ceviche mixto', cantidad: 30, importe: 750 }],
        pagina: 0,
        tamano: 15,
        totalElementos: 16,
        totalPaginas: 2,
      },
    });
    await render();

    expect(vista.querySelector('[data-testid="lista-ranking"]')?.textContent).toContain(
      'Ceviche mixto',
    );
    boton('Siguiente').click();
    fixture.detectChanges();

    http.expectOne('/api/v1/reportes/ranking?page=1&size=15').flush({
      desde: '2026-12-01',
      hasta: '2026-12-15',
      platos: {
        contenido: [{ posicion: 16, productoId: 16, nombre: 'Chilcano', cantidad: 3, importe: 30 }],
        pagina: 1,
        tamano: 15,
        totalElementos: 16,
        totalPaginas: 2,
      },
    });
    await render();
    expect(vista.querySelector('[data-testid="lista-ranking"]')?.textContent).toContain('#16');

    const desde = vista.querySelector<HTMLInputElement>('[data-testid="input-ranking-desde"]')!;
    desde.value = '2026-12-20';
    desde.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    http
      .expectOne('/api/v1/reportes/ranking?desde=2026-12-20&page=0&size=15')
      .flush({ code: 'RANGO_INVALIDO' }, { status: 422, statusText: 'Unprocessable Entity' });
    await render();
    expect(vista.querySelector('[data-testid="error-ranking"]')?.textContent).toContain(
      'La fecha inicial debe ser anterior a la final',
    );
  });
});
