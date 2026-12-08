import { uuidV4 } from './uuid';

describe('uuidV4', () => {
  it('genera UUID v4 canonicos (los acepta el IdempotenciaFilter) y distintos', () => {
    const claves = Array.from({ length: 200 }, () => uuidV4());

    for (const clave of claves) {
      expect(clave).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    }
    expect(new Set(claves).size).toBe(claves.length);
  });

  it('usa crypto.getRandomValues (crypto.randomUUID no existe por HTTP)', () => {
    const espia = vi.spyOn(crypto, 'getRandomValues');

    uuidV4();

    expect(espia).toHaveBeenCalledOnce();
    espia.mockRestore();
  });
});
