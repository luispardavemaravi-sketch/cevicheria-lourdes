import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type TipoSonido = 'comanda' | 'anulado' | 'aviso-normal' | 'aviso-urgente';

interface Nota {
  readonly hz: number;
  readonly inicio: number;
  readonly duracion: number;
  readonly volumen: number;
  readonly onda: OscillatorType;
}

/**
 * Tonos sintetizados con Web Audio API: cero recursos de internet (CLAUDE.md, regla 15) y diferenciados por tipo
 * de evento en el kiosko de cocina (regla 13).
 */
const PATRONES: Record<TipoSonido, readonly Nota[]> = {
  comanda: [
    { hz: 880, inicio: 0, duracion: 0.12, volumen: 0.18, onda: 'triangle' },
    { hz: 1174.66, inicio: 0.14, duracion: 0.16, volumen: 0.2, onda: 'triangle' },
  ],
  anulado: [
    { hz: 440, inicio: 0, duracion: 0.13, volumen: 0.18, onda: 'sine' },
    { hz: 329.63, inicio: 0.16, duracion: 0.18, volumen: 0.18, onda: 'sine' },
  ],
  'aviso-normal': [
    { hz: 659.25, inicio: 0, duracion: 0.12, volumen: 0.18, onda: 'triangle' },
    { hz: 880, inicio: 0.14, duracion: 0.15, volumen: 0.18, onda: 'triangle' },
  ],
  'aviso-urgente': [
    { hz: 1046.5, inicio: 0, duracion: 0.1, volumen: 0.28, onda: 'sawtooth' },
    { hz: 1046.5, inicio: 0.13, duracion: 0.1, volumen: 0.28, onda: 'sawtooth' },
    { hz: 1318.51, inicio: 0.26, duracion: 0.16, volumen: 0.3, onda: 'sawtooth' },
  ],
};

type VentanaAudio = Window & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

/**
 * Audio de alertas (CLAUDE.md, regla 13). El navegador bloquea el audio hasta un gesto previo. El tiempo real
 * arranca solo, asi que el audio se desbloquea con el primer gesto: el boton "Entrar" del login (`activar()`) o,
 * tras un F5, el primer toque o tecla en la app (un oyente global unico). Mientras siga bloqueado, `bloqueado()`
 * es true y la cabecera ofrece "Activar sonido". Sin soporte (jsdom o navegador sin audio) no suena, nunca lanza
 * y tampoco se considera bloqueado.
 */
@Injectable({ providedIn: 'root' })
export class SonidoService {
  private readonly ventana = inject(DOCUMENT).defaultView as VentanaAudio | null;
  private readonly habilitado = signal(false);
  private readonly corriendo = signal(false);
  private contexto: AudioContext | null = null;
  private readonly soportado: boolean;

  readonly activo = this.habilitado.asReadonly();
  /** El navegador aun no dejo sonar: falta un gesto del usuario. Falso si no hay soporte de audio. */
  readonly bloqueado = computed(() => this.soportado && !this.corriendo());

  constructor() {
    const documento = inject(DOCUMENT);
    this.soportado = !!(this.ventana?.AudioContext ?? this.ventana?.webkitAudioContext);
    if (this.soportado && documento?.addEventListener) {
      const alGesto = (): void => {
        documento.removeEventListener('pointerdown', alGesto, true);
        documento.removeEventListener('keydown', alGesto, true);
        this.activar();
      };
      // Un solo oyente global (una vez): el primer toque o tecla tras un F5 desbloquea el audio.
      documento.addEventListener('pointerdown', alGesto, { capture: true, once: true });
      documento.addEventListener('keydown', alGesto, { capture: true, once: true });
      inject(DestroyRef).onDestroy(() => {
        documento.removeEventListener('pointerdown', alGesto, true);
        documento.removeEventListener('keydown', alGesto, true);
      });
    }
    inject(DestroyRef).onDestroy(() => {
      void this.contexto?.close?.().catch(() => undefined);
      this.contexto = null;
    });
  }

  /** Llamar dentro de un gesto del usuario (Entrar, primer toque, "Activar sonido") para habilitar las alertas. */
  activar(): void {
    this.habilitado.set(true);
    const ctx = this.obtenerContexto();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume?.().then(() => this.corriendo.set(ctx.state === 'running'), () => undefined);
    }
    this.corriendo.set(ctx.state === 'running');
  }

  /** Reproduce el tono del evento si el audio fue activado con un gesto previo. */
  sonar(tipo: TipoSonido): void {
    if (!this.habilitado()) {
      return;
    }
    const ctx = this.obtenerContexto();
    if (!ctx) {
      return;
    }
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume?.().catch(() => undefined);
      }
      const ahora = ctx.currentTime;
      for (const n of PATRONES[tipo]) {
        const osc = ctx.createOscillator();
        const ganancia = ctx.createGain();
        osc.type = n.onda;
        osc.frequency.setValueAtTime(n.hz, ahora + n.inicio);
        ganancia.gain.setValueAtTime(0.001, ahora + n.inicio);
        ganancia.gain.exponentialRampToValueAtTime(n.volumen, ahora + n.inicio + 0.015);
        ganancia.gain.exponentialRampToValueAtTime(0.001, ahora + n.inicio + n.duracion);
        osc.connect(ganancia);
        ganancia.connect(ctx.destination);
        osc.start(ahora + n.inicio);
        osc.stop(ahora + n.inicio + n.duracion + 0.01);
      }
    } catch {
      // El sonido es apoyo operativo: un fallo del navegador nunca debe romper la cola.
    }
  }

  private obtenerContexto(): AudioContext | null {
    if (this.contexto) {
      return this.contexto;
    }
    const Fabrica = this.ventana?.AudioContext ?? this.ventana?.webkitAudioContext;
    if (!Fabrica) {
      return null;
    }
    try {
      const ctx = new Fabrica();
      ctx.addEventListener?.('statechange', () => this.corriendo.set(ctx.state === 'running'));
      this.contexto = ctx;
      return ctx;
    } catch {
      return null;
    }
  }
}
