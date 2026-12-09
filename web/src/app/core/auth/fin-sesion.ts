import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from './auth.store';

/**
 * Sesion vencida o revocada (claim "ver" del JWT): limpia la sesion, avisa y va al login. Un solo flujo para el 401
 * de REST (errorInterceptor) y el rechazo del CONNECT de STOMP (TiempoRealService).
 */
@Injectable({ providedIn: 'root' })
export class FinSesion {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  terminar(): void {
    if (!this.auth.autenticado()) {
      return;
    }
    this.auth.cerrar();
    this.toast.aviso('Tu sesión terminó. Vuelve a ingresar');
    void this.router.navigateByUrl('/login');
  }
}
