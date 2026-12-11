import {
  coincideBusquedaCarta,
  cuerpoCambiarActivo,
  etiquetaCategoria,
  leerPrecioEntrada,
  leerProductoCarta,
  leerProductosCarta,
  requiereCocinaPorDefecto,
} from './carta';

describe('carta data-access (F-19)', () => {
  it('valida precios escritos por el usuario (> 0, hasta 2 decimales y <= 999999.99)', () => {
    expect(leerPrecioEntrada('25')).toBe(25);
    expect(leerPrecioEntrada(' 18.50 ')).toBe(18.5);
    expect(leerPrecioEntrada('9,90')).toBe(9.9);
    expect(leerPrecioEntrada('0.01')).toBe(0.01);
    expect(leerPrecioEntrada('0')).toBeNull();
    expect(leerPrecioEntrada('-5')).toBeNull();
    expect(leerPrecioEntrada('12.345')).toBeNull();
    expect(leerPrecioEntrada('1000000')).toBeNull();
    expect(leerPrecioEntrada('')).toBeNull();
  });

  it('asigna requiereCocina por defecto segun RN-06 y formatea categorias', () => {
    expect(requiereCocinaPorDefecto('PLATO')).toBe(true);
    expect(requiereCocinaPorDefecto('BEBIDA')).toBe(false);
    expect(requiereCocinaPorDefecto('TAPER')).toBe(false);
    expect(etiquetaCategoria('PLATO')).toBe('Plato');
    expect(etiquetaCategoria('BEBIDA')).toBe('Bebida');
    expect(etiquetaCategoria('TAPER')).toBe('Táper');
  });

  it('parsea productos de plato, bebida y taper y rechaza respuestas invalidas', () => {
    const lista = leerProductosCarta({
      contenido: [
        {
          id: 1,
          nombre: 'Ceviche clásico',
          categoria: 'PLATO',
          precio: 28,
          requiereCocina: true,
          disponible: true,
          activo: true,
          presentaciones: [],
          acompanamientos: [{ id: 10, nombre: 'Camote' }],
        },
        {
          id: 2,
          nombre: 'Chicha morada',
          categoria: 'BEBIDA',
          requiereCocina: false,
          disponible: true,
          activo: false,
          presentaciones: [{ id: 20, nombre: 'Jarra 1 L', precio: 15 }],
          acompanamientos: [],
        },
      ],
    });

    expect(lista).toHaveLength(2);
    expect(lista[0]?.precio).toBe(28);
    expect(lista[0]?.acompanamientos).toEqual([{ id: 10, nombre: 'Camote' }]);
    expect(lista[1]?.precio).toBeNull();
    expect(lista[1]?.activo).toBe(false);
    expect(lista[1]?.presentaciones).toEqual([{ id: 20, nombre: 'Jarra 1 L', precio: 15 }]);

    expect(() => leerProductoCarta({ id: 9, nombre: 'X', categoria: 'OTRA' })).toThrow();
    expect(() => leerProductosCarta({})).toThrow();
  });

  it('arma cuerpoCambiarActivo respetando reglas de PLATO, BEBIDA y TAPER', () => {
    const plato = leerProductoCarta({
      id: 1,
      nombre: 'Jalea',
      categoria: 'PLATO',
      precio: 32,
      requiereCocina: true,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [{ id: 1, nombre: 'Yuca' }],
    });
    expect(cuerpoCambiarActivo(plato, false)).toEqual({
      nombre: 'Jalea',
      categoria: 'PLATO',
      precio: 32,
      requiereCocina: true,
      activo: false,
      acompanamientos: ['Yuca'],
    });

    const bebida = leerProductoCarta({
      id: 2,
      nombre: 'Limonada',
      categoria: 'BEBIDA',
      requiereCocina: false,
      disponible: true,
      activo: false,
      presentaciones: [{ id: 5, nombre: 'Vaso', precio: 6 }],
      acompanamientos: [],
    });
    expect(cuerpoCambiarActivo(bebida, true)).toEqual({
      nombre: 'Limonada',
      categoria: 'BEBIDA',
      requiereCocina: false,
      activo: true,
      presentaciones: [{ nombre: 'Vaso', precio: 6 }],
    });

    const platoClasico = leerProductoCarta({
      id: 3,
      nombre: 'Ceviche clásico',
      categoria: 'PLATO',
      precio: 28,
      requiereCocina: true,
      disponible: true,
      activo: true,
      presentaciones: [],
      acompanamientos: [{ id: 2, nombre: 'Chicharrón' }],
    });
    expect(coincideBusquedaCarta(platoClasico, 'clasico')).toBe(true);
    expect(coincideBusquedaCarta(platoClasico, 'chicharron')).toBe(true);
    expect(coincideBusquedaCarta(bebida, 'vaso')).toBe(true);
    expect(coincideBusquedaCarta(platoClasico, 'limonada')).toBe(false);
  });
});
