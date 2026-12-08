import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { sesionDe } from '../../../testing/sesiones';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from '../auth/auth.store';
import { AccionIdempotente, conAccion, ENCABEZADO_IDEMPOTENCIA } from './idempotencia.interceptor';
import { INTERCEPTORES } from './interceptores';
import { esperaMs, MAXIMO_REINTENTOS } from './reintento.interceptor';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function noDisponible(retryAfter?: string): {
  status: number;
  statusText: string;
  headers?: Record<string, string>;
} {
  return {
    status: 503,
    statusText: 'Service Unavailable',
    headers: retryAfter ? { 'Retry-After': retryAfter } : undefined,
  };
}

const PROBLEMA_503 = { code: 'SERVICIO_NO_DISPONIBLE' };

describe('interceptores HTTP', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthStore;
  let toast: ToastService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors(INTERCEPTORES)),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthStore);
    toast = TestBed.inject(ToastService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
    localStorage.clear();
  });

  describe('JWT', () => {
    it('pone Authorization: Bearer en las peticiones a la API', () => {
      auth.iniciar(sesionDe('MOZO'));

      http.get('/api/v1/mesas').subscribe();

      expect(backend.expectOne('/api/v1/mesas').request.headers.get('Authorization')).toBe(
        'Bearer jwt.mozo',
      );
    });

    it('no lo pone sin sesion, en el login, fuera de /api ni a otro host', () => {
      http.get('/api/v1/productos').subscribe();
      expect(backend.expectOne('/api/v1/productos').request.headers.has('Authorization')).toBe(
        false,
      );

      auth.iniciar(sesionDe('MOZO'));
      http.post('/api/v1/auth/login', {}).subscribe();
      http.get('/config.json').subscribe();
      http.get('http://otro-host.pe/api/v1/mesas').subscribe();

      for (const url of [
        '/api/v1/auth/login',
        '/config.json',
        'http://otro-host.pe/api/v1/mesas',
      ]) {
        expect(backend.expectOne(url).request.headers.has('Authorization'), url).toBe(false);
      }
    });
  });

  describe('401 y 403', () => {
    it('401 limpia la sesion, avisa y va al login', async () => {
      auth.iniciar(sesionDe('COCINA'));
      const navegar = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      let recibido: unknown;

      http.get('/api/v1/cocina/cola').subscribe({ error: (e: unknown) => (recibido = e) });
      backend
        .expectOne('/api/v1/cocina/cola')
        .flush({ code: 'NO_AUTENTICADO' }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.autenticado()).toBe(false);
      expect(localStorage.getItem('cl.sesion')).toBeNull();
      expect(navegar).toHaveBeenCalledWith('/login');
      expect(toast.toasts().map((t) => t.mensaje)).toEqual([
        'Tu sesión terminó. Vuelve a ingresar',
      ]);
      expect((recibido as HttpErrorResponse).status).toBe(401);
    });

    it('el 401 del login (PIN incorrecto) no cierra nada ni navega: lo muestra la pantalla', () => {
      const navegar = vi.spyOn(router, 'navigateByUrl');
      let recibido: unknown;

      http
        .post('/api/v1/auth/login', { username: 'mama', pin: '0000' })
        .subscribe({ error: (e: unknown) => (recibido = e) });
      backend
        .expectOne('/api/v1/auth/login')
        .flush({ code: 'CREDENCIALES_INVALIDAS' }, { status: 401, statusText: 'Unauthorized' });

      expect(navegar).not.toHaveBeenCalled();
      expect(toast.toasts()).toEqual([]);
      expect((recibido as HttpErrorResponse).status).toBe(401);
    });

    it('varios 401 a la vez avisan una sola vez', () => {
      auth.iniciar(sesionDe('MOZO'));
      vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      http.get('/api/v1/mesas').subscribe({ error: () => undefined });
      http.get('/api/v1/avisos').subscribe({ error: () => undefined });
      for (const url of ['/api/v1/mesas', '/api/v1/avisos']) {
        backend.expectOne(url).flush(null, { status: 401, statusText: 'Unauthorized' });
      }

      expect(toast.toasts()).toHaveLength(1);
    });

    it('403 muestra un toast y NO cierra la sesion', () => {
      auth.iniciar(sesionDe('MOZO'));

      http.get('/api/v1/insumos?incluirInactivos=true').subscribe({ error: () => undefined });
      backend
        .expectOne('/api/v1/insumos?incluirInactivos=true')
        .flush({ code: 'ACCESO_DENEGADO' }, { status: 403, statusText: 'Forbidden' });

      expect(auth.autenticado()).toBe(true);
      expect(toast.toasts()).toEqual([
        expect.objectContaining({
          tipo: 'error',
          mensaje: 'Tu rol no tiene permiso para esta operación',
        }),
      ]);
    });
  });

  describe('503 con reintento', () => {
    beforeEach(() => vi.useFakeTimers());

    it('reintenta un GET con backoff (1 s, 2 s) y entrega la respuesta sin cerrar sesion', () => {
      auth.iniciar(sesionDe('MOZO'));
      let mesas: unknown;
      http.get('/api/v1/mesas').subscribe((r) => (mesas = r));

      backend.expectOne('/api/v1/mesas').flush(PROBLEMA_503, noDisponible());
      vi.advanceTimersByTime(999);
      backend.expectNone('/api/v1/mesas');
      vi.advanceTimersByTime(1);
      backend.expectOne('/api/v1/mesas').flush(PROBLEMA_503, noDisponible());
      vi.advanceTimersByTime(2_000);
      backend.expectOne('/api/v1/mesas').flush([{ numero: 1 }]);

      expect(mesas).toEqual([{ numero: 1 }]);
      expect(auth.autenticado()).toBe(true);
      expect(toast.toasts()).toEqual([]);
    });

    it('respeta Retry-After en segundos', () => {
      http.get('/api/v1/mesas').subscribe();

      backend.expectOne('/api/v1/mesas').flush(PROBLEMA_503, noDisponible('5'));
      vi.advanceTimersByTime(4_999);
      backend.expectNone('/api/v1/mesas');
      vi.advanceTimersByTime(1);
      backend.expectOne('/api/v1/mesas').flush([]);
    });

    it(`se rinde tras ${MAXIMO_REINTENTOS} reintentos y entrega el 503`, () => {
      let recibido: unknown;
      http.get('/api/v1/mesas').subscribe({ error: (e: unknown) => (recibido = e) });

      for (let i = 0; i <= MAXIMO_REINTENTOS; i++) {
        backend.expectOne('/api/v1/mesas').flush(PROBLEMA_503, noDisponible('1'));
        vi.advanceTimersByTime(1_000);
      }

      backend.expectNone('/api/v1/mesas');
      expect((recibido as HttpErrorResponse).status).toBe(503);
    });

    it('no reintenta otros errores', () => {
      let recibido: unknown;
      http.get('/api/v1/mesas').subscribe({ error: (e: unknown) => (recibido = e) });

      backend.expectOne('/api/v1/mesas').flush({}, { status: 500, statusText: 'Error' });
      vi.advanceTimersByTime(60_000);

      backend.expectNone('/api/v1/mesas');
      expect((recibido as HttpErrorResponse).status).toBe(500);
    });

    it('un POST sin Idempotency-Key ni un PATCH se reintentan solos', () => {
      let errores = 0;
      http.post('/api/v1/cajas/apertura', {}).subscribe({ error: () => errores++ });
      http.patch('/api/v1/pedidos/5/estado', {}).subscribe({ error: () => errores++ });

      backend.expectOne('/api/v1/cajas/apertura').flush(PROBLEMA_503, noDisponible('1'));
      backend.expectOne('/api/v1/pedidos/5/estado').flush(PROBLEMA_503, noDisponible('1'));
      vi.advanceTimersByTime(60_000);

      backend.expectNone('/api/v1/cajas/apertura');
      backend.expectNone('/api/v1/pedidos/5/estado');
      expect(errores).toBe(2);
    });

    it('un POST idempotente se reintenta con la MISMA Idempotency-Key', () => {
      const cuerpo = { mesa: 4, items: [{ productoId: 1, cantidad: 2 }] };
      http.post('/api/v1/pedidos/mesa', cuerpo).subscribe();

      const primero = backend.expectOne('/api/v1/pedidos/mesa');
      const clave = primero.request.headers.get(ENCABEZADO_IDEMPOTENCIA);
      primero.flush(PROBLEMA_503, noDisponible('1'));
      vi.advanceTimersByTime(1_000);
      const segundo = backend.expectOne('/api/v1/pedidos/mesa');

      expect(clave).toMatch(UUID_V4);
      expect(segundo.request.headers.get(ENCABEZADO_IDEMPOTENCIA)).toBe(clave);
      segundo.flush({ id: 1 }, { status: 201, statusText: 'Created' });
    });
  });

  describe('Idempotency-Key', () => {
    it('solo en los POST de RutasIdempotentes', () => {
      http.post('/api/v1/cuentas/12/pagos', {}).subscribe();
      http.post('/api/v1/gastos', {}).subscribe();
      http.post('/api/v1/cajas/apertura', {}).subscribe();
      http.post('/api/v1/cuentas/12/anulacion', {}).subscribe();
      http.get('/api/v1/cuentas/12/pagos').subscribe();

      const pagos = backend.expectOne({ method: 'POST', url: '/api/v1/cuentas/12/pagos' });
      expect(pagos.request.headers.get(ENCABEZADO_IDEMPOTENCIA)).toMatch(UUID_V4);
      expect(backend.expectOne('/api/v1/gastos').request.headers.has(ENCABEZADO_IDEMPOTENCIA)).toBe(
        true,
      );
      for (const url of ['/api/v1/cajas/apertura', '/api/v1/cuentas/12/anulacion']) {
        expect(backend.expectOne(url).request.headers.has(ENCABEZADO_IDEMPOTENCIA), url).toBe(
          false,
        );
      }
      const get = backend.expectOne({ method: 'GET', url: '/api/v1/cuentas/12/pagos' });
      expect(get.request.headers.has(ENCABEZADO_IDEMPOTENCIA)).toBe(false);
    });

    it('sin accion, cada peticion lleva una clave nueva', () => {
      http.post('/api/v1/cuentas/3/taper', {}).subscribe();
      http.post('/api/v1/cuentas/3/taper', {}).subscribe();

      const [a, b] = backend.match('/api/v1/cuentas/3/taper');
      expect(a?.request.headers.get(ENCABEZADO_IDEMPOTENCIA)).not.toBe(
        b?.request.headers.get(ENCABEZADO_IDEMPOTENCIA),
      );
    });

    it('la misma accion reusa la clave en un reintento manual y la cambia si cambia el cuerpo', () => {
      const cobro = new AccionIdempotente();
      const enviar = (cuerpo: object): string | null => {
        http.post('/api/v1/cuentas/9/pagos', cuerpo, { context: conAccion(cobro) }).subscribe({
          error: () => undefined,
        });
        const req = backend.expectOne('/api/v1/cuentas/9/pagos');
        req.flush(null, { status: 0, statusText: 'Unknown Error' });
        return req.request.headers.get(ENCABEZADO_IDEMPOTENCIA);
      };

      const primera = enviar({ metodo: 'EFECTIVO', recibido: '50.00' });
      const reintento = enviar({ metodo: 'EFECTIVO', recibido: '50.00' });
      const otroMonto = enviar({ metodo: 'EFECTIVO', recibido: '100.00' });

      expect(reintento).toBe(primera);
      expect(otroMonto).not.toBe(primera);
      expect(otroMonto).toMatch(UUID_V4);
    });
  });

  describe('esperaMs', () => {
    const error = (retryAfter?: string): HttpErrorResponse =>
      new HttpErrorResponse({
        status: 503,
        headers: retryAfter ? new HttpHeaders({ 'Retry-After': retryAfter }) : undefined,
      });

    it('backoff exponencial con tope de 30 s', () => {
      expect([1, 2, 3, 4, 10].map((i) => esperaMs(error(), i))).toEqual([
        1_000, 2_000, 4_000, 8_000, 30_000,
      ]);
    });

    it('Retry-After como fecha HTTP', () => {
      const ahora = Date.parse('2026-12-08T15:00:00Z');

      expect(esperaMs(error('Tue, 08 Dec 2026 15:00:07 GMT'), 1, ahora)).toBe(7_000);
      expect(esperaMs(error('Tue, 08 Dec 2026 14:00:00 GMT'), 1, ahora)).toBe(0);
      expect(esperaMs(error('600'), 1, ahora)).toBe(30_000);
    });
  });
});
