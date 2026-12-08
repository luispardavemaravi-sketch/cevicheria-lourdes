import { Injectable, computed, signal } from '@angular/core';

/**
 * Pila de dialogos modales abiertos.
 *
 * Con un <dialog> modal abierto, el navegador deja inerte todo lo que esta fuera de el (ni siquiera un popover
 * mostrado despues se puede tocar). Por eso cada dialogo lleva su propio <app-toasts ambito="dialogo"> y solo
 * muestra toasts el que esta arriba de la pila; sin dialogos abiertos, los muestra el contenedor de la raiz.
 */
@Injectable({ providedIn: 'root' })
export class CapaSuperiorService {
  private readonly pila = signal<readonly number[]>([]);
  private siguienteId = 1;

  /** Id del dialogo abierto mas reciente, o null si no hay ninguno. */
  readonly superior = computed(() => this.pila().at(-1) ?? null);

  nuevoId(): number {
    return this.siguienteId++;
  }

  abrir(id: number): void {
    this.pila.update((p) => [...p.filter((x) => x !== id), id]);
  }

  cerrar(id: number): void {
    this.pila.update((p) => p.filter((x) => x !== id));
  }
}
