import { TestBed } from '@angular/core/testing';
import { CLAVE_SPLASH, SplashService } from './splash.service';

describe('SplashService', () => {
  const matchMediaOriginal = window.matchMedia;

  function conMovimientoReducido(reducido: boolean): void {
    window.matchMedia = ((consulta: string) =>
      ({
        matches: reducido && consulta.includes('reduce'),
      }) as MediaQueryList) as typeof window.matchMedia;
  }

  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    window.matchMedia = matchMediaOriginal;
    sessionStorage.clear();
  });

  it('se muestra en la primera carga de la sesion y lo marca como visto', () => {
    conMovimientoReducido(false);

    const splash = TestBed.inject(SplashService);

    expect(splash.visible()).toBe(true);
    expect(sessionStorage.getItem(CLAVE_SPLASH)).toBe('1');
  });

  it('no vuelve a mostrarse en la misma sesion (recarga o nuevo login)', () => {
    conMovimientoReducido(false);
    sessionStorage.setItem(CLAVE_SPLASH, '1');

    expect(TestBed.inject(SplashService).visible()).toBe(false);
  });

  it('no se muestra con prefers-reduced-motion', () => {
    conMovimientoReducido(true);

    expect(TestBed.inject(SplashService).visible()).toBe(false);
    expect(sessionStorage.getItem(CLAVE_SPLASH)).toBeNull();
  });

  it('terminar lo oculta', () => {
    conMovimientoReducido(false);
    const splash = TestBed.inject(SplashService);

    splash.terminar();

    expect(splash.visible()).toBe(false);
  });
});
