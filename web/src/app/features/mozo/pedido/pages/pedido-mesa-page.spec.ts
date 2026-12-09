import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { simularDialogoNativo } from '../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../testing/sesiones';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { cuerpoPedidoMesa } from '../data-access/pedido';
import { PedidoMesaPage } from './pedido-mesa-page';

const CARTA = {
  contenido: [
    {
      id: 1,
      nombre: 'Ceviche de pescado',
      categoria: 'PLATO',
      precio: 25,
      requiereCocina: true,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [
        { id: 7, nombre: 'Camote' },
        { id: 8, nombre: 'Cebolla' },
      ],
    },
    {
      id: 2,
      nombre: 'Chicharrón de pota',
      categoria: 'PLATO',
      precio: 20,
      requiereCocina: true,
      disponible: false,
      activo: true,
      presentaciones: [],
      acompanamientos: [],
    },
    {
      id: 3,
      nombre: 'Chicha morada',
      categoria: 'BEBIDA',
      requiereCocina: false,
      disponible: true,
      activo: true,
      presentaciones: [
        { id: 31, nombre: 'Vaso', precio: 3 },
        { id: 32, nombre: 'Jarra', precio: 10 },
      ],
      acompanamientos: [],
    },
    { id: 4, nombre: 'Táper', categoria: 'TAPER', precio: 1, disponible: true, activo: true },
  ],
  pagina: 0,
  tamano: 100,
  totalElementos: 4,
  totalPaginas: 1,
};

const REGISTRADO = {
  cuentaId: 40,
  tipoCuenta: 'MESA',
  mesa: 3,
  estadoCuenta: 'ABIERTA',
  totalCuenta: 53,
  pedido: { id: 90, estado: 'PENDIENTE', items: [] },
};

