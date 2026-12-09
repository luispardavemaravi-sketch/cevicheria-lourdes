import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';

/** Eleccion del usuario en este dispositivo; sin eleccion se sigue al sistema (prefers-color-scheme). */
export type PreferenciaTema = 'claro' | 'oscuro';
/** Lo que se elige en el menu y en el boton del login: 'auto' = seguir al sistema (no se guarda nada). */
export type ModoTema = PreferenciaTema | 'auto';

export const MODOS_TEMA: readonly ModoTema[] = ['claro', 'oscuro', 'auto'];
export const NOMBRE_MODO_TEMA: Record<ModoTema, string> = {
  claro: 'Claro',
  oscuro: 'Oscuro',
  auto: 'Automático',
};
/** Orden del boton del login: cada toque pasa al siguiente. */
const SIGUIENTE: Record<ModoTema, ModoTema> = { auto: 'claro', claro: 'oscuro', oscuro: 'auto' };

export const CLASE_TEMA_OSCURO = 'tema-oscuro';
/** Pantalla de cocina: siempre oscura, sin boton para cambiarla. */
export const CLASE_TEMA_COCINA = 'tema-cocina';
export const CLAVE_TEMA = 'cl.tema';
const CONSULTA_OSCURO = '(prefers-color-scheme: dark)';

function esPreferencia(valor: unknown): valor is PreferenciaTema {
  return valor === 'claro' || valor === 'oscuro';
}

/**
 * Tema de la app (claro u oscuro), aplicado como clase en <html>: asi el fondo de la pagina, la barra de
 * desplazamiento y los dialogos cambian juntos. El oscuro reutiliza los tokens del tema cocina (base.css).
 *
 * Orden: cocina siempre oscuro > eleccion guardada (localStorage, cada acceso en try/catch) > sistema.
 * public/tema.js aplica la misma regla antes del primer pintado; este servicio la mantiene despues
 * (cambios del sistema, del menu y de otras pestanas) y pinta la barra del navegador (theme-color).
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  private readonly documento = inject(DOCUMENT);
  private readonly ventana = this.documento.defaultView;
  private readonly consulta = this.ventana?.matchMedia?.(CONSULTA_OSCURO) ?? null;

  private readonly sistemaOscuro = signal(this.consulta?.matches ?? false);
  /** Eleccion guardada; null = seguir al sistema. */
  readonly preferencia = signal<PreferenciaTema | null>(this.leer());
  readonly modo = computed<ModoTema>(() => this.preferencia() ?? 'auto');
  /** Lo activa el panel de cocina mientras esta abierto. */
  readonly cocina = signal(false);

  readonly oscuro = computed(
    () =>
      this.cocina() ||
      (this.preferencia() ?? (this.sistemaOscuro() ? 'oscuro' : 'claro')) === 'oscuro',
  );

  constructor() {
    const alCambiarSistema = (e: MediaQueryListEvent): void => this.sistemaOscuro.set(e.matches);
    const alCambiarOtraPestana = (e: StorageEvent): void => {
      if (e.key === CLAVE_TEMA || e.key === null) {
        this.preferencia.set(this.leer());
      }
    };
    this.consulta?.addEventListener?.('change', alCambiarSistema);
    this.ventana?.addEventListener('storage', alCambiarOtraPestana);
    inject(DestroyRef).onDestroy(() => {
      this.consulta?.removeEventListener?.('change', alCambiarSistema);
      this.ventana?.removeEventListener('storage', alCambiarOtraPestana);
    });

    effect(() => {
      const raiz = this.documento.documentElement;
      raiz.classList.toggle(CLASE_TEMA_OSCURO, this.oscuro());
      raiz.classList.toggle(CLASE_TEMA_COCINA, this.cocina());
      this.pintarBarraDelNavegador();
    });
  }

  /** Elige el modo en este dispositivo; 'auto' borra la eleccion y vuelve a seguir al sistema. */
  elegir(modo: ModoTema): void {
    this.preferencia.set(modo === 'auto' ? null : modo);
    try {
      if (modo === 'auto') {
        this.ventana?.localStorage.removeItem(CLAVE_TEMA);
      } else {
        this.ventana?.localStorage.setItem(CLAVE_TEMA, modo);
      }
    } catch {
      // Sin almacenamiento el cambio vale hasta recargar.
    }
  }

  /** Boton del login: Automatico -> Claro -> Oscuro -> Automatico. */
  ciclar(): void {
    this.elegir(SIGUIENTE[this.modo()]);
  }

  private leer(): PreferenciaTema | null {
    try {
      const valor = this.ventana?.localStorage.getItem(CLAVE_TEMA);
      return esPreferencia(valor) ? valor : null;
    } catch {
      return null;
    }
  }

  /** La barra de estado del celular toma el color de arriba de la cabecera del tema activo (token, sin hex). */
  private pintarBarraDelNavegador(): void {
    const meta = this.documento.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const color = this.ventana
      ?.getComputedStyle(this.documento.documentElement)
      .getPropertyValue('--color-cabecera-desde')
      .trim();
    if (meta && color) {
      meta.content = color;
    }
  }
}
