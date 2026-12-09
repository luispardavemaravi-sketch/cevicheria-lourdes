import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/** Cada cuanto se refresca `ahora` para las esperas ("hace X min"): de sobra para minutos enteros. */
export const TIC_MS = 15_000;
/** Una medicion con mas ida y vuelta que esto no sirve (la red estaba lenta): se descarta. */
const RTT_MAXIMO_MS = 3_000;

/**
 * Hora del servidor (CLAUDE.md, regla 7 del frontend). Sin internet los relojes de las tablets se desfasan: las
 * esperas y los "hace X min" usan la hora del servidor = reloj local + desfase. El desfase se mide con el header
 * `Date` de cada respuesta de la API (horaServidorInterceptor). `Date` tiene resolucion de 1 s: se suma medio
 * segundo y se toma el punto medio de la ida y vuelta.
 */
@Injectable({ providedIn: 'root' })
export class HoraServidor {
  private readonly desfase = signal(0);
  private readonly tic = signal(Date.now());

  /** ms a sumar al reloj local para tener la hora del servidor. */
  readonly desfaseMs = this.desfase.asReadonly();
  /** Hora del servidor en ms, refrescada cada TIC_MS (signal: las vistas se recalculan solas). */
  readonly ahora = computed(() => this.tic() + this.desfase());

  constructor() {
    const intervalo = setInterval(() => this.tic.set(Date.now()), TIC_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(intervalo));
  }

  /** Hora del servidor en este instante (para calculos puntuales, fuera de una vista). */
  ahoraMs(): number {
    return Date.now() + this.desfase();
  }

  /** `encabezadoDate` del servidor; `enviadoMs`/`recibidoMs` del reloj local alrededor de la peticion. */
  medir(encabezadoDate: string | null, enviadoMs: number, recibidoMs: number): void {
    if (!encabezadoDate || recibidoMs - enviadoMs > RTT_MAXIMO_MS) {
      return;
    }
    const servidor = Date.parse(encabezadoDate);
    if (Number.isNaN(servidor)) {
      return;
    }
    const medio = (enviadoMs + recibidoMs) / 2;
    this.desfase.set(Math.round(servidor + 500 - medio));
    this.tic.set(Date.now());
  }
}

/** Minutos enteros transcurridos desde un instante ISO del servidor (nunca negativos). */
export function minutosDesde(instanteIso: string, ahoraServidorMs: number): number {
  const desde = Date.parse(instanteIso);
  return Number.isNaN(desde) ? 0 : Math.max(0, Math.floor((ahoraServidorMs - desde) / 60_000));
}
