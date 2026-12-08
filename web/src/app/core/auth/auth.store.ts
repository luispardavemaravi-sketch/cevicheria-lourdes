import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { esSesion, tieneRol, type Rol, type Sesion } from './sesion';

/** Sesion en localStorage: sobrevive recargas de la tablet y del kiosko (CLAUDE.md, regla 14). */
export const CLAVE_SESION = 'cl.sesion';

/**
 * Estado de la sesion con signals. Nunca registra el token.
 *
 * La expiracion se guarda pero NO se usa para cerrar la sesion en el cliente: sin internet el reloj de una tablet
 * puede ir horas adelantado, y una sesion "vencida" por el reloj local mandaria al usuario al login en bucle. El
 * servidor es quien decide: un 401 cierra la sesion (errorInterceptor). F-06 usa `expiraEn` con la hora del
 * servidor.
 */
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly ventana = inject(DOCUMENT).defaultView;
  private readonly actual = signal<Sesion | null>(this.leer());

  readonly sesion = this.actual.asReadonly();
  readonly autenticado = computed(() => this.actual() !== null);
  readonly token = computed(() => this.actual()?.token ?? null);
  readonly rol = computed<Rol | null>(() => this.actual()?.rol ?? null);
  readonly usuario = computed(() => {
    const s = this.actual();
    return s ? { id: s.usuarioId, nombre: s.nombre } : null;
  });
  readonly expiraEn = computed(() => {
    const s = this.actual();
    return s ? new Date(s.expiraEn) : null;
  });

  constructor() {
    // Otra pestana inicio o cerro sesion: esta la sigue (el kiosko y la caja pueden tener dos abiertas).
    const alCambiar = (evento: StorageEvent): void => {
      if (evento.key === CLAVE_SESION || evento.key === null) {
        this.actual.set(this.leer());
      }
    };
    this.ventana?.addEventListener('storage', alCambiar);
    inject(DestroyRef).onDestroy(() => this.ventana?.removeEventListener('storage', alCambiar));
  }

  iniciar(sesion: Sesion): void {
    this.actual.set(sesion);
    try {
      this.ventana?.localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    } catch {
      // Sin almacenamiento la sesion dura hasta recargar: mejor eso que no dejar entrar.
    }
  }

  /** Logout: borra la sesion de memoria y del dispositivo. */
  cerrar(): void {
    this.actual.set(null);
    try {
      this.ventana?.localStorage.removeItem(CLAVE_SESION);
    } catch {
      // Nada que borrar.
    }
  }

  /** RN-16: ADMIN pasa por cualquier rol. */
  tieneRol(requerido: Rol): boolean {
    const rol = this.rol();
    return rol !== null && tieneRol(rol, requerido);
  }

  private leer(): Sesion | null {
    try {
      const crudo = this.ventana?.localStorage.getItem(CLAVE_SESION);
      if (!crudo) {
        return null;
      }
      const valor: unknown = JSON.parse(crudo);
      return esSesion(valor) ? valor : null;
    } catch {
      return null;
    }
  }
}
