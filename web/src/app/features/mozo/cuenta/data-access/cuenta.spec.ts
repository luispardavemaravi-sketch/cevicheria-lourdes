import {
  leerCuentaAnulada,
  leerItemAnulado,
  rutaAnularCuenta,
  rutaAnularItem,
} from './cuenta';

describe('cuenta data-access (F-18)', () => {
  it('genera rutas de anulacion y valida POST /cuentas/{id}/anulacion y DELETE /pedidos/{id}/items/{itemId}', () => {
    expect(rutaAnularCuenta(40)).toBe('/api/v1/cuentas/40/anulacion');
    expect(rutaAnularItem(90, 100)).toBe('/api/v1/pedidos/90/items/100');

    const cuenta = leerCuentaAnulada({
      cuentaId: 40,
      tipo: 'MESA',
      mesa: 6,
      estado: 'ANULADA',
      total: 53,
      motivo: 'El cliente se fue',
      anuladaPor: 1,
      anuladaEn: '2026-12-10T18:00:00Z',
      pedidosRetiradosDeCocina: 1,
    });
    expect(cuenta.pedidosRetiradosDeCocina).toBe(1);
    expect(() => leerCuentaAnulada({ cuentaId: 40 })).toThrow();

    const item = leerItemAnulado({
      pedidoId: 90,
      itemId: 100,
      estadoPedido: 'ANULADO',
      importeAnulado: 50,
      cuentaId: 40,
      totalCuenta: 3,
      motivo: 'Cambio de plato',
      anuladoPor: 1,
      anuladoEn: '2026-12-10T18:02:00Z',
      retiradoDeCocina: true,
    });
    expect(item.totalCuenta).toBe(3);
    expect(item.retiradoDeCocina).toBe(true);
    expect(() => leerItemAnulado({ pedidoId: 90 })).toThrow();
  });
});
