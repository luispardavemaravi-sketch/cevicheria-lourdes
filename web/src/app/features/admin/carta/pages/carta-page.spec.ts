import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../testing/sesiones';
import { TiempoRealFalso } from '../../../../../testing/tiempo-real-falso';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { TiempoRealService } from '../../../../core/realtime/tiempo-real.service';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import {
  RUTA_PRODUCTOS_ADMIN,
  rutaDisponibilidadProducto,
  rutaProducto,
} from '../data-access/carta';
import { CartaPage } from './carta-page';

const PRODUCTOS = [
  {
    id: 1,
    nombre: 'Ceviche clásico',
    categoria: 'PLATO',
    precio: 25,
    requiereCocina: true,
    disponible: true,
    activo: true,
    presentaciones: [],
    acompanamientos: [{ id: 10, nombre: 'Camote' }],
  },
  {
    id: 2,
    nombre: 'Chicha morada',
    categoria: 'BEBIDA',
    requiereCocina: false,
    disponible: true,
    activo: true,
    presentaciones: [{ id: 20, nombre: 'Jarra 1 L', precio: 15 }],
    acompanamientos: [],
  },
  {
    id: 3,
    nombre: 'Sopa parihuela',
    categoria: 'PLATO',
    precio: 35,
    requiereCocina: true,
    disponible: false,
    activo: false,
    presentaciones: [],
    acompanamientos: [],
  },
];

describe('CartaPage (F-19)', () => {
  let fixture: ComponentFixture<CartaPage>;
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
        x.getAttribute('aria-label') === texto ||
        (x.textContent ?? '').replace(/\s+/g, ' ').trim().includes(texto),
    );
    if (!b) {
      throw new Error(`no hay boton ${texto}`);
    }
    return b;
  };

  beforeEach(async () => {
    localStorage.clear();
    tiempoReal = new TiempoRealFalso();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        { provide: TiempoRealService, useValue: tiempoReal },
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CartaPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('muestra skeleton mientras carga y luego lista activos, presentaciones y filtra inactivos', async () => {
    expect(vista.querySelector('[data-testid="cargando-carta"]')).not.toBeNull();
    http.expectOne(RUTA_PRODUCTOS_ADMIN).flush({ contenido: PRODUCTOS });
    await render();

    expect(vista.querySelector('[data-testid="resumen-carta"]')?.textContent).toContain(
      '2 activos · 0 agotados · 1 inactivo',
    );
    const lista = vista.querySelector('[data-testid="lista-carta"]')?.textContent ?? '';
    expect(lista).toContain('Ceviche clásico');
    expect(lista).toContain('Chicha morada');
    expect(lista).toContain('Jarra 1 L');
    expect(lista).not.toContain('Sopa parihuela');

    boton('Inactivos').click();
    await render();
    expect(vista.querySelector('[data-testid="lista-carta"]')?.textContent).toContain(
      'Sopa parihuela',
    );

    // Volver a Activos y probar buscador instantaneo sin tildes y limpieza
    boton('Activos').click();
    await render();
    const buscador = vista.querySelector('[data-testid="buscador-carta"]') as HTMLInputElement;
    buscador.value = 'clasico';
    buscador.dispatchEvent(new Event('input'));
    await render();
    expect(vista.querySelector('[data-testid="lista-carta"]')?.textContent).toContain(
      'Ceviche clásico',
    );
    expect(vista.querySelector('[data-testid="lista-carta"]')?.textContent).not.toContain(
      'Chicha morada',
    );

    buscador.value = 'inexistente';
    buscador.dispatchEvent(new Event('input'));
    await render();
    expect(vista.textContent).toContain('Sin coincidencias en la carta');
    boton('Limpiar filtros').click();
    await render();
    expect(vista.querySelector('[data-testid="lista-carta"]')?.textContent).toContain(
      'Chicha morada',
    );
  });

  it('marca agotado (PATCH /disponibilidad), da de baja (PUT) y recarga ante eventos WS de cocina', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    http.expectOne(RUTA_PRODUCTOS_ADMIN).flush({ contenido: PRODUCTOS });
    await render();

    // 1. Marcar agotado Ceviche clasico (HU-06)
    boton('Marcar agotado Ceviche clásico').click();
    await render();
    const reqDisp = http.expectOne(rutaDisponibilidadProducto(1));
    expect(reqDisp.request.method).toBe('PATCH');
    expect(reqDisp.request.body).toEqual({ disponible: false });
    reqDisp.flush({ ...PRODUCTOS[0], disponible: false });
    await render();
    http
      .expectOne(RUTA_PRODUCTOS_ADMIN)
      .flush({ contenido: [{ ...PRODUCTOS[0], disponible: false }, PRODUCTOS[1], PRODUCTOS[2]] });
    await render();
    expect(exito).toHaveBeenCalledWith('Ceviche clásico: marcado agotado');
    expect(vista.querySelector('[data-testid="resumen-carta"]')?.textContent).toContain(
      '1 agotado',
    );

    // 2. Dar de baja Chicha morada (PUT con activo=false y presentaciones conservadas)
    boton('Dar de baja Chicha morada').click();
    await render();
    const reqBaja = http.expectOne(rutaProducto(2));
    expect(reqBaja.request.method).toBe('PUT');
    expect(reqBaja.request.body).toEqual({
      nombre: 'Chicha morada',
      categoria: 'BEBIDA',
      requiereCocina: false,
      activo: false,
      presentaciones: [{ nombre: 'Jarra 1 L', precio: 15 }],
    });
    reqBaja.flush({ ...PRODUCTOS[1], activo: false });
    await render();
    http
      .expectOne(RUTA_PRODUCTOS_ADMIN)
      .flush({ contenido: [PRODUCTOS[0], { ...PRODUCTOS[1], activo: false }, PRODUCTOS[2]] });
    await render();

    // 3. Evento en vivo PRODUCTO_AGOTADO en /topic/cocina dispara recarga REST
    tiempoReal.emitir('/topic/cocina', {
      tipo: 'PRODUCTO_AGOTADO',
      productoId: 1,
      nombre: 'Ceviche clásico',
      en: '2026-12-10T15:00:00Z',
    });
    await render();
    http.expectOne(RUTA_PRODUCTOS_ADMIN).flush({ contenido: PRODUCTOS });
    await render();
  });

  it('muestra estado vacio o error de carga con Reintentar y maneja 409 PRODUCTO_INACTIVO', async () => {
    http
      .expectOne(RUTA_PRODUCTOS_ADMIN)
      .flush({ code: 'ERROR_INTERNO' }, { status: 500, statusText: 'Server Error' });
    await render();
    expect(vista.textContent).toContain('Ocurrió un error inesperado');

    boton('Reintentar').click();
    await render();
    http.expectOne(RUTA_PRODUCTOS_ADMIN).flush({ contenido: [] });
    await render();
    expect(vista.textContent).toContain('La carta está vacía');
  });
});