describe('PedidoMesaPage (F-08)', () => {
  let fixture: ComponentFixture<PedidoMesaPage>;
  let http: HttpTestingController;
  let vista: HTMLElement;

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  const boton = (texto: string | RegExp): HTMLButtonElement => {
    const b = [...vista.querySelectorAll('button')].find((x) =>
      typeof texto === 'string'
        ? (x.textContent ?? '').replace(/\s+/g, ' ').includes(texto)
        : texto.test(x.textContent ?? ''),
    );
    if (!b) {
      throw new Error(`no hay boton ${texto}`);
    }
    return b;
  };

  async function cargarCarta(): Promise<void> {
    http.expectOne('/api/v1/productos?size=100').flush(CARTA);
    await render();
  }

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('MOZO'));
    // El mapa no esta en estas rutas: solo importa a donde vuelve.
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PedidoMesaPage);
    fixture.componentRef.setInput('numero', '3');
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  beforeAll(simularDialogoNativo);
  afterEach(() => http.verify());

  it('mientras carga la carta muestra el esqueleto', () => {
    expect(vista.querySelector('[aria-busy="true"]')?.textContent).toContain('Cargando la carta');
    http.expectOne('/api/v1/productos?size=100');
  });

  it('muestra platos y bebidas con el precio del backend; el agotado no se toca y el taper no sale', async () => {
    await cargarCarta();

    expect(vista.querySelector('h1')?.textContent).toContain('Mesa 3');
    expect(boton('Ceviche de pescado').textContent).toMatch(/S\/\s?25\.00/);
    expect(boton('Chicharrón de pota').disabled).toBe(true);
    expect(boton('Chicharrón de pota').textContent).toContain('Agotado');
    expect(boton('Chicha morada').textContent).toMatch(/desde S\/\s?3\.00/);
    expect(vista.textContent).not.toContain('Táper');
  });

  it('error por codigo con Reintentar', async () => {
    http
      .expectOne('/api/v1/productos?size=100')
      .flush({ code: 'RECURSO_NO_ENCONTRADO' }, { status: 404, statusText: 'Not Found' });
    await render();

    expect(vista.querySelector('[role="alert"]')).not.toBeNull();
    boton('Reintentar').click();
    await render();
    await cargarCarta();
  });

  it('cada toque suma una unidad; la bebida pide su tamano; sin productos no se envia', async () => {
    await cargarCarta();
    expect(boton('Enviar pedido').disabled).toBe(true);

    boton('Ceviche de pescado').click();
    boton('Ceviche de pescado').click();
    boton('Chicha morada').click();
    await render();
    boton(/Jarra/).click();
    await render();

    const lineas = vista.querySelector('[data-testid="lineas-pedido"]')?.textContent ?? '';
    expect(lineas).toContain('Ceviche de pescado');
    expect(lineas).toContain('Chicha morada Jarra');
    expect(boton('Ceviche de pescado').textContent).toContain('2');
    expect(vista.textContent).toContain('3 productos');
    expect(boton('Enviar pedido').disabled).toBe(false);
  });

  it('Enviar: POST /pedidos/mesa con Idempotency-Key, toast con el total del backend y vuelta al mapa', async () => {
    const navegar = vi.mocked(TestBed.inject(Router).navigateByUrl);
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    await cargarCarta();
    boton('Ceviche de pescado').click();
    await render();

    boton('Enviar pedido').click();
    await render();
    const req = http.expectOne('/api/v1/pedidos/mesa');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ mesa: 3, items: [{ productoId: 1, cantidad: 1 }] });
    expect(req.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    req.flush(REGISTRADO, { status: 201, statusText: 'Created' });
    await render();

    expect(exito.mock.calls[0]?.[0]).toMatch(
      /Mesa 3: pedido enviado a cocina\. Total S\/\s?53\.00/,
    );
    expect(navegar).toHaveBeenCalledWith('/mozo');
  });

  it('con cuenta (HU-10): POST /cuentas/{id}/pedidos solo con items y vuelve a la cuenta', async () => {
    const navegar = vi.mocked(TestBed.inject(Router).navigateByUrl);
    fixture.componentRef.setInput('cuentaId', '40');
    await cargarCarta();
    expect(vista.querySelector('h1')?.textContent).toContain('agregar');
    expect(vista.querySelector('a')?.getAttribute('href')).toBe('/mozo/cuenta/40');
    boton('Ceviche de pescado').click();
    await render();

    boton('Enviar pedido').click();
    await render();
    const req = http.expectOne('/api/v1/cuentas/40/pedidos');
    expect(req.request.body).toEqual({ items: [{ productoId: 1, cantidad: 1 }] });
    expect(req.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    req.flush(REGISTRADO, { status: 201, statusText: 'Created' });
    await render();

    expect(navegar).toHaveBeenCalledWith('/mozo/cuenta/40');
  });

  it('para llevar (HU-08): exige el nombre, envia cliente + items y avisa que se cobra antes de cocinar', async () => {
    const navegar = vi.mocked(TestBed.inject(Router).navigateByUrl);
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    fixture.componentRef.setInput('numero', undefined);
    fixture.componentRef.setInput('paraLlevar', true);
    await cargarCarta();
    expect(vista.querySelector('h1')?.textContent).toContain('Para llevar');
    boton('Ceviche de pescado').click();
    await render();
    expect(boton('Registrar pedido').disabled).toBe(true);
    expect(vista.textContent).toContain('Escribe el nombre del cliente');

    const nombre = vista.querySelector<HTMLInputElement>('input[type="text"]')!;
    nombre.value = '  Rosa ';
    nombre.dispatchEvent(new Event('input'));
    await render();
    boton('Registrar pedido').click();
    await render();
    const req = http.expectOne('/api/v1/pedidos/para-llevar');
    expect(req.request.body).toEqual({ cliente: 'Rosa', items: [{ productoId: 1, cantidad: 1 }] });
    expect(req.request.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    req.flush(
      { ...REGISTRADO, tipoCuenta: 'PARA_LLEVAR', mesa: null, cliente: 'Rosa', totalCuenta: 25 },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(exito.mock.calls[0]?.[0]).toMatch(
      /Para llevar de Rosa: total S\/\s?25\.00\. Se cocina cuando se pague en caja\./,
    );
    expect(navegar).toHaveBeenCalledWith('/mozo');
  });

  it('409 MESA_OCUPADA: avisa, conserva el pedido y reintenta con la misma clave', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    await cargarCarta();
    boton('Ceviche de pescado').click();
    await render();

    boton('Enviar pedido').click();
    await render();
    const primera = http.expectOne('/api/v1/pedidos/mesa');
    const clave = primera.request.headers.get('Idempotency-Key');
    primera.flush({ code: 'MESA_OCUPADA' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('Esa mesa ya tiene una cuenta abierta');
    expect(vista.querySelector('[data-testid="lineas-pedido"]')).not.toBeNull();
    boton('Enviar pedido').click();
    await render();
    const segunda = http.expectOne('/api/v1/pedidos/mesa');
    expect(segunda.request.headers.get('Idempotency-Key')).toBe(clave);
    segunda.flush({ code: 'MESA_OCUPADA' }, { status: 409, statusText: 'Conflict' });
    await render();
  });

  it('Ajustar quita acompanamientos y agrega una nota (HU-09) sin tocar el precio', async () => {
    await cargarCarta();
    boton('Ceviche de pescado').click();
    await render();
    boton(/Ajustar/).click();
    await render();

    const camote = [...vista.querySelectorAll('label')].find((l) =>
      l.textContent?.includes('Camote'),
    );
    (camote?.querySelector('input') as HTMLInputElement).click();
    const nota = vista.querySelector('textarea') as HTMLTextAreaElement;
    nota.value = 'bien picante';
    nota.dispatchEvent(new Event('input'));
    boton('Listo').click();
    await render();

    expect(vista.querySelector('[data-testid="lineas-pedido"]')?.textContent).toContain(
      'Sin camote · bien picante',
    );
    boton('Enviar pedido').click();
    await render();
    const req = http.expectOne('/api/v1/pedidos/mesa');
    expect(req.request.body).toEqual({
      mesa: 3,
      items: [{ productoId: 1, cantidad: 1, nota: 'bien picante', sinAcompanamientos: [7] }],
    });
    req.flush(REGISTRADO, { status: 201, statusText: 'Created' });
    await render();
  });
});

describe('cuerpoPedidoMesa', () => {
  it('omite lo vacio y lleva la presentacion de la bebida', () => {
    expect(
      cuerpoPedidoMesa(5, [
        {
          clave: '3:31',
          productoId: 3,
          presentacionId: 31,
          descripcion: 'Chicha Vaso',
          cantidad: 2,
          nota: '',
          sin: [],
        },
      ]),
    ).toEqual({ mesa: 5, items: [{ productoId: 3, presentacionId: 31, cantidad: 2 }] });
  });
});
