import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import type { HttpInterceptorFn } from '@angular/common/http';
import { AuthStore } from '../auth/auth.store';
import { esDeLaApi, rutaDe, RUTA_LOGIN } from './api';

/** Authorization: Bearer en las peticiones a nuestra API (nunca a otro host, nunca al login). */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthStore).token();
  const origen = inject(DOCUMENT).location?.origin ?? '';
  if (!token || !esDeLaApi(req.url, origen) || rutaDe(req.url) === RUTA_LOGIN) {
    return next(req);
  }
  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};
