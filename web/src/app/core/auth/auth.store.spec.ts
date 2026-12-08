import { TestBed } from '@angular/core/testing';
import { AuthStore, CLAVE_SESION } from './auth.store';
import { SESION_MOZO } from '../../../testing/sesiones';

describe('AuthStore', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('sin sesion guardada empieza sin autenticar', () => {
    const store = TestBed.inject(AuthStore);

    expect(store.autenticado()).toBe(false);
    expect(store.token()).toBeNull();
    expect(store.rol()).toBeNull();
    expect(store.usuario()).toBeNull();
  });

  it('iniciar expone token, usuario, rol y expiracion, y la guarda en localStorage', () => {
    const store = TestBed.inject(AuthStore);

    store.iniciar(SESION_MOZO);

    expect(store.autenticado()).toBe(true);
    expect(store.token()).toBe('jwt.mozo');
    expect(store.usuario()).toEqual({ id: 7, nombre: 'Diego' });
    expect(store.rol()).toBe('MOZO');
    expect(store.expiraEn()?.toISOString()).toBe('2026-12-08T23:00:00.000Z');
    expect(JSON.parse(localStorage.getItem(CLAVE_SESION) ?? 'null')).toEqual(SESION_MOZO);
  });

  it('recupera la sesion al recargar (nueva instancia)', () => {
    localStorage.setItem(CLAVE_SESION, JSON.stringify(SESION_MOZO));

    const store = TestBed.inject(AuthStore);

    expect(store.sesion()).toEqual(SESION_MOZO);
  });

  it('ignora una sesion guardada corrupta o con un rol que no existe', () => {
    localStorage.setItem(CLAVE_SESION, '{no es json');
    expect(TestBed.inject(AuthStore).autenticado()).toBe(false);

    TestBed.resetTestingModule();
    localStorage.setItem(CLAVE_SESION, JSON.stringify({ ...SESION_MOZO, rol: 'DUENO' }));
    expect(TestBed.inject(AuthStore).autenticado()).toBe(false);
  });

  it('cerrar limpia memoria y localStorage', () => {
    const store = TestBed.inject(AuthStore);
    store.iniciar(SESION_MOZO);

    store.cerrar();

    expect(store.autenticado()).toBe(false);
    expect(store.token()).toBeNull();
    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
  });

  it('sigue a otra pestana que inicia o cierra sesion', () => {
    const store = TestBed.inject(AuthStore);

    localStorage.setItem(CLAVE_SESION, JSON.stringify(SESION_MOZO));
    window.dispatchEvent(new StorageEvent('storage', { key: CLAVE_SESION }));
    expect(store.rol()).toBe('MOZO');

    localStorage.removeItem(CLAVE_SESION);
    window.dispatchEvent(new StorageEvent('storage', { key: CLAVE_SESION }));
    expect(store.autenticado()).toBe(false);
  });

  it('RN-16: ADMIN tiene los roles de MOZO y COCINA; MOZO y COCINA no se heredan', () => {
    const store = TestBed.inject(AuthStore);

    store.iniciar({ ...SESION_MOZO, rol: 'ADMIN' });
    expect([store.tieneRol('ADMIN'), store.tieneRol('MOZO'), store.tieneRol('COCINA')]).toEqual([
      true,
      true,
      true,
    ]);

    store.iniciar({ ...SESION_MOZO, rol: 'MOZO' });
    expect([store.tieneRol('ADMIN'), store.tieneRol('MOZO'), store.tieneRol('COCINA')]).toEqual([
      false,
      true,
      false,
    ]);

    store.iniciar({ ...SESION_MOZO, rol: 'COCINA' });
    expect([store.tieneRol('ADMIN'), store.tieneRol('MOZO'), store.tieneRol('COCINA')]).toEqual([
      false,
      false,
      true,
    ]);
  });
});
