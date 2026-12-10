import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../../testing/sesiones';
import { AuthStore } from '../../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../../core/http/interceptores';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { RUTA_USUARIOS, type UsuarioItem } from '../../data-access/usuarios';
import { DialogoCrearUsuario } from './dialogo-crear-usuario';

@Component({
  imports: [DialogoCrearUsuario],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-dialogo-crear-usuario [(abierto)]="abierto" (creado)="creados.push($event)" />`,
})
class Anfitrion {
  readonly abierto = signal(false);
  readonly creados: UsuarioItem[] = [];
}

describe('DialogoCrearUsuario (F-21)', () => {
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
      (x) => x.textContent?.replace(/\s+/g, ' ').trim() === texto,
    );
    if (!b) {
      throw new Error(`no hay boton ${texto}`);
    }
    return b;
  };

  function escribir(selector: string, valor: string): void {
    const el = vista.querySelector<HTMLInputElement>(selector)!;
    el.value = valor;
    el.dispatchEvent(new Event('input'));
  }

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

  it('crea usuario con nombre, username normalizado, rol y PIN de 4 digitos', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    fixture.componentInstance.abierto.set(true);
    await render();

    expect(boton('Crear usuario').disabled).toBe(true);

    escribir('#usuario-nombre', 'Diego Quispe');
    escribir('#usuario-username', '  Diego.Q ');
    boton('Cocina').click();
    escribir('#usuario-pin', '48ab26');
    await render();

    expect(vista.querySelector<HTMLInputElement>('#usuario-pin')?.value).toBe('4826');
    expect(boton('Crear usuario').disabled).toBe(false);

    boton('Crear usuario').click();
    await render();

    const req = http.expectOne(RUTA_USUARIOS);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      nombre: 'Diego Quispe',
      username: 'diego.q',
      pin: '4826',
      rol: 'COCINA',
    });

    req.flush(
      { id: 12, nombre: 'Diego Quispe', username: 'diego.q', rol: 'COCINA', activo: true },
      { status: 201, statusText: 'Created' },
    );
    await render();

    expect(exito).toHaveBeenCalledWith('Usuario Diego Quispe creado');
    expect(fixture.componentInstance.abierto()).toBe(false);
    expect(fixture.componentInstance.creados).toHaveLength(1);
  });

  it('muestra error 409 USUARIO_DUPLICADO dentro del dialogo sin cerrarlo', async () => {
    fixture.componentInstance.abierto.set(true);
    await render();

    escribir('#usuario-nombre', 'Diego');
    escribir('#usuario-username', 'diego');
    escribir('#usuario-pin', '1234');
    await render();

    boton('Crear usuario').click();
    await render();

    http
      .expectOne(RUTA_USUARIOS)
      .flush({ code: 'USUARIO_DUPLICADO' }, { status: 409, statusText: 'Conflict' });
    await render();

    expect(vista.querySelector('[data-testid="error-crear-usuario"]')?.textContent).toContain(
      'Ya existe un usuario',
    );
    expect(fixture.componentInstance.abierto()).toBe(true);
  });
});
