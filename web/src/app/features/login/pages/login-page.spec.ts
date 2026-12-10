import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../app.routes';
import { AuthStore, CLAVE_SESION } from '../../../core/auth/auth.store';
import { INTERCEPTORES } from '../../../core/http/interceptores';
import { CLAVE_ULTIMO_USUARIO } from '../data-access/ultimo-usuario';
// Precarga estatica del componente de la ruta lazy (evita agotar el timeout de beforeAll en paralelo con jsdom).
import './login-page';
import '../../caja/pages/caja-page';

const RESPUESTA_ADMIN = {
  token: 'jwt.real',
  tipo: 'Bearer',
  expiraEn: '2026-12-08T23:00:00Z',
  usuarioId: 1,
  nombre: 'Lourdes',
  rol: 'ADMIN',
};

describe('LoginPage', () => {
  let harness: RouterTestingHarness;
  let backend: HttpTestingController;
  let raiz: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  async function abrir(url = '/login'): Promise<void> {
    harness = await RouterTestingHarness.create(url);
    raiz = harness.routeNativeElement as HTMLElement;
  }

  async function ingresar(usuario: string, pin: string): Promise<void> {
    const campo = raiz.querySelector<HTMLInputElement>('#login-usuario');
    if (campo) {
      campo.value = usuario;
      campo.dispatchEvent(new Event('input'));
      await harness.fixture.whenStable();
    }
    const teclas = [
      ...raiz.querySelectorAll<HTMLButtonElement>('[aria-label="Teclado numérico"] button'),
    ];
    for (const d of pin) {
      teclas.find((b) => b.textContent?.trim() === d)!.click();
    }
    await harness.fixture.whenStable();
  }

  async function responder(cuerpo: object, status = 200, statusText = 'OK'): Promise<void> {
    backend.expectOne('/api/v1/auth/login').flush(cuerpo, { status, statusText });
    await asentar();
  }

  /** La pagina sigue con `await` tras la respuesta (sesion, navegacion): se deja correr y se espera el render. */
  async function asentar(): Promise<void> {
    // Si entro al panel del mozo, el mapa (F-07/F-11, ruta lazy) pide mesas y listos: se responden para asentarlo.
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 5));
      backend.match('/api/v1/mesas').forEach((r) => r.flush([]));
      backend
        .match('/api/v1/cuentas?conPedidoListo=true&size=100')
        .forEach((r) =>
          r.flush({ contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 }),
        );
      backend
        .match((r) => /\/api\/v1\/(insumos|avisos)/.test(r.url))
        .forEach((r) =>
          r.flush({ contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 }),
        );
      backend
        .match('/api/v1/cocina/cola?size=100')
        .forEach((r) =>
          r.flush({ contenido: [], pagina: 0, tamano: 100, totalElementos: 0, totalPaginas: 0 }),
        );
      backend
        .match('/api/v1/cajas/actual')
        .forEach((r) =>
          r.flush({ code: 'CAJA_NO_ABIERTA' }, { status: 404, statusText: 'Not Found' }),
        );
    }
    await harness.fixture.whenStable();
  }

  const alerta = (): string => raiz.querySelector('[role="alert"]')?.textContent?.trim() ?? '';

  it('login correcto: envia usuario normalizado y PIN, guarda la sesion, recuerda al usuario y va a su panel', async () => {
    await abrir();
    await ingresar('  Mama ', '0000');

    const req = backend.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ username: 'mama', pin: '0000' });
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush(RESPUESTA_ADMIN);
    await asentar();

    expect(TestBed.inject(Router).url).toBe('/caja');
    expect(TestBed.inject(AuthStore).rol()).toBe('ADMIN');
    expect(JSON.parse(localStorage.getItem(CLAVE_SESION)!)).not.toHaveProperty('tipo');
    expect(JSON.parse(localStorage.getItem(CLAVE_ULTIMO_USUARIO)!)).toEqual({
      username: 'mama',
      nombre: 'Lourdes',
      rol: 'ADMIN',
    });
  });

  it('vuelve a la ruta que pidio si su rol puede abrirla', async () => {
    await abrir('/login?volver=%2Fmozo');
    await ingresar('mama', '0000');
    await responder(RESPUESTA_ADMIN);

    expect(TestBed.inject(Router).url).toBe('/mozo');
  });

  it('401: "Usuario o PIN incorrecto", borra el PIN y no navega', async () => {
    await abrir();
    await ingresar('mama', '9999');
    await responder({ code: 'CREDENCIALES_INVALIDAS' }, 401, 'Unauthorized');

    expect(alerta()).toBe('Usuario o PIN incorrecto');
    expect(raiz.querySelectorAll('app-indicador-pin [data-lleno]')).toHaveLength(0);
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(TestBed.inject(AuthStore).autenticado()).toBe(false);
  });

  it('423 USUARIO_BLOQUEADO: muestra los minutos que faltan', async () => {
    await abrir();
    await ingresar('mama', '9999');
    await responder(
      {
        code: 'USUARIO_BLOQUEADO',
        detail: 'Usuario bloqueado por intentos fallidos. Intenta de nuevo en 4 minutos',
      },
      423,
      'Locked',
    );

    expect(alerta()).toBe('Usuario bloqueado por intentos fallidos. Intenta de nuevo en 4 minutos');
  });

  it('503 o sin red: mantiene el PIN y "Entrar" reintenta', async () => {
    await abrir();
    await ingresar('mama', '0000');
    await responder({ code: 'SERVICIO_NO_DISPONIBLE' }, 503, 'Service Unavailable');

    expect(alerta()).toContain('El sistema no responde');
    expect(raiz.querySelectorAll('app-indicador-pin [data-lleno]')).toHaveLength(4);

    [...raiz.querySelectorAll<HTMLButtonElement>('button')]
      .find((b) => b.textContent?.trim() === 'Entrar')!
      .click();
    await responder(RESPUESTA_ADMIN);

    expect(TestBed.inject(Router).url).toBe('/caja');
  });

  it('con usuario recordado solo pide el PIN', async () => {
    localStorage.setItem(
      CLAVE_ULTIMO_USUARIO,
      JSON.stringify({ username: 'julio', nombre: 'Julio', rol: 'COCINA' }),
    );
    await abrir();

    expect(raiz.querySelector('#login-usuario')).toBeNull();
    await ingresar('', '1111');
    const req = backend.expectOne('/api/v1/auth/login');
    expect(req.request.body).toEqual({ username: 'julio', pin: '1111' });
    req.flush({ ...RESPUESTA_ADMIN, nombre: 'Julio', rol: 'COCINA' });
    await asentar();

    expect(TestBed.inject(Router).url).toBe('/cocina');
  });
});
