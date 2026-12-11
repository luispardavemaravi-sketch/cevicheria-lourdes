import { effect, untracked, type Signal } from '@angular/core';

export interface RecursoRecargable {
  readonly isLoading: Signal<boolean>;
  reload(): boolean;
}

/**
 * Envuelve `recurso.reload()` para eventos en vivo (WebSocket): Angular `httpResource.reload()`
 * devuelve `false` y descarta la llamada cuando ya hay una carga en curso. Si llega otro evento
 * en medio de una peticion, programa exactamente una recarga al concluir para no perder cambios
 * confirmados en segundo plano durante una rafaga.
 */
export function recargaEnCola(recurso: RecursoRecargable): () => void {
  let pendiente = false;

  effect(() => {
    if (!recurso.isLoading() && pendiente) {
      pendiente = false;
      untracked(() => recurso.reload());
    }
  });

  return () => {
    if (!recurso.reload() && recurso.isLoading()) {
      pendiente = true;
    }
  };
}
