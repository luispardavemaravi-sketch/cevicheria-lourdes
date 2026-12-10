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
import {
  RUTA_PLATOS_CARTA,
  RUTA_PORCIONES,
  rutaDisponibilidad,
} from '../data-access/porciones';
import { PorcionesPage } from './porciones-page';

function paginaProductos(contenido: object[]): object {
  return {
    contenido,
    pagina: 0,
    tamano: 100,
    totalElementos: contenido.length,
    totalPaginas: contenido.length > 0 ? 1 : 0,
  };
}

const PORCIONES = {
  fecha: '2026-12-10',
  totalVendidas: 8,
  totalPreparadas: 5,
  totalPendientes: 3,
  platos: {
    contenido: [
      { productoId: 1, plato: 'Ceviche mixto', vendidas: 8, preparadas: 5, pendientes: 3 },
    ],
    pagina: 0,
    tamano: 100,
    totalElementos: 1,
    totalPaginas: 1,
  },
};

const PRODUCTOS = [
  { id: 1, nombre: 'Ceviche mixto', requiereCocina: true, disponible: true, activo: true },
  { id: 2, nombre: 'Chicharrón de pota', requiereCocina: true, disponible: false, activo: true },
  { id: 3, nombre: 'Chicha morada', requiereCocina: false, disponible: true, activo: true },
];

describe('PorcionesPage (F-14)', () => {
  let fixture: ComponentFixture<PorcionesPage>;
  let http: HttpTestingController;
  let tiempoReal: TiempoRealFalso;
  let vista: HTMLElement;

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  async function cargar(
    porciones: object = PORCIONES,
    productos: object[] = PRODUCTOS,
  ): Promise<void> {
    http.expectOne(RUTA_PORCIONES).flush(porciones);
    http.expectOne(RUTA_PLATOS_CARTA).flush(paginaProductos(productos));
    await render();
  }

  const boton = (textoExacto: string): HTMLButtonElement => {
    const b = [...vista.querySelectorAll('button')].find((x) =>
      (x.textContent ?? '').replace(/\s+/g, ' ').trim().includes(textoExacto),
    );
    if (!b) {
      throw new Error(`no hay boton ${textoExacto}`);
    }
    return b;
  };

  beforeEach(async () => {
    localStorage.clear();
    tiempoReal = new TiempoRealFalso();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        { provide: TiempoRealService, useValue: tiempoReal },
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('COCINA'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PorcionesPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('muestra skeleton mientras carga', () => {
    expect(vista.querySelector('[data-testid="cargando-porciones"]')).not.toBeNull();
    http.expectOne(RUTA_PORCIONES);
    http.expectOne(RUTA_PLATOS_CARTA);
  });

  it('pinta totales del dia, porciones por plato, disponibilidad y omite bebidas', async () => {
    await cargar();

    expect(vista.querySelector('[data-testid="fecha-porciones"]')?.textContent).toContain(
      '2026-12-10',
    );
    const totales = vista.querySelector('[data-testid="totales-porciones"]')?.textContent ?? '';
    expect(totales).toContain('8');
    expect(totales).toContain('5');
    expect(totales).toContain('3');

    const lista = vista.querySelector('[data-testid="lista-porciones"]')?.textContent ?? '';
    expect(lista).toContain('Ceviche mixto');
    expect(lista).toContain('Disponible');
    expect(lista).toContain('Chicharrón de pota');
    expect(lista).toContain('Agotado');
    expect(lista).not.toContain('Chicha morada');
  });

  it('estado vacio cuando no hay platos activos ni ventas', async () => {
    await cargar(
      {
        fecha: '2026-12-10',
        totalVendidas: 0,
        totalPreparadas: 0,
        totalPendientes: 0,
        platos: { contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 },
      },
      [],
    );

    expect(vista.textContent).toContain('No hay platos registrados');
  });

  it('marca plato agotado y disponible con PATCH /productos/{id}/disponibilidad y recarga', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    await cargar();

    boton('Marcar agotado · Ceviche mixto').click();
    await render();
    const req = http.expectOne(rutaDisponibilidad(1));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ disponible: false });
    req.flush({ ...PRODUCTOS[0], disponible: false });
    await render();

    expect(exito).toHaveBeenCalledWith('Ceviche mixto: marcado agotado');
    http.expectOne(RUTA_PLATOS_CARTA).flush(
      paginaProductos([{ ...PRODUCTOS[0], disponible: false }, PRODUCTOS[1]!, PRODUCTOS[2]!]),
    );
    await render();

    expect(vista.querySelector('[data-testid="plato-1"]')?.textContent).toContain('Agotado');

    boton('Marcar disponible · Ceviche mixto').click();
    await render();
    const req2 = http.expectOne(rutaDisponibilidad(1));
    expect(req2.request.body).toEqual({ disponible: true });
    req2.flush({ ...PRODUCTOS[0], disponible: true });
    await render();

    expect(exito).toHaveBeenCalledWith('Ceviche mixto: disponible');
    http.expectOne(RUTA_PLATOS_CARTA).flush(paginaProductos(PRODUCTOS));
  });

  it('error por codigo con Reintentar y 409 PRODUCTO_INACTIVO en PATCH', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    http
      .expectOne(RUTA_PORCIONES)
      .flush({ code: 'ACCESO_DENEGADO' }, { status: 403, statusText: 'Forbidden' });
    http.expectOne(RUTA_PLATOS_CARTA).flush(paginaProductos(PRODUCTOS));
    await render();

    expect(vista.querySelector('[role="alert"]')?.textContent).toContain('Tu rol no tiene permiso');
    boton('Reintentar').click();
    await render();
    await cargar();

    boton('Marcar agotado · Ceviche mixto').click();
    await render();
    http
      .expectOne(rutaDisponibilidad(1))
      .flush({ code: 'PRODUCTO_INACTIVO' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('Ese producto ya no está en la carta');
    http.expectOne(RUTA_PLATOS_CARTA).flush(paginaProductos(PRODUCTOS));
  });

  it('eventos en vivo de /topic/cocina y resincronizar recargan sin volver al esqueleto', async () => {
    await cargar();

    tiempoReal.emitir('/topic/cocina', {
      tipo: 'PRODUCTO_AGOTADO',
      productoId: 1,
      nombre: 'Ceviche mixto',
      en: '2026-12-10T15:00:00Z',
    });
    await render();
    expect(vista.querySelector('[data-testid="cargando-porciones"]')).toBeNull();
    await cargar();

    tiempoReal.resincronizar?.();
    await render();
    await cargar();
  });
});
