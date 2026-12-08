import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type Tema = 'claro' | 'cocina';

export const CLASE_TEMA_COCINA = 'tema-cocina';

/**
 * Tema de la app. 'cocina' (oscuro, pantalla fija) se aplica en <html>: asi el fondo de la pagina, la barra de
 * desplazamiento y los dialogos cambian juntos, no solo los componentes.
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly documento = inject(DOCUMENT);
  readonly tema = signal<Tema>('claro');

  constructor() {
    effect(() => {
      this.documento.documentElement.classList.toggle(CLASE_TEMA_COCINA, this.tema() === 'cocina');
    });
  }

  alternar(): void {
    this.tema.update((t) => (t === 'cocina' ? 'claro' : 'cocina'));
  }
}
