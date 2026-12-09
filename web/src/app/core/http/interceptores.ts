import type { HttpInterceptorFn } from '@angular/common/http';
import { errorInterceptor } from './error.interceptor';
import { horaServidorInterceptor } from './hora-servidor.interceptor';
import { idempotenciaInterceptor } from './idempotencia.interceptor';
import { jwtInterceptor } from './jwt.interceptor';
import { reintentoInterceptor } from './reintento.interceptor';

/**
 * Orden: el primero envuelve a los demas. La peticion sale con JWT y Idempotency-Key ya puestos; el reintento va
 * al final (el mas cercano a la red), asi reenvia la misma peticion con la misma clave, y errorInterceptor solo ve
 * el error definitivo (un 503 que se recupero no llega a la pantalla). La hora del servidor se mide pegada a la red:
 * cada intento con su propia ida y vuelta.
 */
export const INTERCEPTORES: HttpInterceptorFn[] = [
  jwtInterceptor,
  idempotenciaInterceptor,
  errorInterceptor,
  reintentoInterceptor,
  horaServidorInterceptor,
];
