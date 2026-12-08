import { TestBed } from '@angular/core/testing';
import { CLAVE_ULTIMO_USUARIO, UltimoUsuarioService } from './ultimo-usuario';

describe('UltimoUsuarioService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('recuerda al usuario en el dispositivo, sin PIN ni token', () => {
    TestBed.inject(UltimoUsuarioService).recordar({
      username: 'mama',
      nombre: 'Lourdes',
      rol: 'ADMIN',
    });

    expect(JSON.parse(localStorage.getItem(CLAVE_ULTIMO_USUARIO)!)).toEqual({
      username: 'mama',
      nombre: 'Lourdes',
      rol: 'ADMIN',
    });
  });

  it('lo recupera al recargar e ignora valores corruptos', () => {
    localStorage.setItem(
      CLAVE_ULTIMO_USUARIO,
      JSON.stringify({ username: 'julio', nombre: 'Julio', rol: 'COCINA', pin: '1234' }),
    );
    expect(TestBed.inject(UltimoUsuarioService).usuario()).toEqual({
      username: 'julio',
      nombre: 'Julio',
      rol: 'COCINA',
    });

    TestBed.resetTestingModule();
    localStorage.setItem(CLAVE_ULTIMO_USUARIO, '{"username":1}');
    expect(TestBed.inject(UltimoUsuarioService).usuario()).toBeNull();
  });

  it('olvidar lo borra', () => {
    const servicio = TestBed.inject(UltimoUsuarioService);
    servicio.recordar({ username: 'mama', nombre: 'Lourdes', rol: 'ADMIN' });

    servicio.olvidar();

    expect(servicio.usuario()).toBeNull();
    expect(localStorage.getItem(CLAVE_ULTIMO_USUARIO)).toBeNull();
  });
});
