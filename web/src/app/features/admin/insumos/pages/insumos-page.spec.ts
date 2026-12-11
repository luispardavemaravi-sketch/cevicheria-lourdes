import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { sesionDe } from '../../../../../testing/sesiones';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { RUTA_INSUMOS_ADMIN, RUTA_INSUMOS_GUARDAR } from '../data-access/insumos-admin';
import { InsumosPage } from './insumos-page';

const INSUMOS_SERVIDOR = [
  { id: 1, nombre: 'Ceviche', orden: 1, activo: true },
  { id: 2, nombre: 'Cancha', orden: 2, activo: true },
  { id: 3, nombre: 'Limón', orden: 3, activo: false },
];

describe('InsumosPage (F-20)', () => {
  let fixture: ComponentFixture<InsumosPage>;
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

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors(INTERCEPTORES)), provideHttpClientTesting()],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InsumosPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('muestra skeleton mientras carga y luego lista activos e inactivos en orden', async () => {
    expect(vista.querySelector('[data-testid="cargando-insumos"]')).not.toBeNull();
    http.expectOne(RUTA_INSUMOS_ADMIN).flush({ contenido: INSUMOS_SERVIDOR });
    await render();

    expect(vista.querySelector('[data-testid="resumen-insumos"]')?.textContent).toContain(
      '2 activos en cuadrícula · 1 inactivo',
    );
    expect(boton('Guardar cambios').disabled).toBe(true);
    const valores = [
      ...vista.querySelectorAll('[data-testid="lista-insumos-admin"] input'),
    ].map((el) => (el as HTMLInputElement).value);
    expect(valores).toEqual(['Ceviche', 'Cancha', 'Limón']);
  });

  it('crea, renombra, reordena, desactiva/reactiva y envia PUT /insumos con la lista completa', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    http.expectOne(RUTA_INSUMOS_ADMIN).flush({ contenido: INSUMOS_SERVIDOR });
    await render();

    // 1. Agregar nuevo insumo
    const inputNuevo = vista.querySelector('[data-testid="input-nuevo-insumo"]') as HTMLInputElement;
    inputNuevo.value = 'Ají limo';
    inputNuevo.dispatchEvent(new Event('input'));
    await render();
    boton('Agregar a la lista').click();
    await render();

    // 2. Subir Cancha a la posicion #1, desactivar Ceviche y reactivar Limon
    boton('Subir Cancha').click();
    boton('Desactivar Ceviche').click();
    boton('Activar Limón').click();
    await render();

    // 3. Renombrar Cancha -> Cancha serrana
    const inputs = [
      ...vista.querySelectorAll('[data-testid="lista-insumos-admin"] input'),
    ] as HTMLInputElement[];
    inputs[0]!.value = 'Cancha serrana';
    inputs[0]!.dispatchEvent(new Event('input'));
    await render();

    expect(boton('Guardar cambios').disabled).toBe(false);
    boton('Guardar cambios').click();
    await render();

    const req = http.expectOne(RUTA_INSUMOS_GUARDAR);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual([
      { id: 2, nombre: 'Cancha serrana', activo: true },
      { id: 1, nombre: 'Ceviche', activo: false },
      { id: 3, nombre: 'Limón', activo: true },
      { nombre: 'Ají limo', activo: true },
    ]);
    req.flush([
      { id: 2, nombre: 'Cancha serrana', orden: 1, activo: true },
      { id: 1, nombre: 'Ceviche', orden: 2, activo: false },
      { id: 3, nombre: 'Limón', orden: 3, activo: true },
      { id: 10, nombre: 'Ají limo', orden: 4, activo: true },
    ]);
    await render();

    expect(exito).toHaveBeenCalledWith('Lista de insumos actualizada');
    expect(boton('Guardar cambios').disabled).toBe(true);
    expect(vista.querySelector('[data-testid="resumen-insumos"]')?.textContent).toContain(
      '3 activos en cuadrícula · 1 inactivo',
    );
  });

  it('bloquea nombres duplicados, permite Descartar cambios y maneja error 409 / 500', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    http
      .expectOne(RUTA_INSUMOS_ADMIN)
      .flush({ code: 'ERROR_INTERNO' }, { status: 500, statusText: 'Server Error' });
    await render();
    expect(vista.textContent).toContain('Ocurrió un error inesperado');

    boton('Reintentar').click();
    await render();
    http.expectOne(RUTA_INSUMOS_ADMIN).flush({ contenido: INSUMOS_SERVIDOR });
    await render();

    // Duplicado en cliente bloquea Guardar cambios
    const inputs = [
      ...vista.querySelectorAll('[data-testid="lista-insumos-admin"] input'),
    ] as HTMLInputElement[];
    inputs[1]!.value = 'ceviche';
    inputs[1]!.dispatchEvent(new Event('input'));
    await render();
    expect(vista.querySelector('[data-testid="aviso-duplicados"]')).not.toBeNull();
    expect(boton('Guardar cambios').disabled).toBe(true);

    // Descartar restaura el estado del servidor
    boton('Descartar').click();
    await render();
    expect(vista.querySelector('[data-testid="aviso-duplicados"]')).toBeNull();

    // Cambio valido rechazado con 409 INSUMO_DUPLICADO por carrera en servidor
    boton('Subir Cancha').click();
    await render();
    boton('Guardar cambios').click();
    await render();
    http
      .expectOne(RUTA_INSUMOS_GUARDAR)
      .flush({ code: 'INSUMO_DUPLICADO' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('Hay insumos con el mismo nombre');
    expect(vista.querySelector('[data-testid="alerta-insumos"]')?.textContent).toContain(
      'mismo nombre',
    );
  });
});
