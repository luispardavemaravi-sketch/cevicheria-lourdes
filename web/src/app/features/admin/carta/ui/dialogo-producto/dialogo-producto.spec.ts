import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../../testing/sesiones';
import { AuthStore } from '../../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../../core/http/interceptores';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { RUTA_PRODUCTOS, rutaProducto, type ProductoCarta } from '../../data-access/carta';
import { DialogoProducto } from './dialogo-producto';

describe('DialogoProducto (F-19)', () => {
  let fixture: ComponentFixture<DialogoProducto>;
  let http: HttpTestingController;
  let vista: HTMLElement;

  beforeAll(simularDialogoNativo);

  async function render(): Promise<void> {
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    TestBed.tick();
  }

  function escribir(selector: string, valor: string): void {
    const input = vista.querySelector(selector) as HTMLInputElement;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
  }

  const boton = (texto: string): HTMLButtonElement => {
    const b = [...vista.querySelectorAll('button')].find((x) =>
      (x.textContent ?? '').replace(/\s+/g, ' ').trim().includes(texto),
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
    fixture = TestBed.createComponent(DialogoProducto);
    vista = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('abierto', true);
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('crea un PLATO con precio > 0, acompanamientos y maneja 409 PRODUCTO_DUPLICADO sin cerrar', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    escribir('#producto-nombre', 'Ceviche mixto');
    escribir('#producto-precio', '0');
    await render();
    expect(vista.querySelector('[data-testid="aviso-precio-invalido"]')).not.toBeNull();
    expect(boton('Crear producto').disabled).toBe(true);

    escribir('#producto-precio', '32.50');
    escribir('#nuevo-acompanamiento', 'Camote');
    await render();
    boton('Agregar').click();
    await render();

    // 1. Primero rechaza con 409 PRODUCTO_DUPLICADO: muestra error en el dialogo y conserva datos.
    boton('Crear producto').click();
    await render();
    const req409 = http.expectOne(RUTA_PRODUCTOS);
    expect(req409.request.method).toBe('POST');
    expect(req409.request.body).toEqual({
      nombre: 'Ceviche mixto',
      categoria: 'PLATO',
      precio: 32.5,
      requiereCocina: true,
      acompanamientos: ['Camote'],
    });
    req409.flush({ code: 'PRODUCTO_DUPLICADO' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(vista.querySelector('[data-testid="error-producto"]')?.textContent).toContain(
      'Ya existe un producto con ese nombre',
    );
    expect(fixture.componentInstance.abierto()).toBe(true);

    // 2. Corrige el nombre y guarda con exito (201).
    escribir('#producto-nombre', 'Ceviche especial');
    await render();
    boton('Crear producto').click();
    await render();
    const req201 = http.expectOne(RUTA_PRODUCTOS);
    req201.flush(
      {
        id: 15,
        nombre: 'Ceviche especial',
        categoria: 'PLATO',
        precio: 32.5,
        requiereCocina: true,
        disponible: true,
        activo: true,
        presentaciones: [],
        acompanamientos: [{ id: 1, nombre: 'Camote' }],
      },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(exito).toHaveBeenCalledWith('Ceviche especial: agregado a la carta');
    expect(fixture.componentInstance.abierto()).toBe(false);
  });

  it('crea una BEBIDA con presentaciones (sin precio raiz y requiereCocina=false por defecto)', async () => {
    boton('Bebida').click();
    await render();

    const checkCocina = vista.querySelector('#producto-requiere-cocina') as HTMLInputElement;
    expect(checkCocina.checked).toBe(false);

    escribir('#producto-nombre', 'Chicha de jora');
    const inputsPres = [...vista.querySelectorAll('[data-testid="seccion-presentaciones"] input')];
    (inputsPres[0] as HTMLInputElement).value = 'Vaso';
    inputsPres[0]!.dispatchEvent(new Event('input'));
    (inputsPres[1] as HTMLInputElement).value = '7.00';
    inputsPres[1]!.dispatchEvent(new Event('input'));

    boton('Agregar tamaño').click();
    await render();
    const inputs2 = [...vista.querySelectorAll('[data-testid="seccion-presentaciones"] input')];
    (inputs2[2] as HTMLInputElement).value = 'Jarra 1 L';
    inputs2[2]!.dispatchEvent(new Event('input'));
    (inputs2[3] as HTMLInputElement).value = '16.00';
    inputs2[3]!.dispatchEvent(new Event('input'));
    await render();

    boton('Crear producto').click();
    await render();
    const req = http.expectOne(RUTA_PRODUCTOS);
    expect(req.request.body).toEqual({
      nombre: 'Chicha de jora',
      categoria: 'BEBIDA',
      requiereCocina: false,
      presentaciones: [
        { nombre: 'Vaso', precio: 7 },
        { nombre: 'Jarra 1 L', precio: 16 },
      ],
    });
    req.flush(
      {
        id: 22,
        nombre: 'Chicha de jora',
        categoria: 'BEBIDA',
        requiereCocina: false,
        disponible: true,
        activo: true,
        presentaciones: [
          { id: 1, nombre: 'Vaso', precio: 7 },
          { id: 2, nombre: 'Jarra 1 L', precio: 16 },
        ],
        acompanamientos: [],
      },
      { status: 201, statusText: 'Created' },
    );
    await render();
    expect(fixture.componentInstance.abierto()).toBe(false);
  });

  it('edita un producto existente con PUT fijando su categoria y conservando activo', async () => {
    const existente: ProductoCarta = {
      id: 8,
      nombre: 'Arroz con mariscos',
      categoria: 'PLATO',
      precio: 28,
      requiereCocina: true,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [{ id: 3, nombre: 'Sarsa criolla' }],
    };
    fixture.componentRef.setInput('abierto', false);
    await render();
    fixture.componentRef.setInput('producto', existente);
    fixture.componentRef.setInput('abierto', true);
    await render();

    expect(vista.querySelector('[data-testid="categoria-fija"]')?.textContent).toContain('Plato');
    escribir('#producto-precio', '30.00');
    await render();

    boton('Guardar cambios').click();
    await render();
    const req = http.expectOne(rutaProducto(8));
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      nombre: 'Arroz con mariscos',
      categoria: 'PLATO',
      precio: 30,
      requiereCocina: true,
      activo: true,
      acompanamientos: ['Sarsa criolla'],
    });
    req.flush({ ...existente, precio: 30 });
    await render();
    expect(fixture.componentInstance.abierto()).toBe(false);
  });
});
