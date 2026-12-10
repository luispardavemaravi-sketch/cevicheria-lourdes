import { HttpErrorResponse } from '@angular/common/http';
import {
  agregarTeclaMonto,
  borrarTeclaMonto,
  esCajaCerradaHoy,
  esSinCajaAbierta,
  leerCajaActual,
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
});
