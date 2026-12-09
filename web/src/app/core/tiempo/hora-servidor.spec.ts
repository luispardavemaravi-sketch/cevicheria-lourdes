import { TestBed } from '@angular/core/testing';
import { HoraServidor, minutosDesde } from './hora-servidor';

describe('HoraServidor', () => {
  let hora: HoraServidor;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T15:00:00.000Z'));
    hora = TestBed.inject(HoraServidor);
  });

  afterEach(() => vi.useRealTimers());

  it('sin medicion usa el reloj local', () => {
    expect(hora.desfaseMs()).toBe(0);
    expect(hora.ahoraMs()).toBe(Date.parse('2026-12-08T15:00:00.000Z'));
  });

  it('con la tablet 5 min adelantada, la hora sale del header Date del servidor', () => {
    const local = Date.now();
    // El servidor va 5 min atras; ida y vuelta de 200 ms.
    hora.medir('Tue, 08 Dec 2026 14:55:00 GMT', local - 200, local);

    // 14:55:00 + 0,5 s (resolucion de Date) frente al punto medio local (15:00:00 - 0,1 s).
    expect(hora.desfaseMs()).toBe(-299_400);
    expect(new Date(hora.ahoraMs()).toISOString()).toBe('2026-12-08T14:55:00.600Z');
  });

  it('descarta mediciones sin header, invalidas o con la red muy lenta', () => {
    const local = Date.now();
    hora.medir(null, local, local);
    hora.medir('no es fecha', local, local);
    hora.medir('Tue, 08 Dec 2026 14:00:00 GMT', local - 5_000, local);

    expect(hora.desfaseMs()).toBe(0);
  });

  it('`ahora` avanza solo, cada 15 s', () => {
    const antes = hora.ahora();
    vi.advanceTimersByTime(15_000);
    expect(hora.ahora()).toBe(antes + 15_000);
  });
});

describe('minutosDesde', () => {
  const ahora = Date.parse('2026-12-08T15:00:00Z');

  it('cuenta minutos enteros', () => {
    expect(minutosDesde('2026-12-08T14:41:30Z', ahora)).toBe(18);
  });

  it('nunca da negativos (reloj del servidor un poco atras del instante) ni rompe con basura', () => {
    expect(minutosDesde('2026-12-08T15:00:20Z', ahora)).toBe(0);
    expect(minutosDesde('ayer', ahora)).toBe(0);
  });
});
