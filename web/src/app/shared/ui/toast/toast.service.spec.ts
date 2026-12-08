import { TestBed } from '@angular/core/testing';
import { DURACION_POR_TIPO, MAXIMO_TOASTS, ToastService } from './toast.service';

describe('ToastService', () => {
  let servicio: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    servicio = TestBed.inject(ToastService);
  });

  afterEach(() => vi.useRealTimers());

  it('agrega un toast con su tipo y mensaje', () => {
    servicio.exito('Pedido enviado a cocina');

    expect(servicio.toasts()).toEqual([
      expect.objectContaining({ tipo: 'exito', mensaje: 'Pedido enviado a cocina' }),
    ]);
  });

  it('cierra cada toast al cumplirse la duracion de su tipo', () => {
    servicio.exito('ok');
    servicio.error('fallo');

    vi.advanceTimersByTime(DURACION_POR_TIPO.exito);
    expect(servicio.toasts().map((t) => t.tipo)).toEqual(['error']);

    vi.advanceTimersByTime(DURACION_POR_TIPO.error - DURACION_POR_TIPO.exito);
    expect(servicio.toasts()).toEqual([]);
  });

  it('respeta una duracion propia y 0 significa que no se cierra solo', () => {
    servicio.info('largo', { duracionMs: 10_000 });
    servicio.info('fijo', { duracionMs: 0 });

    vi.advanceTimersByTime(9_999);
    expect(servicio.toasts()).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(servicio.toasts().map((t) => t.mensaje)).toEqual(['fijo']);
    vi.advanceTimersByTime(60_000);
    expect(servicio.toasts()).toHaveLength(1);
  });

  it(`muestra como maximo ${MAXIMO_TOASTS} y descarta el mas antiguo`, () => {
    ['uno', 'dos', 'tres', 'cuatro'].forEach((m) => servicio.info(m));

    expect(servicio.toasts().map((t) => t.mensaje)).toEqual(['dos', 'tres', 'cuatro']);
  });

  it('cerrar a mano cancela el temporizador sin afectar a los demas', () => {
    const id = servicio.info('uno');
    servicio.info('dos');

    servicio.cerrar(id);

    expect(servicio.toasts().map((t) => t.mensaje)).toEqual(['dos']);
  });

  it('ejecutar la accion la llama una sola vez y cierra el toast', () => {
    const deshacer = vi.fn();
    const id = servicio.info('Mesa 4 lista', { accion: { texto: 'Deshacer', ejecutar: deshacer } });

    servicio.ejecutarAccion(id);
    servicio.ejecutarAccion(id);

    expect(deshacer).toHaveBeenCalledTimes(1);
    expect(servicio.toasts()).toEqual([]);
  });
});
