import { destinoDe, leerPedidosListos } from './pedidos-listos';

describe('pedidos-listos data-access (F-11)', () => {
  it('aplana cuentas con pedidosListos y ordena por listoEn ascendente (desempate por pedidoId)', () => {
    const lista = leerPedidosListos({
      contenido: [
        {
          id: 40,
          tipo: 'MESA',
          mesa: 5,
          estado: 'ABIERTA',
          total: 50,
          abiertaEn: '2026-12-08T14:30:00Z',
          pedidosListos: [
            { id: 92, listoEn: '2026-12-08T14:55:00Z' },
            { id: 90, listoEn: '2026-12-08T14:50:00Z' },
          ],
        },
        {
          id: 41,
          tipo: 'PARA_LLEVAR',
          cliente: 'Rosa',
          estado: 'PAGADA',
          total: 25,
          abiertaEn: '2026-12-08T14:40:00Z',
          pedidosListos: [{ id: 91, listoEn: '2026-12-08T14:50:00Z' }],
        },
      ],
      pagina: 0,
      tamano: 100,
      totalElementos: 2,
      totalPaginas: 1,
    });

    expect(lista).toEqual([
      {
        pedidoId: 90,
        cuentaId: 40,
        tipo: 'MESA',
        mesa: 5,
        cliente: null,
        listoEn: '2026-12-08T14:50:00Z',
      },
      {
        pedidoId: 91,
        cuentaId: 41,
        tipo: 'PARA_LLEVAR',
        mesa: null,
        cliente: 'Rosa',
        listoEn: '2026-12-08T14:50:00Z',
      },
      {
        pedidoId: 92,
        cuentaId: 40,
        tipo: 'MESA',
        mesa: 5,
        cliente: null,
        listoEn: '2026-12-08T14:55:00Z',
      },
    ]);
  });

  it('descarta cuentas o pedidos malformados sin romper el listado', () => {
    const lista = leerPedidosListos({
      contenido: [
        { id: 1, tipo: 'OTRO', pedidosListos: [{ id: 10, listoEn: '2026-12-08T14:50:00Z' }] },
        {
          id: 2,
          tipo: 'MESA',
          mesa: 3,
          pedidosListos: [
            { id: 11, listoEn: 'no-es-fecha' },
            { id: 12, listoEn: '2026-12-08T14:52:00Z' },
          ],
        },
      ],
    });

    expect(lista).toHaveLength(1);
    expect(lista[0]?.pedidoId).toBe(12);
  });

  it('lanza error si el JSON no tiene forma de pagina', () => {
    expect(() => leerPedidosListos({ algo: 1 })).toThrow();
  });

  it('formatea el destino para mesa y para llevar', () => {
    expect(destinoDe({ mesa: 7, cliente: null })).toBe('Mesa 7');
    expect(destinoDe({ mesa: null, cliente: 'Rosa' })).toBe('Para llevar · Rosa');
    expect(destinoDe({ mesa: null, cliente: null })).toBe('Para llevar');
  });
});
