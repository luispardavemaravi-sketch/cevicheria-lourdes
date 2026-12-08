import { VIBRACION, vibrar } from './haptica';

describe('vibrar', () => {
  const original = Object.getOwnPropertyDescriptor(navigator, 'vibrate');

  afterEach(() => {
    if (original) {
      Object.defineProperty(navigator, 'vibrate', original);
    } else {
      delete (navigator as { vibrate?: unknown }).vibrate;
    }
  });

  function conVibrate(impl: (p: VibratePattern) => boolean): ReturnType<typeof vi.fn> {
    const espia = vi.fn(impl);
    Object.defineProperty(navigator, 'vibrate', { value: espia, configurable: true });
    return espia;
  }

  it('vibra con el patron de toque por defecto', () => {
    const espia = conVibrate(() => true);

    vibrar();

    expect(espia).toHaveBeenCalledWith(VIBRACION.toque);
  });

  it('usa el patron que se le pide', () => {
    const espia = conVibrate(() => true);

    vibrar(VIBRACION.confirmacion);

    expect(espia).toHaveBeenCalledWith(VIBRACION.confirmacion);
  });

  it('no hace nada si el navegador no ofrece vibracion (iOS)', () => {
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });

    expect(() => vibrar()).not.toThrow();
  });

  it('no propaga el error si el navegador rechaza vibrar', () => {
    conVibrate(() => {
      throw new Error('sin gesto del usuario');
    });

    expect(() => vibrar()).not.toThrow();
  });
});
