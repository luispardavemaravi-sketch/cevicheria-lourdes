import { TestBed } from '@angular/core/testing';
import { CLASE_TEMA_COCINA, CLASE_TEMA_OSCURO, CLAVE_TEMA, TemaService } from './tema.service';

/** matchMedia falso: dice si el sistema esta en oscuro y permite simular que cambia. */
function sistema(oscuro: boolean): { cambiar: (oscuro: boolean) => void } {
  const oyentes = new Set<(e: MediaQueryListEvent) => void>();
  const consulta = {
    matches: oscuro,
    addEventListener: (_: string, f: (e: MediaQueryListEvent) => void) => oyentes.add(f),
    removeEventListener: (_: string, f: (e: MediaQueryListEvent) => void) => oyentes.delete(f),
  };
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: () => consulta as unknown as MediaQueryList,
  });
  return {
    cambiar: (valor) => {
      consulta.matches = valor;
      oyentes.forEach((f) => f({ matches: valor } as MediaQueryListEvent));
    },
  };
}

function clases(): DOMTokenList {
  return document.documentElement.classList;
}

describe('TemaService', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  afterEach(() => {
    vi.restoreAllMocks();
    if (original) {
      Object.defineProperty(window, 'matchMedia', original);
    } else {
      Reflect.deleteProperty(window, 'matchMedia');
    }
    localStorage.clear();
    clases().remove(CLASE_TEMA_OSCURO, CLASE_TEMA_COCINA);
  });

  it('sin eleccion guardada sigue al sistema: claro', () => {
    sistema(false);
    const tema = TestBed.inject(TemaService);
    TestBed.tick();

    expect(tema.preferencia()).toBeNull();
    expect(tema.oscuro()).toBe(false);
    expect(clases().contains(CLASE_TEMA_OSCURO)).toBe(false);
  });

  it('sin eleccion guardada sigue al sistema: oscuro, y cambia en vivo si el sistema cambia', () => {
    const control = sistema(true);
    const tema = TestBed.inject(TemaService);
    TestBed.tick();
    expect(clases().contains(CLASE_TEMA_OSCURO)).toBe(true);

    control.cambiar(false);
    TestBed.tick();
    expect(tema.oscuro()).toBe(false);
    expect(clases().contains(CLASE_TEMA_OSCURO)).toBe(false);
  });

  it('la eleccion guardada en el dispositivo manda sobre el sistema', () => {
    sistema(true);
    localStorage.setItem(CLAVE_TEMA, 'claro');
    const tema = TestBed.inject(TemaService);
    TestBed.tick();

    expect(tema.oscuro()).toBe(false);
  });

  it('alternar pasa al tema contrario del que se ve y lo guarda', () => {
    sistema(false);
    const tema = TestBed.inject(TemaService);

    tema.alternar();
    TestBed.tick();
    expect(tema.oscuro()).toBe(true);
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('oscuro');
    expect(clases().contains(CLASE_TEMA_OSCURO)).toBe(true);

    tema.alternar();
    TestBed.tick();
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('claro');
    expect(clases().contains(CLASE_TEMA_OSCURO)).toBe(false);
  });

  it('ignora un valor guardado que no es un tema', () => {
    sistema(true);
    localStorage.setItem(CLAVE_TEMA, 'rosado');
    const tema = TestBed.inject(TemaService);

    expect(tema.preferencia()).toBeNull();
    expect(tema.oscuro()).toBe(true);
  });

  it('sin localStorage (bloqueado) sigue al sistema y el boton funciona hasta recargar', () => {
    sistema(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('bloqueado', 'SecurityError');
    });
    const tema = TestBed.inject(TemaService);
    expect(tema.oscuro()).toBe(true);

    expect(() => tema.alternar()).not.toThrow();
    expect(tema.oscuro()).toBe(false);
  });

  it('cocina siempre es oscuro, aunque el dispositivo haya elegido claro', () => {
    sistema(false);
    localStorage.setItem(CLAVE_TEMA, 'claro');
    const tema = TestBed.inject(TemaService);

    tema.cocina.set(true);
    TestBed.tick();
    expect(tema.oscuro()).toBe(true);
    expect(clases().contains(CLASE_TEMA_OSCURO)).toBe(true);
    expect(clases().contains(CLASE_TEMA_COCINA)).toBe(true);

    tema.cocina.set(false);
    TestBed.tick();
    expect(clases().contains(CLASE_TEMA_OSCURO)).toBe(false);
    expect(clases().contains(CLASE_TEMA_COCINA)).toBe(false);
  });

  it('una eleccion hecha en otra pestana se aplica aqui', () => {
    sistema(false);
    const tema = TestBed.inject(TemaService);

    localStorage.setItem(CLAVE_TEMA, 'oscuro');
    window.dispatchEvent(new StorageEvent('storage', { key: CLAVE_TEMA, newValue: 'oscuro' }));
    TestBed.tick();

    expect(tema.oscuro()).toBe(true);
  });
});
