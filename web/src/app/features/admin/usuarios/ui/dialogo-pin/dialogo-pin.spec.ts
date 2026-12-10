import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { simularDialogoNativo } from '../../../../../../testing/dialogo-jsdom';
import { sesionDe } from '../../../../../../testing/sesiones';
import { AuthStore } from '../../../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../../../core/http/interceptores';
import { ToastService } from '../../../../../shared/ui/toast/toast.service';
import { rutaUsuario, type UsuarioItem } from '../../data-access/usuarios';
import { DialogoPin } from './dialogo-pin';

const USUARIO_BASE: UsuarioItem = {
  id: 5,
  nombre: 'Diego Quispe',
  username: 'diego',
  rol: 'MOZO',
  activo: true,
};

@Component({
  imports: [DialogoPin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-dialogo-pin [usuario]="usuario()" [(abierto)]="abierto" (guardado)="guardados.push($event)" />`,
})
class Anfitrion {
  readonly usuario = signal<UsuarioItem | null>(USUARIO_BASE);
  readonly abierto = signal(false);
  readonly guardados: UsuarioItem[] = [];
}

describe('DialogoPin (F-21)', () => {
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

  it('envia PATCH /usuarios/{id} con el nuevo PIN oculto de 4 digitos', async () => {
    const exito = vi.spyOn(TestBed.inject(ToastService), 'exito');
    fixture.componentInstance.abierto.set(true);
    await render();

    expect(boton('Guardar PIN').disabled).toBe(true);
    boton('9').click();
    boton('1').click();
    boton('7').click();
    boton('3').click();
    await render();

    expect(boton('Guardar PIN').disabled).toBe(false);
    boton('Guardar PIN').click();
    await render();

    const req = http.expectOne(rutaUsuario(5));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ pin: '9173' });

    req.flush({ ...USUARIO_BASE });
    await render();

    expect(exito).toHaveBeenCalledWith('PIN de Diego Quispe actualizado');
    expect(fixture.componentInstance.abierto()).toBe(false);
    expect(fixture.componentInstance.guardados).toHaveLength(1);
  });
});
