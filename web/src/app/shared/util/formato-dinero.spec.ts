import { formatearSoles } from './formato-dinero';

describe('formatearSoles', () => {
  it('formatea montos en soles con dos decimales', () => {
    expect(formatearSoles('42.5')).toMatch(/^S\/\s?42\.50$/);
    expect(formatearSoles(1234)).toMatch(/^S\/\s?1,234\.00$/);
  });

  it('muestra una raya si el monto no es un numero', () => {
    expect(formatearSoles('abc')).toBe('—');
  });
});
