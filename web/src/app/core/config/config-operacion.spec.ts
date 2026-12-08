import { validarConfig } from './config-operacion';

describe('validarConfig', () => {
  const valida = { cocinaEsperaAmbarMin: 10, cocinaEsperaRojoMin: 20, avisoListoVisibleSeg: 30 };

  it('acepta una configuracion completa y coherente', () => {
    expect(validarConfig(valida)).toEqual(valida);
  });

  it('ignora campos de mas', () => {
    expect(validarConfig({ ...valida, otro: 'x' })).toEqual(valida);
  });

  it.each([
    ['null', null],
    ['un texto', 'hola'],
    ['un campo faltante', { cocinaEsperaAmbarMin: 10, cocinaEsperaRojoMin: 20 }],
    ['un numero como texto', { ...valida, cocinaEsperaAmbarMin: '10' }],
    ['un decimal', { ...valida, avisoListoVisibleSeg: 2.5 }],
    ['un cero', { ...valida, avisoListoVisibleSeg: 0 }],
    ['un negativo', { ...valida, cocinaEsperaAmbarMin: -1 }],
    ['ambar igual a rojo', { ...valida, cocinaEsperaAmbarMin: 20 }],
    ['ambar mayor que rojo', { ...valida, cocinaEsperaAmbarMin: 25 }],
  ])('rechaza %s', (_caso, json) => {
    expect(validarConfig(json)).toBeNull();
  });
});
