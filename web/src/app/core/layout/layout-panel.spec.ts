import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { sesionDe } from '../../../testing/sesiones';
import { routes } from '../../app.routes';
import { AuthStore, CLAVE_SESION } from '../auth/auth.store';
import type { Rol } from '../auth/sesion';
import { ConexionService } from '../realtime/conexion.service';
import { CLASE_TEMA_COCINA, CLASE_TEMA_OSCURO } from '../tema/tema.service';

describe('LayoutPanel', () => {
  let harness: RouterTestingHarness;

  // Las rutas son lazy: la primera importacion en jsdom tarda varios segundos y no debe contar en un test.
  beforeAll(async () => {
    await Promise.all([import('./layout-panel'), import('./panel-provisional')]);
  }, 30_000);

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove(CLASE_TEMA_COCINA, CLASE_TEMA_OSCURO);
  });

  async function abrir(rol: Rol, url: string, nombre = 'Lourdes'): Promise<HTMLElement> {
    TestBed.inject(AuthStore).iniciar(sesionDe(rol, nombre));
    await harness.navigateByUrl(url);
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  function texto(el: Element | null): string {
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  it('muestra marca, area, usuario, rol, conexion y Salir', async () => {
    const vista = await abrir('MOZO', '/mozo', 'diego');

    const cabecera = vista.querySelector('app-cabecera');
    expect(texto(cabecera)).toContain('Cevichería');
    expect(texto(cabecera)).toContain('Mozo');
    expect(texto(cabecera)).toContain('diego');
    expect(cabecera?.querySelector('[aria-hidden="true"].rounded-full')?.textContent?.trim()).toBe(
      'D',
    );
    expect(texto(vista.querySelector('app-indicador-conexion'))).toBe('En línea');
    expect(texto(cabecera)).toContain('Tema oscuro');
    expect([...(cabecera?.querySelectorAll('button') ?? [])].map((b) => texto(b))).toEqual([
      'Tema oscuro',
      'Salir',
    ]);
    expect(texto(vista.querySelector('h1'))).toBe('Mesas');
  });

  it('el indicador sigue al ConexionService', async () => {
    const vista = await abrir('MOZO', '/mozo');

    TestBed.inject(ConexionService).informar('reconectando');
    harness.detectChanges();

    const indicador = vista.querySelector('app-indicador-conexion');
    expect(indicador?.getAttribute('data-estado')).toBe('reconectando');
    expect(indicador?.getAttribute('role')).toBe('status');
    expect(texto(indicador)).toBe('Reconectando…');
  });

  it('ADMIN tiene el menu Caja / Mozo / Admin con la pagina actual marcada', async () => {
    const vista = await abrir('ADMIN', '/caja');

    const enlaces = [...vista.querySelectorAll('nav[aria-label="Paneles"] a')];
    expect(enlaces.map((a) => texto(a))).toEqual(['Caja', 'Mozo', 'Admin']);
    expect(enlaces.map((a) => a.getAttribute('aria-current'))).toEqual(['page', null, null]);

    (enlaces[1] as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/mozo');
  });

  it('MOZO y COCINA no ven el menu de paneles', async () => {
    expect((await abrir('MOZO', '/mozo')).querySelector('nav')).toBeNull();
    expect((await abrir('COCINA', '/cocina')).querySelector('nav')).toBeNull();
  });

  it('cocina activa el tema oscuro y al salir del panel vuelve el claro', async () => {
    await abrir('ADMIN', '/cocina');
    expect(document.documentElement.classList).toContain(CLASE_TEMA_COCINA);
    expect(document.documentElement.classList).toContain(CLASE_TEMA_OSCURO);

    await harness.navigateByUrl('/caja');
    harness.detectChanges();
    expect(document.documentElement.classList).not.toContain(CLASE_TEMA_COCINA);
    expect(document.documentElement.classList).not.toContain(CLASE_TEMA_OSCURO);
  });

  it('boton de tema en mozo, caja y admin; en cocina no (siempre oscuro)', async () => {
    const tema = (vista: HTMLElement) =>
      [...vista.querySelectorAll('button')].find((b) => b.textContent?.includes('Tema oscuro'));

    for (const url of ['/mozo', '/caja', '/admin']) {
      const boton = tema(await abrir('ADMIN', url));
      expect(boton, url).toBeTruthy();
      expect(boton?.getAttribute('aria-pressed'), url).toBe('false');
    }
    expect(tema(await abrir('COCINA', '/cocina'))).toBeUndefined();
  });

  it('el boton de tema cambia a oscuro y lo recuerda en el dispositivo', async () => {
    const vista = await abrir('MOZO', '/mozo');
    const boton = [...vista.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Tema oscuro'),
    );

    boton?.click();
    harness.detectChanges();

    expect(document.documentElement.classList).toContain(CLASE_TEMA_OSCURO);
    expect(boton?.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('cl.tema')).toBe('oscuro');
  });

  it('Salir limpia la sesion y va al login', async () => {
    const vista = await abrir('COCINA', '/cocina');

    const salir = [...vista.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Salir'),
    );
    salir?.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(AuthStore).autenticado()).toBe(false);
    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
