import { inject } from '@angular/core';
import { Router, type CanActivateFn, type UrlTree } from '@angular/router';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { AuthStore } from './auth.store';
import type { Rol } from './sesion';

/** Panel de inicio de cada rol tras el login. ADMIN entra por la caja (y cambia a Mozo o Admin desde el menu). */
export const PANEL_POR_ROL: Record<Rol, string> = {
  MOZO: '/mozo',
  COCINA: '/cocina',
  ADMIN: '/caja',
};

function irAlLogin(router: Router, volver: string): UrlTree {
  const esRaiz = volver === '/' || volver === '';
  return router.createUrlTree(['/login'], esRaiz ? {} : { queryParams: { volver } });
}

/**
 * Exige sesion y uno de los roles; ADMIN pasa siempre (RN-16).
 * Sin sesion: al login, recordando a donde iba. Con otro rol: a su propio panel, con un aviso.
 */
export function rolGuard(...roles: readonly Rol[]): CanActivateFn {
  return (_ruta, estado) => {
    const auth = inject(AuthStore);
    const router = inject(Router);
    const rol = auth.rol();
    if (rol === null) {
      return irAlLogin(router, estado.url);
    }
    if (roles.some((r) => auth.tieneRol(r))) {
      return true;
    }
    inject(ToastService).error('Tu rol no tiene acceso a esa pantalla');
    return router.parseUrl(PANEL_POR_ROL[rol]);
  };
}

/** El login solo es para quien no tiene sesion; con sesion va directo a su panel. */
export const invitadoGuard: CanActivateFn = () => {
  const rol = inject(AuthStore).rol();
  return rol === null ? true : inject(Router).parseUrl(PANEL_POR_ROL[rol]);
};

/** Raiz `/`: panel del rol o login. */
export function destinoInicial(): string {
  const rol = inject(AuthStore).rol();
  return rol === null ? '/login' : PANEL_POR_ROL[rol];
}

/** Rol que exige cada panel (las rutas de app.routes.ts). */
const ROL_POR_PANEL: Record<string, Rol> = {
  mozo: 'MOZO',
  cocina: 'COCINA',
  caja: 'ADMIN',
  admin: 'ADMIN',
};

/**
 * A donde ir tras el login: `volver` (la ruta que pidio antes de tener sesion) si es un panel de la app que su rol
 * puede abrir; si no, su panel. Nunca una URL externa ni `//host` (redireccion abierta).
 */
export function destinoTrasLogin(rol: Rol, volver: string | null | undefined): string {
  const area = /^\/([a-z]+)(?:[/?#]|$)/.exec(volver ?? '')?.[1];
  const requerido = area ? ROL_POR_PANEL[area] : undefined;
  return volver && requerido && (rol === requerido || rol === 'ADMIN')
    ? volver
    : PANEL_POR_ROL[rol];
}
