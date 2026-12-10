import { HttpErrorResponse } from '@angular/common/http';
import type { Rol } from '../../../../core/auth/sesion';
import { leerProblema } from '../../../../core/errores/problema';
import { API } from '../../../../core/http/api';

/** HU-02: gestion de usuarios (ADMIN). */
export const RUTA_USUARIOS = `${API}/usuarios`;
export const RUTA_USUARIOS_LISTA = `${API}/usuarios?size=100`;
export const rutaUsuario = (id: number) => `${API}/usuarios/${id}`;

export const MAX_NOMBRE_USUARIO = 60;
export const MAX_USERNAME = 30;
export const LONGITUD_PIN = 4;

export interface UsuarioItem {
  readonly id: number;
  readonly nombre: string;
  readonly username: string;
  readonly rol: Rol;
  readonly activo: boolean;
}

export interface CrearUsuarioPayload {
  readonly nombre: string;
  readonly username: string;
  readonly pin: string;
  readonly rol: Rol;
}

export interface ActualizarUsuarioPayload {
  readonly activo?: boolean;
  readonly pin?: string;
  readonly rol?: Rol;
}

export const ROLES_USUARIO: readonly {
  readonly valor: Rol;
  readonly etiqueta: string;
  readonly descripcion: string;
}[] = [
  { valor: 'MOZO', etiqueta: 'Mozo', descripcion: 'Mesas, pedidos y entregas' },
  { valor: 'COCINA', etiqueta: 'Cocina', descripcion: 'Cola, porciones y avisos' },
  { valor: 'ADMIN', etiqueta: 'Administrador', descripcion: 'Caja, anulaciones y usuarios' },
];

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;
const ROLES_VALIDOS: readonly string[] = ['ADMIN', 'MOZO', 'COCINA'];

/** `parse` de UsuarioResponse. */
export function leerUsuario(json: unknown): UsuarioItem {
  if (
    !esObjeto(json) ||
    typeof json['id'] !== 'number' ||
    typeof json['nombre'] !== 'string' ||
    typeof json['username'] !== 'string' ||
    typeof json['rol'] !== 'string' ||
    !ROLES_VALIDOS.includes(json['rol']) ||
    typeof json['activo'] !== 'boolean'
  ) {
    throw new Error('La API no devolvio un usuario valido');
  }
  return {
    id: json['id'],
    nombre: json['nombre'],
    username: json['username'],
    rol: json['rol'] as Rol,
    activo: json['activo'],
  };
}

/** `parse` de GET /usuarios?size=100. */
export function leerUsuarios(json: unknown): UsuarioItem[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /usuarios no devolvio una pagina');
  }
  return json['contenido'].map(leerUsuario);
}

export function etiquetaRol(rol: Rol): string {
  return ROLES_USUARIO.find((r) => r.valor === rol)?.etiqueta ?? rol;
}

export function normalizarUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function esPinValido(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

/** Indica si el backend rechazo el cambio por ser el ultimo ADMIN activo (HU-02). */
export function esUltimoAdmin(error: unknown): boolean {
  return (
    error instanceof HttpErrorResponse &&
    error.status === 409 &&
    leerProblema(error)?.code === 'ULTIMO_ADMIN'
  );
}
