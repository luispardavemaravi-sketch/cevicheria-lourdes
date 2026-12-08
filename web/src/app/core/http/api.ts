/** Prefijo de la API. Mismo origen: Nginx (y el proxy de `ng serve`) lo envian a Spring. */
export const API = '/api/v1';

export const RUTA_LOGIN = `${API}/auth/login`;

/** Ruta sin origen ni query: `http://192.168.1.10/api/v1/x?y=1` -> `/api/v1/x`. */
export function rutaDe(url: string): string {
  const sinOrigen = url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]+/i, '');
  return sinOrigen.split(/[?#]/, 1)[0] ?? '';
}

/**
 * Solo las rutas de nuestra API, en el mismo origen. Una URL absoluta a otro host nunca recibe el JWT.
 * `origen` es el de la pagina (window.location.origin).
 */
export function esDeLaApi(url: string, origen: string): boolean {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url) && !url.startsWith(`${origen}/`)) {
    return false;
  }
  return rutaDe(url).startsWith('/api/');
}
