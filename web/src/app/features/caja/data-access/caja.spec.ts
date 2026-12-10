import { HttpErrorResponse } from '@angular/common/http';
import {
  agregarTeclaMonto,
  borrarTeclaMonto,
  esCajaCerradaHoy,
  esSinCajaAbierta,
  etiquetaCuenta,
  leerCajaActual,
  leerCierreCaja,
  leerCobroRealizado,
  leerCuentasAbiertasDeError,
  leerCuentasPorCobrar,
  montoNumerico,
} from './caja';

describe('caja data-access (F-15)', () => {
  it('lee el detalle de GET /cajas/actual y rechaza respuestas incompletas', () => {
    const actual = leerCajaActual({
      id: 4,
      fecha: '2026-12-10',
      montoInicial: 50,
      estado: 'ABIERTA',
      ventasPorMetodo: { EFECTIVO: 30, YAPE: 15 },
      totalVentas: 45,
      efectivoEsperado: 80,
      abiertaEn: '2026-12-10T12:30:00Z',
    });

    expect(actual).toEqual({
      id: 4,
      fecha: '2026-12-10',
      montoInicial: 50,
      estado: 'ABIERTA',
      efectivo: 30,
      yape: 15,
      totalVentas: 45,
      efectivoEsperado: 80,
      abiertaEn: '2026-12-10T12:30:00Z',
    });
    expect(() => leerCajaActual({ id: 4 })).toThrow();
  });

  it('distingue 404 (sin caja abierta) y 409 CAJA_YA_CERRADA', () => {
    expect(esSinCajaAbierta(new HttpErrorResponse({ status: 404 }))).toBe(true);
    expect(esSinCajaAbierta(new HttpErrorResponse({ status: 500 }))).toBe(false);
    expect(esCajaCerradaHoy(new HttpErrorResponse({ status: 409, error: { code: 'CAJA_YA_CERRADA' } }))).toBe(
      true,
    );
    expect(esCajaCerradaHoy(new HttpErrorResponse({ status: 409, error: { code: 'CAJA_YA_ABIERTA' } }))).toBe(
      false,
    );
  });

  it('edita montos con punto decimal, tope de 2 decimales, 8 enteros y 0 permitido', () => {
    let valor = '';
    for (const t of ['.', '5']) valor = agregarTeclaMonto(valor, t);
    expect(valor).toBe('0.5');

    valor = '';
    for (const t of ['5', '0', '.', '.', '7', '5', '9']) valor = agregarTeclaMonto(valor, t);
    expect(valor).toBe('50.75');
    expect(montoNumerico(valor)).toBe(50.75);

    valor = borrarTeclaMonto(valor);
    expect(valor).toBe('50.7');

    // Reemplaza 0 inicial salvo punto decimal
    expect(agregarTeclaMonto('0', '5')).toBe('5');
    expect(montoNumerico('0')).toBe(0);
    expect(montoNumerico('')).toBeNull();
  });

  it('lee GET /cuentas?estado=ABIERTA, POST /pagos y formatea etiquetaCuenta (F-16)', () => {
    const cuentas = leerCuentasPorCobrar({
      contenido: [
        { id: 10, tipo: 'MESA', mesa: 4, estado: 'ABIERTA', total: 45, abiertaEn: '2026-12-10T13:00:00Z' },
        { id: 11, tipo: 'PARA_LLEVAR', cliente: 'Rosa', estado: 'ABIERTA', total: 22, abiertaEn: '2026-12-10T13:05:00Z' },
      ],
    });
    expect(cuentas).toHaveLength(2);
    expect(etiquetaCuenta(cuentas[0]!)).toBe('Mesa 4');
    expect(etiquetaCuenta(cuentas[1]!)).toBe('Para llevar · Rosa');

    const cobroEf = leerCobroRealizado({
      pagoId: 7,
      cuentaId: 10,
      mesa: 4,
      metodo: 'EFECTIVO',
      total: 45,
      recibido: 50,
      vuelto: 5,
    });
    expect(cobroEf.vuelto).toBe(5);

    const cobroYape = leerCobroRealizado({
      pagoId: 8,
      cuentaId: 11,
      cliente: 'Rosa',
      metodo: 'YAPE',
      total: 22,
      nroOperacion: '123456',
    });
    expect(cobroYape.nroOperacion).toBe('123456');
    expect(() => leerCobroRealizado({ pagoId: 1 })).toThrow();
  });

  it('lee POST /cajas/{id}/cierre y extrae cuentas abiertas del 409 CUENTAS_ABIERTAS (F-17)', () => {
    const cierre = leerCierreCaja({
      id: 8,
      fecha: '2026-12-10',
      estado: 'CERRADA',
      montoInicial: 50,
      ventasPorMetodo: { EFECTIVO: 120, YAPE: 45 },
      totalVentas: 165,
      efectivoEsperado: 170,
      efectivoContado: 165,
      diferencia: -5,
      observacion: 'Faltaron monedas',
      abiertaPor: 1,
      cerradaPor: 1,
      cerradaEn: '2026-12-10T22:00:00Z',
    });
    expect(cierre.diferencia).toBe(-5);
    expect(cierre.yape).toBe(45);
    expect(() => leerCierreCaja({ id: 1 })).toThrow();

    const err = new HttpErrorResponse({
      status: 409,
      error: {
        code: 'CUENTAS_ABIERTAS',
        totalCuentas: 2,
        cuentas: [
          {
            id: 21,
            tipo: 'MESA',
            mesa: 5,
            cliente: null,
            total: 42.5,
            creadaEn: '2026-12-10T13:00:00Z',
          },
          {
            id: 22,
            tipo: 'PARA_LLEVAR',
            mesa: null,
            cliente: 'Rosa',
            total: 25,
            creadaEn: '2026-12-10T13:10:00Z',
          },
        ],
      },
    });
    const bloqueo = leerCuentasAbiertasDeError(err);
    expect(bloqueo?.totalCuentas).toBe(2);
    expect(bloqueo?.cuentas).toHaveLength(2);
    expect(etiquetaCuenta(bloqueo!.cuentas[1]!)).toBe('Para llevar · Rosa');
    expect(leerCuentasAbiertasDeError(new HttpErrorResponse({ status: 409, error: { code: 'OTRO' } }))).toBeNull();
  });
});
