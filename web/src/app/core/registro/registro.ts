/**
 * Unico punto donde la app escribe en la consola (el lint prohibe console.* en el resto). Solo advertencias de
 * diagnostico sin datos sensibles: nunca JWT, PIN ni cuerpos de mensajes (pueden traer nombres de clientes).
 */
export function advertir(mensaje: string, detalle?: string): void {
  // eslint-disable-next-line no-console -- registro centralizado (ver comentario del archivo)
  console.warn(`[Cevichería] ${mensaje}${detalle ? `: ${detalle}` : ''}`);
}
