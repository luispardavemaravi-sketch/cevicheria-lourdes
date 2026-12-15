import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { sesionDe } from '../../../testing/sesiones';
import { routes } from '../../app.routes';
import { AuthStore, CLAVE_SESION } from '../auth/auth.store';
import type { Rol } from '../auth/sesion';
import { FABRICA_CONEXION_STOMP, type FabricaConexionStomp } from '../realtime/cliente-stomp';
import { ConexionService } from '../realtime/conexion.service';
import { TiempoRealService } from '../realtime/tiempo-real.service';
import { CLASE_TEMA_COCINA, CLASE_TEMA_OSCURO } from '../tema/tema.service';
// Las rutas son lazy: precargarlas a nivel de modulo evita que la importacion en jsdom agote el timeout de un hook.
import './layout-panel';
import './panel-provisional';

describe('LayoutPanel', () => {
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    const fabricaFalsa: FabricaConexionStomp = (o) => ({
      abrir: () => o.alConectar(),
      cerrar: () => undefined,
      suscribir: () => undefined,
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: FABRICA_CONEXION_STOMP, useValue: fabricaFalsa },
      ],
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
    const botones = [...(cabecera?.querySelectorAll('button') ?? [])];
    expect(botones.map((b) => texto(b))).toEqual(['Ddiego Mozo, cuenta y tema', 'Salir']);
    expect(texto(vista.querySelector('h1'))).toBe('Mesas');
    // El tiempo real arranca solo, sin banner "Tu turno aún no empieza".
    expect(TestBed.inject(TiempoRealService).estado()).toBe('conectado');
    expect(texto(vista)).not.toContain('Tu turno aún no empieza');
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

  function radios(vista: HTMLElement): HTMLInputElement[] {
    return [...vista.querySelectorAll<HTMLInputElement>('#menu-cuenta input[type="radio"]')];
  }

  it('el avatar abre el menu de cuenta; tema en mozo, caja y admin; en cocina no (siempre oscuro)', async () => {
    for (const url of ['/mozo', '/caja', '/admin']) {
      const vista = await abrir('ADMIN', url);
      const avatar = vista.querySelector('app-menu-cuenta button');
      expect(avatar?.getAttribute('popovertarget'), url).toBe('menu-cuenta');
      expect(vista.querySelector('#menu-cuenta')?.hasAttribute('popover'), url).toBe(true);
      expect(
        radios(vista).map((r) => [r.value, r.checked]),
        url,
      ).toEqual([
        ['claro', false],
        ['oscuro', false],
        ['auto', true],
      ]);
    }
    const cocina = await abrir('COCINA', '/cocina');
    expect(radios(cocina)).toEqual([]);
    expect(texto(cocina.querySelector('#menu-cuenta'))).toContain('siempre el tema oscuro');
  });

  it('elegir Oscuro en el menu lo aplica y lo recuerda; Automatico vuelve al sistema', async () => {
    const vista = await abrir('MOZO', '/mozo');

    radios(vista)[1]?.click();
    harness.detectChanges();
    expect(document.documentElement.classList).toContain(CLASE_TEMA_OSCURO);
    expect(localStorage.getItem('cl.tema')).toBe('oscuro');
    expect(radios(vista)[1]?.checked).toBe(true);

    radios(vista)[2]?.click();
    harness.detectChanges();
    expect(localStorage.getItem('cl.tema')).toBeNull();
    expect(radios(vista)[2]?.checked).toBe(true);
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
