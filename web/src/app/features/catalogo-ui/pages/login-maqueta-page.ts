import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideMoon, LucideSun } from '@lucide/angular';
import { TemaService } from '../../../core/tema/tema.service';
import { ToastService } from '../../../shared/ui/toast/toast.service';
import { VIBRACION, vibrar } from '../../../shared/util/haptica';
import {
  type CredencialesLogin,
  LoginVista,
  type UsuarioLogin,
} from '../../login/ui/login-vista/login-vista';

/** Usuarios de ejemplo de la maqueta (no son los del local: el login real los pide a la API). */
const USUARIOS_DEMO: readonly UsuarioLogin[] = [
  { username: 'rosa', nombre: 'Rosa', rol: 'Caja' },
  { username: 'julio', nombre: 'Julio', rol: 'Cocina' },
  { username: 'andrea', nombre: 'Andrea', rol: 'Mozo' },
  { username: 'diego', nombre: 'Diego', rol: 'Mozo' },
];

const PIN_DEMO = '1234';
/** Lo que tarda la "API" de la maqueta: deja ver el estado cargando de "Entrar". */
const DEMORA_MS = 400;

/**
 * Maqueta del login de F-05 (solo desarrollo, /ui/login): la vista real con datos de ejemplo.
 * El boton de tema y el de volver son de la maqueta, no del login.
 */
@Component({
  selector: 'app-login-maqueta-page',
  imports: [LoginVista, RouterLink, LucideArrowLeft, LucideMoon, LucideSun],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-login-vista
      [usuarios]="usuarios"
      [(seleccionado)]="seleccionado"
      [errores]="errores()"
      [cargando]="cargando()"
      (entrar)="entrar($event)"
    />
    <div class="fixed top-0 right-0 z-40 flex gap-2 px-seguro pt-seguro">
      <a
        routerLink="/ui"
        class="press inline-flex min-h-toque items-center gap-2 rounded-xl bg-superficie px-3 font-semibold text-texto shadow-elevada ring-1 ring-borde-fuerte"
      >
        <svg lucideArrowLeft class="size-5"></svg
        ><span class="sr-only sm:not-sr-only">Catálogo</span>
      </a>
      <button
        type="button"
        class="press inline-flex min-h-toque items-center gap-2 rounded-xl bg-superficie px-3 font-semibold text-texto shadow-elevada ring-1 ring-borde-fuerte"
        [attr.aria-pressed]="cocina()"
        (click)="tema.alternar()"
      >
        @if (cocina()) {
          <svg lucideSun class="size-5"></svg>
        } @else {
          <svg lucideMoon class="size-5"></svg>
        }
        <span class="sr-only sm:not-sr-only">Tema cocina</span>
      </button>
    </div>
  `,
})
export class LoginMaquetaPage {
  protected readonly tema = inject(TemaService);
  private readonly toast = inject(ToastService);
  protected readonly cocina = computed(() => this.tema.tema() === 'cocina');
  protected readonly usuarios = USUARIOS_DEMO;
  protected readonly seleccionado = signal<string | null>('andrea');
  protected readonly errores = signal(0);
  protected readonly cargando = signal(false);

  protected entrar(credenciales: CredencialesLogin): void {
    this.cargando.set(true);
    setTimeout(() => this.responder(credenciales), DEMORA_MS);
  }

  private responder(credenciales: CredencialesLogin): void {
    this.cargando.set(false);
    if (credenciales.pin === PIN_DEMO) {
      vibrar(VIBRACION.confirmacion);
      this.toast.exito('PIN correcto');
    } else {
      this.errores.update((n) => n + 1);
      this.toast.error('PIN incorrecto');
    }
  }
}
