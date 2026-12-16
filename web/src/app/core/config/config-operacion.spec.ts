import { validarConfig } from './config-operacion';

describe('validarConfig', () => {
  const valida = {
    cocinaEsperaAmbarMin: 10,
    cocinaEsperaRojoMin: 20,
    avisoListoVisibleSeg: 30,
    tiempoRealRuta: '/ws',
    yapeTitular: 'Cevichería Lourdes',
    yapeNumero: '999 888 777',
    yapeQrRuta: '/qr-yape.png',
  };

  it('acepta una configuracion completa y coherente', () => {
    expect(validarConfig(valida)).toEqual(valida);
  });

  it('sin tiempoRealRuta ni campos Yape usa los valores por defecto', () => {
    const minima = {
      cocinaEsperaAmbarMin: 10,
      cocinaEsperaRojoMin: 20,
      avisoListoVisibleSeg: 30,
    };
    expect(validarConfig(minima)).toEqual({
      ...minima,
      tiempoRealRuta: '/ws',
      yapeTitular: '',
      yapeNumero: '',
      yapeQrRuta: '/qr-yape.png',
    });
  });

  it('ignora campos de mas y recorta espacios en titular y numero Yape', () => {
    expect(
      validarConfig({
        ...valida,
        yapeTitular: '  Cevichería Lourdes  ',
        yapeNumero: ' 999 888 777 ',
        otro: 'x',
      }),
    ).toEqual(valida);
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
    ['una URL con host en tiempoRealRuta', { ...valida, tiempoRealRuta: 'ws://otro/ws' }],
    ['una query string en tiempoRealRuta', { ...valida, tiempoRealRuta: '/ws?token=x' }],
    ['una ruta relativa en tiempoRealRuta', { ...valida, tiempoRealRuta: 'ws' }],
    ['una URL con host en yapeQrRuta', { ...valida, yapeQrRuta: 'https://otro/qr.png' }],
    ['una query string en yapeQrRuta', { ...valida, yapeQrRuta: '/qr-yape.png?v=1' }],
    ['parent traversal en yapeQrRuta', { ...valida, yapeQrRuta: '/../qr-yape.png' }],
    ['yapeTitular no texto', { ...valida, yapeTitular: 123 }],
    ['yapeNumero no texto', { ...valida, yapeNumero: 999888777 }],
  ])('rechaza %s', (_caso, json) => {
    expect(validarConfig(json)).toBeNull();
  });
});
