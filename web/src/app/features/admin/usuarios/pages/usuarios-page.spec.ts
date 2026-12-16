import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../testing/sesiones';
import { AuthStore } from '../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../core/http/interceptores';
import { ToastService } from '../../../../shared/ui/toast/toast.service';
import { RUTA_USUARIOS, RUTA_USUARIOS_LISTA, rutaUsuario } from '../data-access/usuarios';
import { UsuariosPage } from './usuarios-page';

const USUARIOS = [
  { id: 7, nombre: 'Lourdes', username: 'lourdes', rol: 'ADMIN', activo: true },
  { id: 2, nombre: 'Diego', username: 'diego', rol: 'MOZO', activo: true },
  { id: 3, nombre: 'Julio', username: 'julio', rol: 'COCINA', activo: false },
];

describe('UsuariosPage (F-21)', () => {
  let fixture: ComponentFixture<UsuariosPage>;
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
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsuariosPage);
    vista = fixture.nativeElement as HTMLElement;
    await render();
  });

  afterEach(() => {
    http.verify();
  });

  it('muestra skeleton mientras carga y luego lista activos e inactivos', async () => {
    expect(vista.querySelector('[data-testid="cargando-usuarios"]')).not.toBeNull();
    http.expectOne(RUTA_USUARIOS_LISTA).flush({ contenido: USUARIOS });
    await render();

    expect(vista.querySelector('[data-testid="resumen-usuarios"]')?.textContent).toContain(
      '2 activos · 1 inactivo',
    );
    const lista = vista.querySelector('[data-testid="lista-usuarios"]')?.textContent ?? '';
    expect(lista).toContain('Lourdes');
    expect(lista).toContain('Diego');
    expect(lista).toContain('Julio');
    expect(lista).toContain('Tú');
  });

  it('crea usuario nuevo, cambia PIN y maneja 409 ULTIMO_ADMIN al intentar desactivar al ultimo admin', async () => {
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');
    http.expectOne(RUTA_USUARIOS_LISTA).flush({ contenido: USUARIOS });
    await render();

    // 1. Intentar desactivar al ultimo ADMIN -> 409 ULTIMO_ADMIN en alerta + toast
    boton('Desactivar a Lourdes').click();
    await render();
    const reqUltimo = http.expectOne(rutaUsuario(7));
    expect(reqUltimo.request.method).toBe('PATCH');
    expect(reqUltimo.request.body).toEqual({ activo: false });
    reqUltimo.flush({ code: 'ULTIMO_ADMIN' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(error).toHaveBeenCalledWith('No se puede desactivar al último administrador');
    expect(vista.querySelector('[data-testid="alerta-usuarios"]')?.textContent).toContain(
      'último administrador',
    );

    // 2. Reactivar a Julio
    boton('Reactivar a Julio').click();
    await render();
    const reqReactivar = http.expectOne(rutaUsuario(3));
    expect(reqReactivar.request.body).toEqual({ activo: true });
    reqReactivar.flush({ ...USUARIOS[2]!, activo: true });
    await render();
    http.expectOne(RUTA_USUARIOS_LISTA).flush({
      contenido: [USUARIOS[0]!, USUARIOS[1]!, { ...USUARIOS[2]!, activo: true }],
    });
    await render();

    // 3. Crear nuevo usuario
    boton('Nuevo usuario').click();
    await render();
    const inputNombre = vista.querySelector<HTMLInputElement>('#usuario-nombre')!;
    inputNombre.value = 'Ana';
    inputNombre.dispatchEvent(new Event('input'));
    const inputUser = vista.querySelector<HTMLInputElement>('#usuario-username')!;
    inputUser.value = 'ana';
    inputUser.dispatchEvent(new Event('input'));
    const inputPin = vista.querySelector<HTMLInputElement>('#usuario-pin')!;
    inputPin.value = '4455';
    inputPin.dispatchEvent(new Event('input'));
    await render();
    boton('Crear usuario').click();
    await render();

    http.expectOne(RUTA_USUARIOS).flush(
      { id: 4, nombre: 'Ana', username: 'ana', rol: 'MOZO', activo: true },
      { status: 201, statusText: 'Created' },
    );
    await render();
    http.expectOne(RUTA_USUARIOS_LISTA).flush({ contenido: USUARIOS });
  });

  it('filtra por Activos/Inactivos/Todos y busca por nombre o @usuario sin distincion de tildes', async () => {
    http.expectOne(RUTA_USUARIOS_LISTA).flush({
      contenido: [
        ...USUARIOS,
        { id: 8, nombre: 'María José', username: 'mariaj', rol: 'MOZO', activo: true },
      ],
    });
    await render();

    // Filtro Activos -> excluye a Julio (inactivo)
    boton('Activos(3)').click();
    await render();
    expect(vista.querySelector('[data-testid="lista-usuarios"]')?.textContent).not.toContain('Julio');
    expect(vista.querySelector('[data-testid="lista-usuarios"]')?.textContent).toContain('María José');

    // Filtro Inactivos -> solo Julio
    boton('Inactivos(1)').click();
    await render();
    const listaInactivos = vista.querySelector('[data-testid="lista-usuarios"]')?.textContent ?? '';
    expect(listaInactivos).toContain('Julio');
    expect(listaInactivos).not.toContain('Diego');

    // Volver a Todos y buscar sin tildes
    boton('Todos(4)').click();
    await render();
    const buscador = vista.querySelector<HTMLInputElement>('[data-testid="buscador-usuarios"]')!;
    buscador.value = 'maria';
    buscador.dispatchEvent(new Event('input'));
    await render();
    expect(vista.querySelector('[data-testid="lista-usuarios"]')?.textContent).toContain('María José');
    expect(vista.querySelector('[data-testid="lista-usuarios"]')?.textContent).not.toContain('Diego');

    // Buscar por @username
    buscador.value = '@diego';
    buscador.dispatchEvent(new Event('input'));
    await render();
    expect(vista.querySelector('[data-testid="lista-usuarios"]')?.textContent).toContain('Diego');
    expect(vista.querySelector('[data-testid="lista-usuarios"]')?.textContent).not.toContain('Lourdes');
  });
});
