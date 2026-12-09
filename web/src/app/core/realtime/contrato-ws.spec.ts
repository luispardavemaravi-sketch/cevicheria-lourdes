import { anunciar } from './anuncios';
import { esperaDeReconexion, ESPERA_MAXIMA_MS } from './backoff';
import { leerMensaje } from './contrato-ws';

describe('esperaDeReconexion', () => {
  it('duplica desde 1 s hasta el tope de 30 s', () => {
    const sinJitter = (): number => 0.5;
    expect([0, 1, 2, 3, 4, 5, 6, 20].map((i) => esperaDeReconexion(i, sinJitter))).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000,
    ]);
  });

  it('el jitter mueve la espera ±20 % sin bajar de 1 s ni pasar de 30 s', () => {
    expect(esperaDeReconexion(3, () => 0)).toBe(6_400);
    expect(esperaDeReconexion(3, () => 1)).toBe(9_600);
    expect(esperaDeReconexion(0, () => 0)).toBe(1_000);
    expect(esperaDeReconexion(10, () => 1)).toBe(ESPERA_MAXIMA_MS);
  });
});

describe('leerMensaje (contrato del backend)', () => {
  it('acepta una comanda sin campos nulos (Jackson los omite)', () => {
    const comanda = {
      pedidoId: 1,
      cuentaId: 2,
      mesa: 4,
      creadoEn: '2026-12-08T15:00:00Z',
      items: [{ detalleId: 9, descripcion: 'Ceviche', cantidad: 2, sin: ['cebolla'] }],
    };
    expect(leerMensaje('/topic/cocina', JSON.stringify(comanda))).toEqual(comanda);
  });

  it.each([
    ['/topic/cocina', { tipo: 'PEDIDO_ANULADO', pedidoId: 1, cuentaId: 2, mesa: 4 }],
    ['/topic/cocina', { tipo: 'ITEM_ANULADO', pedidoId: 1, itemId: 3 }],
    [
      '/topic/cocina',
      {
        tipo: 'PRODUCTO_AGOTADO',
        productoId: 5,
        nombre: 'Leche de tigre',
        en: '2026-12-08T15:00:00Z',
      },
    ],
    [
      '/topic/avisos',
      {
        id: 1,
        insumoId: 2,
        insumo: 'Camote',
        prioridad: 'URGENTE',
        estado: 'PENDIENTE',
        creadoEn: '2026-12-08T15:00:00Z',
      },
    ],
    ['/topic/mesas', { tipo: 'MESA_ESTADO_CAMBIADO', mesa: 14, estado: 'PEDIDO_LISTO' }],
    [
      '/topic/pedidos-listos',
      {
        tipo: 'PEDIDO_LISTO',
        pedidoId: 1,
        cuentaId: 2,
        cliente: 'Ana',
        en: '2026-12-08T15:00:00Z',
      },
    ],
  ] as const)('acepta en %s %o', (topico, mensaje) => {
    expect(leerMensaje(topico, JSON.stringify(mensaje))).toEqual(mensaje);
  });

  it.each([
    ['/topic/mesas', 'no es json'],
    ['/topic/mesas', '[]'],
    ['/topic/mesas', JSON.stringify({ tipo: 'MESA_ESTADO_CAMBIADO', mesa: '3', estado: 'LIBRE' })],
    ['/topic/mesas', JSON.stringify({ tipo: 'MESA_ESTADO_CAMBIADO', mesa: 3, estado: 'SUCIA' })],
    ['/topic/cocina', JSON.stringify({ tipo: 'NUEVO_TIPO', pedidoId: 1 })],
    ['/topic/cocina', JSON.stringify({ pedidoId: 1, cuentaId: 2, creadoEn: 'ayer', items: [] })],
    ['/topic/avisos', JSON.stringify({ id: 1, insumoId: 2, insumo: 'Camote', prioridad: 'MEDIA' })],
    [
      '/topic/pedidos-listos',
      JSON.stringify({ tipo: 'PEDIDO_LISTO', pedidoId: 1, cuentaId: 2, en: 'nunca' }),
    ],
  ] as const)('descarta en %s el cuerpo %s', (topico, cuerpo) => {
    expect(leerMensaje(topico, cuerpo)).toBeNull();
  });
});

describe('anunciar', () => {
  it('dice lo que cambio en pocas palabras', () => {
    expect(
      anunciar('/topic/mesas', { tipo: 'MESA_ESTADO_CAMBIADO', mesa: 3, estado: 'OCUPADA' }),
    ).toBe('Mesa 3: ocupada');
    expect(
      anunciar('/topic/pedidos-listos', {
        tipo: 'PEDIDO_LISTO',
        pedidoId: 1,
        cuentaId: 2,
        cliente: 'Ana',
        en: '2026-12-08T15:00:00Z',
      }),
    ).toBe('Para llevar de Ana: pedido listo');
    expect(
      anunciar('/topic/cocina', {
        pedidoId: 1,
        cuentaId: 2,
        mesa: 7,
        creadoEn: '2026-12-08T15:00:00Z',
        items: [],
      }),
    ).toBe('Nueva comanda: Mesa 7');
  });
});
