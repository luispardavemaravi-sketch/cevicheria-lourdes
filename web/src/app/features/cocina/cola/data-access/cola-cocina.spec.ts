import {
  destinoComanda,
  duracionDeshacerMs,
  leerColaCocina,
  nivelEspera,
} from './cola-cocina';

describe('cola-cocina data-access (F-13)', () => {
  it('lee la cola conservando orden de llegada, notas y acompanamientos quitados', () => {
    const comandas = leerColaCocina({
      contenido: [
        {
          pedidoId: 90,
          cuentaId: 40,
          mesa: 5,
          llegoEn: '2026-12-08T14:40:00Z',
          minutosEspera: 20,
          items: [
            {
              detalleId: 100,
              descripcion: 'Ceviche de pescado',
              cantidad: 2,
              nota: 'bien picante',
              sin: ['Camote', 'Cebolla'],
            },
          ],
        },
        {
          pedidoId: 91,
          cuentaId: 41,
          cliente: 'Rosa',
          llegoEn: '2026-12-08T14:55:00Z',
          minutosEspera: 5,
          items: [
            {
              detalleId: 101,
              descripcion: 'Chicharrón de pota',
              cantidad: 1,
              sin: [],
            },
          ],
        },
        { pedidoId: 'roto' },
      ],
    });

    expect(comandas).toEqual([
      {
        pedidoId: 90,
        cuentaId: 40,
        mesa: 5,
        cliente: null,
        llegoEn: '2026-12-08T14:40:00Z',
        items: [
          {
            detalleId: 100,
            descripcion: 'Ceviche de pescado',
            cantidad: 2,
            nota: 'bien picante',
            sin: ['Camote', 'Cebolla'],
          },
        ],
      },
      {
        pedidoId: 91,
        cuentaId: 41,
        mesa: null,
        cliente: 'Rosa',
        llegoEn: '2026-12-08T14:55:00Z',
        items: [
          {
            detalleId: 101,
            descripcion: 'Chicharrón de pota',
            cantidad: 1,
            nota: null,
            sin: [],
          },
        ],
      },
    ]);
  });

  it('lanza error si el JSON no es una pagina', () => {
    expect(() => leerColaCocina({ sinContenido: true })).toThrow();
  });

  it('calcula nivelEspera con los umbrales configurados', () => {
    expect(nivelEspera(0, 10, 20)).toBe('ok');
    expect(nivelEspera(9, 10, 20)).toBe('ok');
    expect(nivelEspera(10, 10, 20)).toBe('media');
    expect(nivelEspera(19, 10, 20)).toBe('media');
    expect(nivelEspera(20, 10, 20)).toBe('alta');
    expect(nivelEspera(8, 5, 12)).toBe('media');
  });

  it('calcula la duracion de deshacer desde deshacerHasta y acota a [2 s, 10 s]', () => {
    const ahora = Date.parse('2026-12-08T15:00:00Z');
    expect(duracionDeshacerMs('2026-12-08T15:00:08Z', ahora)).toBe(8_000);
    expect(duracionDeshacerMs('2026-12-08T15:00:25Z', ahora)).toBe(10_000);
    expect(duracionDeshacerMs('2026-12-08T15:00:00Z', ahora)).toBe(2_000);
    expect(duracionDeshacerMs(undefined, ahora)).toBe(10_000);
  });

  it('formatea destinoComanda para mesa y para llevar', () => {
    expect(destinoComanda({ mesa: 3 })).toBe('Mesa 3');
    expect(destinoComanda({ cliente: 'Rosa' })).toBe('Para llevar · Rosa');
    expect(destinoComanda({})).toBe('Para llevar');
  });
});
