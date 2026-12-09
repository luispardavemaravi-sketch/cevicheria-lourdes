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
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LucideClipboardList, LucideLogOut, LucideSettings, LucideWallet } from '@lucide/angular';
import { Cabecera } from '../../shared/ui/cabecera/cabecera';
import { IndicadorConexion } from '../../shared/ui/indicador-conexion/indicador-conexion';
import { AuthStore } from '../auth/auth.store';
import { anunciar } from '../realtime/anuncios';
import { ConexionService } from '../realtime/conexion.service';
import { TOPICOS } from '../realtime/contrato-ws';
import { TiempoRealService } from '../realtime/tiempo-real.service';
import { TemaService } from '../tema/tema.service';
import { IniciarTurno } from './iniciar-turno';
import { MenuCuenta } from './menu-cuenta';

export type Area = 'mozo' | 'cocina' | 'caja' | 'admin';

const SUBTITULO: Record<Area, string> = {
  mozo: 'Mozo',
  cocina: 'Cocina',
  caja: 'Caja',
  admin: 'Administración',
};

type IconoPanel = 'caja' | 'mozo' | 'admin';

/** Menu de ADMIN (mama en la tablet de caja): entra por Caja y cambia a Mozo o Admin. */
const PANELES_ADMIN: readonly { ruta: string; texto: string; icono: IconoPanel }[] = [
  { ruta: '/caja', texto: 'Caja', icono: 'caja' },
  { ruta: '/mozo', texto: 'Mozo', icono: 'mozo' },
  { ruta: '/admin', texto: 'Admin', icono: 'admin' },
];

/**
 * Marco de cada panel por rol: cabecera con marca, area, conexion, usuario y Salir; menu de paneles para ADMIN;
 * y el contenido. El area llega por `data` de la ruta (withComponentInputBinding). El avatar abre el menu de cuenta
 * con el tema del dispositivo, salvo en cocina, que usa siempre el tema oscuro mientras el panel esta abierto.
 */
@Component({
  selector: 'app-layout-panel',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MenuCuenta,
    IniciarTurno,
    Cabecera,
    IndicadorConexion,
    LucideLogOut,
    LucideWallet,
    LucideClipboardList,
    LucideSettings,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col bg-fondo' },
  template: `
    <a
      href="#contenido"
      class="sr-only rounded-xl bg-superficie px-4 py-3 font-semibold text-enlace shadow-elevada focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >Saltar al contenido</a
    >
    <app-cabecera [subtitulo]="subtitulo()">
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

    @if (esAdmin()) {
      <nav aria-label="Paneles" class="border-b border-borde bg-superficie shadow-tarjeta">
        <ul class="flex gap-1 px-seguro lg:px-8">
          @for (panel of paneles; track panel.ruta) {
            <li class="flex-1 sm:flex-none">
              <a
                [routerLink]="panel.ruta"
                routerLinkActive
                #rla="routerLinkActive"
                ariaCurrentWhenActive="page"
                class="press flex min-h-toque items-center justify-center gap-2 border-b-3 px-4 font-semibold"
                [class]="
                  rla.isActive
                    ? 'border-enlace text-enlace'
                    : 'border-transparent text-texto-suave hover:text-texto'
                "
              >
                @switch (panel.icono) {
                  @case ('caja') {
                    <svg lucideWallet class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @case ('mozo') {
                    <svg lucideClipboardList class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                  @default {
                    <svg lucideSettings class="size-5 shrink-0" aria-hidden="true"></svg>
                  }
                }
                {{ panel.texto }}
              </a>
            </li>
          }
        </ul>
      </nav>
    }

    <main id="contenido" tabindex="-1" class="flex flex-1 flex-col gap-6 px-seguro py-6 lg:px-8">
      @if (!tiempoReal.activo()) {
        <app-iniciar-turno [pantallaCompleta]="area() === 'cocina'" />
      }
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
  protected readonly paneles = PANELES_ADMIN;

  protected readonly subtitulo = computed(() => SUBTITULO[this.area()]);
  protected readonly usuario = this.auth.usuario;
  protected readonly esAdmin = computed(() => this.auth.rol() === 'ADMIN');

  constructor() {
    effect(() => this.tema.cocina.set(this.area() === 'cocina'));
    const dejar = TOPICOS.map((topico) =>
      this.tiempoReal.escuchar(topico, (mensaje) => this.anuncio.set(anunciar(topico, mensaje))),
    );
    inject(DestroyRef).onDestroy(() => {
      this.tema.cocina.set(false);
      dejar.forEach((d) => d());
    });
  }

  protected salir(): void {
    this.tiempoReal.detener();
    this.auth.cerrar();
    void this.router.navigateByUrl('/login');
  }
}
