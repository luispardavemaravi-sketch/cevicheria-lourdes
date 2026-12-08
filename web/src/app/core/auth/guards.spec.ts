import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from './auth.store';
import { SESION_MOZO } from '../../../testing/sesiones';
import { destinoInicial, destinoTrasLogin, invitadoGuard, rolGuard } from './guards';
import type { Rol } from './sesion';

@Component({ selector: 'app-vacio', template: '' })
class Vacio {}

describe('guards por rol', () => {
  let router: Router;
  let auth: AuthStore;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', redirectTo: () => destinoInicial() },
          { path: 'login', component: Vacio, canActivate: [invitadoGuard] },
          { path: 'mozo', component: Vacio, canActivate: [rolGuard('MOZO')] },
          { path: 'cocina', component: Vacio, canActivate: [rolGuard('COCINA')] },
          { path: 'caja', component: Vacio, canActivate: [rolGuard('ADMIN')] },
          { path: 'admin', component: Vacio, canActivate: [rolGuard('ADMIN')] },
        ]),
      ],
    });
    router = TestBed.inject(Router);
    auth = TestBed.inject(AuthStore);
  });

  afterEach(() => localStorage.clear());

  function con(rol: Rol): void {
    auth.iniciar({ ...SESION_MOZO, rol });
  }

  it('sin sesion manda al login recordando a donde iba', async () => {
    await router.navigateByUrl('/caja');

    expect(router.url).toBe('/login?volver=%2Fcaja');
  });

  it('la raiz lleva al login sin sesion, y al panel del rol con sesion', async () => {
    await router.navigateByUrl('/');
    expect(router.url).toBe('/login');

    for (const [rol, panel] of [
      ['MOZO', '/mozo'],
      ['COCINA', '/cocina'],
      ['ADMIN', '/caja'],
    ] as const) {
      con(rol);
      await router.navigateByUrl('/');
      expect(router.url).toBe(panel);
    }
  });

  it('el login con sesion abierta lleva directo al panel del rol', async () => {
    con('COCINA');

    await router.navigateByUrl('/login');

    expect(router.url).toBe('/cocina');
  });

  it('ADMIN entra a todos los paneles (RN-16)', async () => {
    con('ADMIN');

    for (const panel of ['/caja', '/mozo', '/cocina', '/admin']) {
      await router.navigateByUrl(panel);
      expect(router.url).toBe(panel);
    }
  });

  it('MOZO no entra a cocina ni a caja: vuelve a su panel con un aviso', async () => {
    con('MOZO');
    const toast = TestBed.inject(ToastService);

    await router.navigateByUrl('/cocina');
    expect(router.url).toBe('/mozo');
    await router.navigateByUrl('/caja');
    expect(router.url).toBe('/mozo');

    expect(toast.toasts().map((t) => t.mensaje)).toContain('Tu rol no tiene acceso a esa pantalla');
  });

  it('COCINA no entra a mozo ni a admin', async () => {
    con('COCINA');

    await router.navigateByUrl('/mozo');
    expect(router.url).toBe('/cocina');
    await router.navigateByUrl('/admin');
    expect(router.url).toBe('/cocina');
  });
});

describe('destinoTrasLogin', () => {
  it('usa volver si el rol puede abrir ese panel', () => {
    expect(destinoTrasLogin('ADMIN', '/mozo')).toBe('/mozo');
    expect(destinoTrasLogin('MOZO', '/mozo?x=1')).toBe('/mozo?x=1');
    expect(destinoTrasLogin('COCINA', '/cocina')).toBe('/cocina');
  });

  it('si no, va al panel del rol', () => {
    expect(destinoTrasLogin('MOZO', '/caja')).toBe('/mozo');
    expect(destinoTrasLogin('COCINA', undefined)).toBe('/cocina');
    expect(destinoTrasLogin('ADMIN', '/ui')).toBe('/caja');
  });

  it('nunca a otro sitio (redireccion abierta)', () => {
    for (const malo of [
      '//evil.pe/mozo',
      'https://evil.pe/mozo',
      '/\\evil.pe/mozo',
      'javascript:alert(1)',
    ]) {
      expect(destinoTrasLogin('ADMIN', malo), malo).toBe('/caja');
    }
  });
});
