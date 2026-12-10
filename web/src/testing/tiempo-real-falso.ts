type Oyente = (m: unknown) => void;

/**
 * Tiempo real falso para specs de pantallas: la prueba decide cuando llega un evento (`emitir`) o una
 * resincronizacion. Se provee como `{ provide: TiempoRealService, useValue: new TiempoRealFalso() }`.
 */
export class TiempoRealFalso {
  readonly oyentes = new Map<string, Oyente>();
  private readonly oyentesResincronizar = new Set<() => void>();
  resincronizar: (() => void) | null = null;

  escuchar(topico: string, oyente: Oyente): () => void {
    this.oyentes.set(topico, oyente);
    return () => this.oyentes.delete(topico);
  }

  alResincronizar(oyente: () => void): () => void {
    this.oyentesResincronizar.add(oyente);
    this.resincronizar = () => {
      for (const fn of this.oyentesResincronizar) fn();
    };
    return () => {
      this.oyentesResincronizar.delete(oyente);
      if (this.oyentesResincronizar.size === 0) {
        this.resincronizar = null;
      }
    };
  }

  emitir(topico: string, mensaje: unknown): void {
    this.oyentes.get(topico)?.(mensaje);
  }
}
