import type { Rol, Sesion } from '../app/core/auth/sesion';

/** Sesiones de prueba (specs). El token no es un JWT real: el front nunca lo decodifica. */
export function sesionDe(rol: Rol, nombre = 'Diego'): Sesion {
  return {
    token: `jwt.${rol.toLowerCase()}`,
    usuarioId: 7,
    nombre,
    rol,
    expiraEn: '2026-12-08T23:00:00Z',
  };
}

export const SESION_MOZO = sesionDe('MOZO');
