/**
 * Vibracion corta para confirmar acciones (CLAUDE.md, regla 13 del frontend).
 * Solo si el navegador la ofrece: iOS no tiene navigator.vibrate y ahi simplemente no pasa nada.
 */
export const VIBRACION = {
  /** Tecla o toque comun. */
  toque: 10,
  /** Accion confirmada (pedido enviado, cobro registrado). */
  confirmacion: [15, 40, 15],
  /** Algo salio mal: mas largo, para que se note sin mirar. */
  error: [40, 60, 40],
} as const satisfies Record<string, VibratePattern>;

export function vibrar(patron: VibratePattern = VIBRACION.toque): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return;
  }
  try {
    navigator.vibrate(patron);
  } catch {
    // Algunos navegadores lanzan si la pagina aun no recibio un gesto del usuario: la vibracion es opcional.
  }
}
