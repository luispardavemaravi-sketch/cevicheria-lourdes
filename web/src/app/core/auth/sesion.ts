export type Rol = 'ADMIN' | 'MOZO' | 'COCINA';

export const ROLES: readonly Rol[] = ['ADMIN', 'MOZO', 'COCINA'];

/** Lo que devuelve POST /auth/login (LoginResponse), sin el campo `tipo`. */
export interface Sesion {
  readonly token: string;
  readonly usuarioId: number;
  readonly nombre: string;
  readonly rol: Rol;
  /** Instante ISO-8601 del servidor. */
  readonly expiraEn: string;
}

/** Nombre visible del rol (cabecera, menus). */
export const NOMBRE_ROL: Record<Rol, string> = {
  ADMIN: 'Administración',
  MOZO: 'Mozo',
  COCINA: 'Cocina',
};

/** RN-16: ADMIN tiene todo lo de MOZO y de COCINA; MOZO y COCINA no se heredan entre si. */
export function tieneRol(rolUsuario: Rol, requerido: Rol): boolean {
  return rolUsuario === requerido || rolUsuario === 'ADMIN';
}

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === 'string' && (ROLES as readonly string[]).includes(valor);
}

/** Valida lo leido de localStorage: un valor viejo o manipulado no debe romper la app. */
export function esSesion(valor: unknown): valor is Sesion {
  if (typeof valor !== 'object' || valor === null) {
    return false;
  }
  const v = valor as Record<string, unknown>;
  return (
    typeof v['token'] === 'string' &&
    v['token'].length > 0 &&
    typeof v['usuarioId'] === 'number' &&
    typeof v['nombre'] === 'string' &&
    esRol(v['rol']) &&
    typeof v['expiraEn'] === 'string' &&
    !Number.isNaN(Date.parse(v['expiraEn']))
  );
}
