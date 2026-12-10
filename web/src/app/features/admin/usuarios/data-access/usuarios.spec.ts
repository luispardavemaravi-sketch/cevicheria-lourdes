import { HttpErrorResponse } from '@angular/common/http';
import {
  esPinValido,
  esUltimoAdmin,
  etiquetaRol,
  leerUsuario,
  leerUsuarios,
  normalizarUsername,
  rutaUsuario,
} from './usuarios';

describe('usuarios data-access (F-21)', () => {
  it('lee GET /usuarios paginado y UsuarioResponse individual', () => {
    const lista = leerUsuarios({
      contenido: [
        { id: 1, nombre: 'Lourdes', username: 'lourdes', rol: 'ADMIN', activo: true },
        { id: 2, nombre: 'Diego', username: 'diego', rol: 'MOZO', activo: false },
      ],
    });
    expect(lista).toHaveLength(2);
    expect(lista[0]?.rol).toBe('ADMIN');
    expect(etiquetaRol('ADMIN')).toBe('Administrador');
    expect(etiquetaRol('MOZO')).toBe('Mozo');
    expect(rutaUsuario(2)).toBe('/api/v1/usuarios/2');
    expect(() => leerUsuarios({})).toThrow();
    expect(() => leerUsuario({ id: 1, rol: 'OTRO' })).toThrow();
  });

  it('valida PIN de 4 digitos, normaliza username y detecta 409 ULTIMO_ADMIN', () => {
    expect(esPinValido('1234')).toBe(true);
    expect(esPinValido('123')).toBe(false);
    expect(esPinValido('12a4')).toBe(false);
    expect(normalizarUsername('  Diego.1  ')).toBe('diego.1');

    const errUltimo = new HttpErrorResponse({ status: 409, error: { code: 'ULTIMO_ADMIN' } });
    expect(esUltimoAdmin(errUltimo)).toBe(true);
    expect(esUltimoAdmin(new HttpErrorResponse({ status: 409, error: { code: 'OTRO' } }))).toBe(false);
  });
});
