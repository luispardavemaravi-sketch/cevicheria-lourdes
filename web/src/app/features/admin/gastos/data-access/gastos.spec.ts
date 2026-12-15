import {
  agregarTeclaGasto,
  borrarTeclaGasto,
  etiquetaCategoriaGasto,
  fechaOperativaLima,
  formatearDisplayEntradaGasto,
  leerGastoRegistrado,
  mesOperativoLima,
  montoPositivoGasto,
} from './gastos';

describe('gastos data-access (F-22)', () => {
  it('edita monto decimal tecla por tecla hasta 8 enteros y 2 decimales y exige > 0', () => {
    let entrada = '';
    for (const t of ['0', '0', '1', '8', '0', '.', '5', '0', '9']) {
      entrada = agregarTeclaGasto(entrada, t);
    }
    expect(entrada).toBe('180.50');
    expect(montoPositivoGasto(entrada)).toBe(180.5);
    expect(borrarTeclaGasto(entrada)).toBe('180.5');
    expect(formatearDisplayEntradaGasto('180.')).toBe('S/ 180.');
    expect(formatearDisplayEntradaGasto('')).toBe('S/ —');

    expect(agregarTeclaGasto('', '.')).toBe('0.');
    expect(montoPositivoGasto('0')).toBeNull();
    expect(montoPositivoGasto('0.00')).toBeNull();
    expect(montoPositivoGasto('')).toBeNull();
  });

  it('calcula fecha y mes operativos en America/Lima a partir del instante del servidor', () => {
    // 2026-12-16T02:30:00Z = 2026-12-15 21:30 en Lima (UTC-5)
    const instanteUtc = Date.parse('2026-12-16T02:30:00Z');
    expect(fechaOperativaLima(instanteUtc)).toBe('2026-12-15');
    expect(mesOperativoLima(instanteUtc)).toBe('2026-12');
    expect(etiquetaCategoriaGasto('PESCADO_MARISCOS')).toBe('Pescado y mariscos');
    expect(etiquetaCategoriaGasto('OTROS_FIJOS')).toBe('Otros fijos');
  });

  it('parsea GastoResponse diario y fijo y rechaza respuestas invalidas', () => {
    const diario = leerGastoRegistrado({
      id: 10,
      tipo: 'DIARIO',
      categoria: 'POTA',
      monto: 95.5,
      fecha: '2026-12-15',
      mes: '2026-12',
      nota: 'Pota fresca',
      registradoPor: 1,
      registradoEn: '2026-12-15T14:00:00Z',
    });
    expect(diario.fecha).toBe('2026-12-15');
    expect(diario.nota).toBe('Pota fresca');

    const fijo = leerGastoRegistrado({
      id: 11,
      tipo: 'FIJO',
      categoria: 'LUZ',
      monto: 240,
      fecha: null,
      mes: '2026-12',
      nota: null,
      registradoPor: 1,
      registradoEn: '2026-12-15T14:05:00Z',
    });
    expect(fijo.fecha).toBeNull();
    expect(fijo.tipo).toBe('FIJO');

    expect(() => leerGastoRegistrado({ id: 1, tipo: 'DIARIO', categoria: 'INVALIDA' })).toThrow();
  });
});
