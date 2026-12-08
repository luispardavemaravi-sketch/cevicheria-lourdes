/**
 * Formato de soles (CLAUDE.md, regla 3 del frontend): el front no calcula dinero, solo lo muestra.
 * El backend envia montos como texto decimal ("42.50") o numero; aqui solo se formatean.
 */
const SOLES = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

export function formatearSoles(monto: string | number): string {
  const valor = typeof monto === 'number' ? monto : Number(monto);
  return Number.isFinite(valor) ? SOLES.format(valor) : '—';
}
