import {
  combinarPorcionesYPlatos,
  leerPlatosCarta,
  leerPorciones,
} from './porciones';

describe('porciones data-access (F-14)', () => {
  it('lee GET /cocina/porciones y descarta filas malformadas', () => {
    const d = leerPorciones({
      fecha: '2026-12-10',
      totalVendidas: 12,
      totalPreparadas: 8,
      totalPendientes: 4,
      platos: {
        contenido: [
          { productoId: 1, plato: 'Ceviche', vendidas: 10, preparadas: 6, pendientes: 4 },
          { productoId: 'x' },
        ],
      },
    });

    expect(d.fecha).toBe('2026-12-10');
    expect(d.totalVendidas).toBe(12);
    expect(d.platos).toEqual([
      { productoId: 1, plato: 'Ceviche', vendidas: 10, preparadas: 6, pendientes: 4 },
    ]);
  });

  it('rechaza respuesta malformada de porciones o productos', () => {
    expect(() => leerPorciones({ platos: null })).toThrow();
    expect(() => leerPlatosCarta({})).toThrow();
  });

  it('filtra solo productos activos que requieren cocina (HU-06 / RN-06)', () => {
    const platos = leerPlatosCarta({
      contenido: [
        { id: 1, nombre: 'Ceviche', requiereCocina: true, disponible: true, activo: true },
        { id: 2, nombre: 'Chicharrón', requiereCocina: true, disponible: false, activo: true },
        { id: 3, nombre: 'Chicha', requiereCocina: false, disponible: true, activo: true },
        { id: 4, nombre: 'Antiguo', requiereCocina: true, disponible: true, activo: false },
      ],
    });

    expect(platos).toEqual([
      { id: 1, nombre: 'Ceviche', disponible: true },
      { id: 2, nombre: 'Chicharrón', disponible: false },
    ]);
  });

  it('combina ventas del dia con platos activos en 0 y marca disponibilidad actual', () => {
    const filas = combinarPorcionesYPlatos(
      {
        fecha: '2026-12-10',
        totalVendidas: 5,
        totalPreparadas: 3,
        totalPendientes: 2,
        platos: [
          { productoId: 1, plato: 'Ceviche', vendidas: 4, preparadas: 2, pendientes: 2 },
          { productoId: 9, plato: 'Plato borrado', vendidas: 1, preparadas: 1, pendientes: 0 },
        ],
      },
      [
        { id: 1, nombre: 'Ceviche', disponible: false },
        { id: 2, nombre: 'Arroz con mariscos', disponible: true },
      ],
    );

    expect(filas).toEqual([
      {
        productoId: 1,
        nombre: 'Ceviche',
        vendidas: 4,
        preparadas: 2,
        pendientes: 2,
        disponible: false,
        activoEnCarta: true,
      },
      {
        productoId: 9,
        nombre: 'Plato borrado',
        vendidas: 1,
        preparadas: 1,
        pendientes: 0,
        disponible: true,
        activoEnCarta: false,
      },
      {
        productoId: 2,
        nombre: 'Arroz con mariscos',
        vendidas: 0,
        preparadas: 0,
        pendientes: 0,
        disponible: true,
        activoEnCarta: true,
      },
    ]);
  });
});
