import { TestBed } from '@angular/core/testing';
import { CLASE_TEMA_COCINA, TemaService } from './tema.service';

describe('TemaService', () => {
  afterEach(() => document.documentElement.classList.remove(CLASE_TEMA_COCINA));

  it('empieza en tema claro, sin la clase en <html>', () => {
    const servicio = TestBed.inject(TemaService);
    TestBed.tick();

    expect(servicio.tema()).toBe('claro');
    expect(document.documentElement.classList.contains(CLASE_TEMA_COCINA)).toBe(false);
  });

  it('el tema cocina se aplica a <html> (toda la pagina) y se puede quitar', () => {
    const servicio = TestBed.inject(TemaService);

    servicio.alternar();
    TestBed.tick();
    expect(servicio.tema()).toBe('cocina');
    expect(document.documentElement.classList.contains(CLASE_TEMA_COCINA)).toBe(true);

    servicio.alternar();
    TestBed.tick();
    expect(document.documentElement.classList.contains(CLASE_TEMA_COCINA)).toBe(false);
  });
});
