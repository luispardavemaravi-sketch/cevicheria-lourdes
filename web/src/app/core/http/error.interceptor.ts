import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from '../auth/auth.store';
import { mensajeDeError } from '../errores/mensajes';
import { rutaDe, RUTA_LOGIN } from './api';

/**
 * 401 -> sesion vencida o revocada: limpia la sesion y va al login (salvo el 401 del propio login, que es
 * "PIN incorrecto" y lo muestra la pantalla). 403 -> toast, sin cerrar sesion. El error sigue su camino: cada
 * pantalla decide que mostrar con `mensajeDeError`. Los 503 llegan aqui solo cuando se agotaron los reintentos.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  const toast = inject(ToastService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse) {
        if (error.status === 401 && rutaDe(req.url) !== RUTA_LOGIN && auth.autenticado()) {
          auth.cerrar();
          toast.aviso('Tu sesión terminó. Vuelve a ingresar');
          void router.navigateByUrl('/login');
        } else if (error.status === 403) {
          toast.error(mensajeDeError(error));
        }
      }
      return throwError(() => error);
    }),
  );
};
