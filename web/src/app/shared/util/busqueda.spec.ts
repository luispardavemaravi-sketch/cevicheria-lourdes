import { coincideBusqueda, normalizarBusqueda } from './busqueda';

describe('busqueda', () => {
  it('normaliza acentos, mayusculas y espacios', () => {
    expect(normalizarBusqueda('  Cevichería   MIXTA ')).toBe('cevicheria mixta');
  });

  it('coincide sin acentos ni mayusculas y ignora textos nulos', () => {
    expect(coincideBusqueda('JOSE', 'Para llevar · José', null)).toBe(true);
    expect(coincideBusqueda('mesa 3', 'Mesa 3')).toBe(true);
    expect(coincideBusqueda('mesa 4', 'Mesa 3', undefined)).toBe(false);
  });

  it('una consulta vacia deja pasar todo', () => {
    expect(coincideBusqueda('   ', 'cualquier cosa')).toBe(true);
  });
});
