import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Router, RouterOutlet } from '@angular/router';
import { LucideLogOut } from '@lucide/angular';
import { Cabecera } from '../../shared/ui/cabecera/cabecera';
import { IndicadorConexion } from '../../shared/ui/indicador-conexion/indicador-conexion';
import { AuthStore } from '../auth/auth.store';
import { anunciar } from '../realtime/anuncios';
import { ConexionService } from '../realtime/conexion.service';
import { TOPICOS } from '../realtime/contrato-ws';
import { TiempoRealService } from '../realtime/tiempo-real.service';
import { TemaService } from '../tema/tema.service';
import { ActivarSonido } from './activar-sonido';
import { MenuCuenta } from './menu-cuenta';
import { NavPaneles } from './nav-paneles';
import { PantallaCompleta } from './pantalla-completa';
export type Area = 'mozo' | 'cocina' | 'caja' | 'admin';

const SUBTITULO: Record<Area, string> = {
  mozo: 'Mozo',
  cocina: 'Cocina',
  caja: 'Caja',
  admin: 'Administración',
};

/** Breakpoint `xl` de Tailwind (80 rem / 1280 px): desde aqui las pestanas de area caben en la cabecera sin colisionar. */
const CONSULTA_XL = '(min-width: 80rem)';

/**
 * Marco de cada panel por rol: cabecera con marca, area, conexion, usuario y Salir; pestanas de paneles para ADMIN
 * (dentro de la cabecera desde `lg`, en una barra compacta debajo en celular); y el contenido, acotado a
 * `max-w-7xl` y centrado para que en un monitor ultrawide nada se estire de borde a borde (cocina, kiosko, usa todo
 * el ancho). El area llega por `data` de la ruta (withComponentInputBinding).
 *
 * El tiempo real arranca solo al montarse el panel con sesion (tras el login o al recargar); el audio se
 * desbloquea con el primer gesto (`SonidoService`) y, mientras siga bloqueado, la cabecera ofrece "Activar sonido".
 * El avatar abre el menu de cuenta con el tema del dispositivo, salvo en cocina (siempre oscuro).
 */
@Component({
  selector: 'app-layout-panel',
  imports: [
    RouterOutlet,
    MenuCuenta,
    Cabecera,
    IndicadorConexion,
    ActivarSonido,
    PantallaCompleta,
    NavPaneles,
    LucideLogOut,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col bg-fondo' },
  template: `
    <a
      href="#contenido"
      class="sr-only rounded-xl bg-superficie px-4 py-3 font-semibold text-enlace shadow-elevada focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >Saltar al contenido</a
    >
    <app-cabecera [subtitulo]="subtitulo()" [completo]="area() === 'cocina'">
      @if (esAdmin() && ancha()) {
        <app-nav-paneles cabeceraNav variante="cabecera" />
      }
      <app-activar-sonido />
      @if (area() === 'cocina') {
        <app-pantalla-completa />
      }
      <app-indicador-conexion [estado]="conexion.estado()" />
      @if (usuario()) {
        <app-menu-cuenta [conTema]="area() !== 'cocina'" />
      }
      <button
        type="button"
        class="press inline-flex min-h-toque min-w-toque items-center justify-center gap-2 rounded-xl px-3 font-semibold text-white ring-1 ring-vidrio-borde hover:bg-vidrio"
        (click)="salir()"
      >
        <svg lucideLogOut class="size-5 shrink-0" aria-hidden="true"></svg>
        <span class="sr-only sm:not-sr-only">Salir</span>
      </button>
    </app-cabecera>

    @if (esAdmin() && !ancha()) {
      <app-nav-paneles variante="barra" />
    }

    <main
      id="contenido"
      tabindex="-1"
      class="flex w-full flex-1 flex-col gap-5 px-seguro py-4 lg:px-8 lg:py-5"
      [class]="area() === 'cocina' ? '' : 'mx-auto max-w-7xl'"
    >
      <!-- Lo ultimo que llego en vivo, para el lector de pantalla (regla 11). -->
      <p class="sr-only" aria-live="polite" data-testid="anuncio-tiempo-real">{{ anuncio() }}</p>
      <router-outlet />
    </main>
  `,
})
export class LayoutPanel {
  readonly area = input<Area>('mozo');

  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly tema = inject(TemaService);
  protected readonly conexion = inject(ConexionService);
  protected readonly tiempoReal = inject(TiempoRealService);
  protected readonly anuncio = signal('');
  protected readonly ancha = signal(false);

  protected readonly subtitulo = computed(() => SUBTITULO[this.area()]);
  protected readonly usuario = this.auth.usuario;
  protected readonly esAdmin = computed(() => this.auth.rol() === 'ADMIN');

  constructor() {
    effect(() => this.tema.cocina.set(this.area() === 'cocina'));
    // Tiempo real automatico: al montarse el panel con sesion (login o recarga). Idempotente.
    this.tiempoReal.iniciar();
    const dejar = TOPICOS.map((topico) =>
      this.tiempoReal.escuchar(topico, (mensaje) => this.anuncio.set(anunciar(topico, mensaje))),
    );

    const consulta = inject(DOCUMENT).defaultView?.matchMedia?.(CONSULTA_XL);
    const alCambiar = (): void => this.ancha.set(!!consulta?.matches);
    alCambiar();
    consulta?.addEventListener?.('change', alCambiar);

    inject(DestroyRef).onDestroy(() => {
      this.tema.cocina.set(false);
      dejar.forEach((d) => d());
      consulta?.removeEventListener?.('change', alCambiar);
    });
  }

  protected salir(): void {
    this.tiempoReal.detener();
    this.auth.cerrar();
    void this.router.navigateByUrl('/login');
  }
}