import {
  leerGananciaMes,
  leerRanking,
  leerVentasDia,
  rutaGananciaMes,
  rutaRanking,
  rutaVentasDia,
} from './reportes';

describe('reportes data-access (F-23)', () => {
  it('arma las rutas de ventas-dia, ganancia-mes y ranking', () => {
    expect(rutaVentasDia('2026-12-15')).toBe('/api/v1/reportes/ventas-dia?fecha=2026-12-15');
    expect(rutaVentasDia('')).toBe('/api/v1/reportes/ventas-dia');
    expect(rutaGananciaMes('2026-12')).toBe('/api/v1/reportes/ganancia-mes?mes=2026-12');
    expect(rutaRanking('2026-12-01', '2026-12-15', 1, 20)).toBe(
      '/api/v1/reportes/ranking?desde=2026-12-01&hasta=2026-12-15&page=1&size=20',
    );
    expect(rutaRanking('', '', 0, 15)).toBe('/api/v1/reportes/ranking?page=0&size=15');
  });

  it('parsea ventas-dia con desglose por metodo, cuentas, pedidos y productos', () => {
    const res = leerVentasDia({
      fecha: '2026-12-15',
      total: 320.5,
      porMetodo: { EFECTIVO: 200.5, YAPE: 120 },
      cuentas: { mesa: 6, paraLlevar: 3 },
      pedidos: { mesa: 9, paraLlevar: 3 },
      porProducto: [
        {
          productoId: 1,
          presentacionId: null,
          descripcion: 'Ceviche clásico',
          categoria: 'PLATO',
          cantidad: 8,
          importe: 160,
        },
        {
          productoId: 5,
          presentacionId: 11,
          descripcion: 'Chicha morada · Jarra',
          categoria: 'BEBIDA',
          cantidad: 2,
          importe: 24,
        },
      ],
    });
    expect(res.total).toBe(320.5);
    expect(res.efectivo).toBe(200.5);
    expect(res.yape).toBe(120);
    expect(res.cuentasMesa).toBe(6);
    expect(res.pedidosParaLlevar).toBe(3);
    expect(res.porProducto).toHaveLength(2);
    expect(res.porProducto[1]?.clave).toBe('5-11');
  });

  it('parsea ganancia-mes incluyendo ganancia negativa y diasConVentasSinGasto', () => {
    const res = leerGananciaMes({
      mes: '2026-12',
      ventas: 1200,
      gastosDiarios: 800,
      gastosFijos: 600,
      ganancia: -200,
      diasConVentasSinGasto: [{ fecha: '2026-12-10', ventas: 450 }],
    });
    expect(res.ganancia).toBe(-200);
    expect(res.diasConVentasSinGasto).toEqual([{ fecha: '2026-12-10', ventas: 450 }]);
  });

  it('parsea ranking paginado', () => {
    const res = leerRanking({
      desde: '2026-12-01',
      hasta: '2026-12-15',
      platos: {
        contenido: [{ posicion: 1, productoId: 1, nombre: 'Ceviche mixto', cantidad: 45, importe: 1125 }],
        pagina: 0,
        tamano: 15,
        totalElementos: 16,
        totalPaginas: 2,
      },
    });
    expect(res.totalPaginas).toBe(2);
    expect(res.platos[0]?.posicion).toBe(1);
  });
});
