import { HttpErrorResponse, type HttpInterceptorFn, type HttpRequest } from '@angular/common/http';
import { retry, throwError, timer } from 'rxjs';
import { ENCABEZADO_IDEMPOTENCIA } from './idempotencia.interceptor';

export const MAXIMO_REINTENTOS = 4;
const ESPERA_BASE_MS = 1_000;
const ESPERA_MAXIMA_MS = 30_000;

/** Metodos idempotentes por HTTP. PATCH no: repetir un "marcar LISTO" no es seguro por definicion. */
const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE']);

/**
 * 503 (API reiniciando o base caida; Nginx convierte 502/504 en 503) -> reintento con backoff exponencial,
 * respetando Retry-After, sin cerrar sesion. Un POST/PATCH solo se reintenta si lleva Idempotency-Key
 * (CLAUDE.md, regla 4): sin clave, repetirlo podria duplicar un pedido o un cobro.
 */
export const reintentoInterceptor: HttpInterceptorFn = (req, next) => {
  if (!esReintentable(req)) {
    return next(req);
  }
  return next(req).pipe(
    retry({
      count: MAXIMO_REINTENTOS,
      delay: (error: unknown, intento: number) =>
        error instanceof HttpErrorResponse && error.status === 503
          ? timer(esperaMs(error, intento))
          : throwError(() => error),
    }),
  );
};

function esReintentable(req: HttpRequest<unknown>): boolean {
  return METODOS_SEGUROS.has(req.method) || req.headers.has(ENCABEZADO_IDEMPOTENCIA);
}

/** Retry-After (segundos o fecha HTTP) si viene; si no, 1 s, 2 s, 4 s, 8 s. Nunca mas de 30 s. */
export function esperaMs(error: HttpErrorResponse, intento: number, ahora = Date.now()): number {
  const retryAfter = error.headers?.get('Retry-After');
  if (retryAfter) {
    const segundos = Number(retryAfter);
    if (Number.isFinite(segundos) && segundos >= 0) {
      return Math.min(segundos * 1_000, ESPERA_MAXIMA_MS);
    }
    const fecha = Date.parse(retryAfter);
    if (!Number.isNaN(fecha)) {
      return Math.min(Math.max(fecha - ahora, 0), ESPERA_MAXIMA_MS);
    }
  }
  return Math.min(ESPERA_BASE_MS * 2 ** (intento - 1), ESPERA_MAXIMA_MS);
}
