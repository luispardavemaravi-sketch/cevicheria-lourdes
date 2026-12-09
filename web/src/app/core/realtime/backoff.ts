/** Primer reintento a 1 s; cada fallo seguido duplica la espera hasta el tope de 30 s. */
export const ESPERA_INICIAL_MS = 1_000;
export const ESPERA_MAXIMA_MS = 30_000;
/** Jitter de ±20 %: si se cae el wifi del local, las 5 tablets no reconectan todas en el mismo milisegundo. */
export const JITTER = 0.2;

/**
 * Espera antes del reintento numero `intento` (0 = primer reintento): 1 s, 2 s, 4 s, 8 s, 16 s, 30 s, 30 s...
 * con jitter, sin pasar nunca del tope ni bajar de 1 s. `aleatorio` se inyecta en las pruebas.
 */
export function esperaDeReconexion(intento: number, aleatorio: () => number = Math.random): number {
  const base = Math.min(ESPERA_MAXIMA_MS, ESPERA_INICIAL_MS * 2 ** Math.max(0, intento));
  const conJitter = base * (1 - JITTER + 2 * JITTER * aleatorio());
  return Math.round(Math.min(ESPERA_MAXIMA_MS, Math.max(ESPERA_INICIAL_MS, conJitter)));
}
