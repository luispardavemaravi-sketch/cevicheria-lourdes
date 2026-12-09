import { HttpErrorResponse, HttpResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';
import { HoraServidor } from '../tiempo/hora-servidor';
import { esDeLaApi } from './api';

/** Mide el desfase con el header `Date` de cada respuesta de la API, tambien de las de error. */
export const horaServidorInterceptor: HttpInterceptorFn = (req, next) => {
  if (!esDeLaApi(req.url, location.origin)) {
    return next(req);
  }
  const hora = inject(HoraServidor);
  const enviado = Date.now();
  return next(req).pipe(
    tap({
      next: (evento) => {
        if (evento instanceof HttpResponse) {
          hora.medir(evento.headers.get('Date'), enviado, Date.now());
        }
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status !== 0) {
          hora.medir(error.headers.get('Date'), enviado, Date.now());
        }
      },
    }),
  );
};
