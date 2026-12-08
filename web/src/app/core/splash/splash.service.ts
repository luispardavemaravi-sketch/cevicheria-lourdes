import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

/** Marca de sesion: el splash ya se vio en esta pestana (sobrevive recargas, no cierres). */
export const CLAVE_SPLASH = 'cl.splash-visto';

/**
 * Splash de entrada: solo en la primera carga de la sesion de la pestana. No vuelve al recargar ni al
 * iniciar sesion de nuevo, y nunca aparece con prefers-reduced-motion.
 */
@Injectable({ providedIn: 'root' })
export class SplashService {
  private readonly ventana = inject(DOCUMENT).defaultView;
  readonly visible = signal(this.debeMostrarse());

  terminar(): void {
    this.visible.set(false);
  }

  private debeMostrarse(): boolean {
    const ventana = this.ventana;
    if (!ventana) {
      return false;
    }
    const movimientoReducido =
      typeof ventana.matchMedia !== 'function' ||
      ventana.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      if (movimientoReducido || ventana.sessionStorage.getItem(CLAVE_SPLASH)) {
        return false;
      }
      ventana.sessionStorage.setItem(CLAVE_SPLASH, '1');
      return true;
    } catch {
      // Sin sessionStorage (modo privado estricto): sin splash, que nunca bloquee la entrada.
      return false;
    }
  }
}
