import {
  accionAlPedir,
  leerAvisos,
  leerInsumos,
  ultimoAvisoPorInsumo,
  vistaDeInsumo,
  type Aviso,
} from './avisos';

const AHORA = Date.parse('2026-12-08T15:00:00Z');

function aviso(cambios: Partial<Aviso> = {}): Aviso {
  return {
    id: 1,
    insumoId: 4,
    prioridad: 'NORMAL',
    estado: 'PENDIENTE',
    creadoEn: '2026-12-08T14:55:00Z',
    listoEn: null,
    ...cambios,
  };
}

describe('avisos data-access (F-12)', () => {
  it('lee solo insumos activos y bien formados, por orden', () => {
    const lista = leerInsumos({
      contenido: [
        { id: 3, nombre: 'Camote', orden: 5, activo: true },
        { id: 1, nombre: 'Ceviche', orden: 1, activo: true },
        { id: 2, nombre: 'Lechuga', orden: 2, activo: false },
        { id: 'x', nombre: 'Roto', orden: 9 },
      ],
    });

    expect(lista.map((i) => i.nombre)).toEqual(['Ceviche', 'Camote']);
  });

  it('lee avisos validos y descarta los que no calzan; lanza si no es una pagina', () => {
    const avisos = leerAvisos({
      contenido: [
        {
          id: 70,
          insumoId: 4,
          insumo: 'Cebolla',
          prioridad: 'URGENTE',
          estado: 'LISTO',
          creadoEn: '2026-12-08T14:50:00Z',
          listoEn: '2026-12-08T14:59:00Z',
        },
        { id: 71, insumoId: 5, prioridad: 'MEDIA', estado: 'PENDIENTE', creadoEn: '2026-12-08T14:50:00Z' },
      ],
    });

    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ id: 70, prioridad: 'URGENTE', listoEn: '2026-12-08T14:59:00Z' });
    expect(() => leerAvisos({ sin: 'pagina' })).toThrow();
    expect(() => leerInsumos([])).toThrow();
  });

  it('toma el aviso mas reciente de cada insumo', () => {
    const ultimos = ultimoAvisoPorInsumo([
      aviso({ id: 1, creadoEn: '2026-12-08T14:00:00Z', estado: 'LISTO' }),
      aviso({ id: 2, creadoEn: '2026-12-08T14:30:00Z' }),
      aviso({ id: 3, insumoId: 9, creadoEn: '2026-12-08T14:10:00Z' }),
    ]);

    expect(ultimos.get(4)?.id).toBe(2);
    expect(ultimos.get(9)?.id).toBe(3);
  });

  describe('vistaDeInsumo', () => {
    it('sin aviso: gris', () => {
      expect(vistaDeInsumo(undefined, AHORA, 30)).toEqual({ estado: 'nada', urgente: false });
    });

    it('PENDIENTE y PREPARANDO conservan la prioridad', () => {
      expect(vistaDeInsumo(aviso({ prioridad: 'URGENTE' }), AHORA, 30)).toEqual({
        estado: 'pendiente',
        urgente: true,
      });
      expect(vistaDeInsumo(aviso({ estado: 'PREPARANDO' }), AHORA, 30)).toEqual({
        estado: 'preparando',
        urgente: false,
      });
    });

    it('LISTO es verde durante AVISO_LISTO_VISIBLE_SEG desde listoEn y luego vuelve a gris', () => {
      const listo = (hace: number) =>
        aviso({ estado: 'LISTO', listoEn: new Date(AHORA - hace * 1000).toISOString() });

      expect(vistaDeInsumo(listo(10), AHORA, 30).estado).toBe('listo');
      expect(vistaDeInsumo(listo(29), AHORA, 30).estado).toBe('listo');
      expect(vistaDeInsumo(listo(30), AHORA, 30).estado).toBe('nada');
      expect(vistaDeInsumo(listo(120), AHORA, 30).estado).toBe('nada');
      expect(vistaDeInsumo(aviso({ estado: 'LISTO', listoEn: null }), AHORA, 30).estado).toBe('nada');
    });
  });

  describe('accionAlPedir', () => {
    it('gris o verde -> NORMAL', () => {
      expect(accionAlPedir({ estado: 'nada', urgente: false })).toEqual({
        tipo: 'enviar',
        prioridad: 'NORMAL',
      });
      expect(accionAlPedir({ estado: 'listo', urgente: false })).toEqual({
        tipo: 'enviar',
        prioridad: 'NORMAL',
      });
    });

    it('rojo NORMAL -> URGENTE (RN-19)', () => {
      expect(accionAlPedir({ estado: 'pendiente', urgente: false })).toEqual({
        tipo: 'enviar',
        prioridad: 'URGENTE',
      });
    });

    it('rojo URGENTE y ambar: solo un aviso, sin llamada', () => {
      expect(accionAlPedir({ estado: 'pendiente', urgente: true })).toEqual({
        tipo: 'avisar',
        mensaje: 'Ya está como urgente',
      });
      expect(accionAlPedir({ estado: 'preparando', urgente: true })).toEqual({
        tipo: 'avisar',
        mensaje: 'Cocina ya lo está preparando',
      });
    });
  });
});
