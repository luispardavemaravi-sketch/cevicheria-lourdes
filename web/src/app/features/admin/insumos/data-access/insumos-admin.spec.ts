import {
  aFilasBorrador,
  armarPayloadInsumos,
  clavesConNombreDuplicado,
  hayCambiosEnInsumos,
  leerListaInsumosGuardados,
  leerPaginaInsumosAdmin,
  moverFilaInsumo,
} from './insumos-admin';

describe('insumos-admin data-access (F-20)', () => {
  const BASE = [
    { id: 1, nombre: 'Ceviche', orden: 1, activo: true },
    { id: 2, nombre: 'Cancha', orden: 2, activo: true },
    { id: 3, nombre: 'Limón', orden: 3, activo: false },
  ];

  it('parsea GET paginado y PUT lista ordenando por orden', () => {
    const desdeGet = leerPaginaInsumosAdmin({ contenido: [BASE[1], BASE[0], BASE[2]] });
    expect(desdeGet.map((i) => i.id)).toEqual([1, 2, 3]);

    const desdePut = leerListaInsumosGuardados([BASE[2], BASE[0], BASE[1]]);
    expect(desdePut.map((i) => i.id)).toEqual([1, 2, 3]);

    expect(() => leerPaginaInsumosAdmin({})).toThrow();
    expect(() => leerListaInsumosGuardados({})).toThrow();
  });

  it('reordena filas dentro de los limites y detecta cambios respecto al servidor', () => {
    const filas = aFilasBorrador(BASE);
    expect(hayCambiosEnInsumos(BASE, filas)).toBe(false);

    expect(moverFilaInsumo(filas, 0, -1).map((f) => f.id)).toEqual([1, 2, 3]);
    expect(moverFilaInsumo(filas, 2, 1).map((f) => f.id)).toEqual([1, 2, 3]);

    const movidas = moverFilaInsumo(filas, 1, -1);
    expect(movidas.map((f) => f.id)).toEqual([2, 1, 3]);
    expect(hayCambiosEnInsumos(BASE, movidas)).toBe(true);
  });

  it('detecta nombres duplicados sin distinguir mayusculas y arma payload completo sin borrar', () => {
    const filas = [
      ...aFilasBorrador(BASE),
      { clave: 'nuevo-1', id: null, nombre: '  Ají   limo ', activo: true },
    ];
    expect(clavesConNombreDuplicado(filas).size).toBe(0);
    expect(armarPayloadInsumos(filas)).toEqual([
      { id: 1, nombre: 'Ceviche', activo: true },
      { id: 2, nombre: 'Cancha', activo: true },
      { id: 3, nombre: 'Limón', activo: false },
      { nombre: 'Ají limo', activo: true },
    ]);

    const conDuplicado = [
      ...aFilasBorrador(BASE),
      { clave: 'nuevo-2', id: null, nombre: 'cancha', activo: true },
    ];
    expect([...clavesConNombreDuplicado(conDuplicado)]).toEqual(['id-2', 'nuevo-2']);
    expect(armarPayloadInsumos(conDuplicado)).toBeNull();
  });
});
