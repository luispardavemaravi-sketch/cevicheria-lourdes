import { rutaDe } from './api';

/**
 * Copia de `RutasIdempotentes.PLANTILLAS` del backend (issue #14): los POST que exigen Idempotency-Key.
 * Si el backend agrega una, se agrega aqui (el backend responde 400 IDEMPOTENCY_KEY_REQUERIDA si falta).
 */
export const PLANTILLAS_IDEMPOTENTES: readonly string[] = [
  '/api/v1/pedidos/mesa',
  '/api/v1/pedidos/para-llevar',
  '/api/v1/cuentas/{id}/pedidos',
  '/api/v1/cuentas/{id}/taper',
  '/api/v1/cuentas/{id}/pagos',
  '/api/v1/gastos',
];

const PATRONES = PLANTILLAS_IDEMPOTENTES.map(
  (plantilla) => new RegExp(`^${plantilla.replace(/\{[^}]+\}/g, '[^/]+')}/?$`),
);

export function esRutaIdempotente(metodo: string, url: string): boolean {
  if (metodo.toUpperCase() !== 'POST') {
    return false;
  }
  const ruta = rutaDe(url);
  return PATRONES.some((p) => p.test(ruta));
}
