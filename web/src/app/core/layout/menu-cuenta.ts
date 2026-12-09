import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LucideCheck, LucideMoon, LucideSun, LucideSunMoon } from '@lucide/angular';
import { AuthStore } from '../auth/auth.store';
import { NOMBRE_ROL } from '../auth/sesion';
import { MODOS_TEMA, type ModoTema, NOMBRE_MODO_TEMA, TemaService } from '../tema/tema.service';

const ID_MENU = 'menu-cuenta';

/**
 * Avatar del usuario en la cabecera: abre un menu con su nombre, su rol y el tema de este dispositivo
 * (Claro, Oscuro o Automatico = sigue al sistema). Es un popover nativo: capa superior (la cabecera recorta lo
 * que se sale), se cierra con Esc o tocando fuera y devuelve el foco al avatar. Elegir no lo cierra, para ver
 * el cambio. Salir sigue fuera del menu, a un toque.
 */
@Component({
  selector: 'app-menu-cuenta',
  imports: [LucideCheck, LucideMoon, LucideSun, LucideSunMoon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `
    <button
      type="button"
      class="press flex min-h-toque min-w-toque items-center gap-3 rounded-xl text-left text-white hover:bg-vidrio lg:pr-3"
      [attr.popovertarget]="idMenu"
      aria-haspopup="true"
    >
      <span
        class="grid size-10 shrink-0 place-items-center rounded-full bg-avatar font-display text-lg font-bold text-sobre-avatar"
        aria-hidden="true"
        >{{ inicial() }}</span
      >
      <span class="sr-only lg:not-sr-only lg:flex lg:flex-col lg:leading-tight">
        <span class="max-w-40 truncate text-base font-semibold text-white">{{
          nombre()
        }}</span>&ngsp;<span class="text-sm text-primary-100">{{ rol() }}</span>
      </span>
      <span class="sr-only">, cuenta y tema</span>
    </button>

    <div
      [id]="idMenu"
      popover
      class="menu-cuenta w-72 rounded-2xl border border-borde bg-superficie p-2 text-texto shadow-elevada open:animate-entrada"
      [attr.aria-label]="'Cuenta de ' + nombre()"
    >
      <div class="px-3 pt-2 pb-3">
        <p class="truncate font-semibold">{{ nombre() }}</p>
        <p class="text-sm text-texto-suave">{{ rol() }}</p>
      </div>
      @if (conTema()) {
        <fieldset class="border-t border-borde pt-2">
          <legend class="sr-only">Tema de este dispositivo</legend>
          <p class="px-3 pb-1 text-sm font-semibold text-texto-suave" aria-hidden="true">Tema</p>
          @for (modo of modos; track modo) {
            <label
              class="press flex min-h-toque cursor-pointer items-center gap-3 rounded-xl px-3 hover:bg-superficie-alta has-checked:font-semibold has-checked:text-enlace has-focus-visible:outline-2 has-focus-visible:outline-enlace"
            >
              <input
                type="radio"
                name="tema-dispositivo"
                class="sr-only"
                [value]="modo"
                [checked]="tema.modo() === modo"
                (change)="tema.elegir(modo)"
              />
              @switch (modo) {
                @case ('claro') {
                  <svg lucideSun class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @case ('oscuro') {
                  <svg lucideMoon class="size-5 shrink-0" aria-hidden="true"></svg>
                }
                @default {
                  <svg lucideSunMoon class="size-5 shrink-0" aria-hidden="true"></svg>
                }
              }
              <span class="flex-1">
                {{ nombreModo[modo] }}
                @if (modo === 'auto') {
                  <span class="block text-sm font-normal text-texto-suave">Como el sistema</span>
                }
              </span>
              @if (tema.modo() === modo) {
                <svg lucideCheck class="size-5 shrink-0" aria-hidden="true"></svg>
              }
            </label>
          }
        </fieldset>
      } @else {
        <p class="border-t border-borde px-3 pt-3 pb-2 text-sm text-texto-suave">
          Cocina usa siempre el tema oscuro.
        </p>
      }
    </div>
  `,
})
export class MenuCuenta {
  /** false en cocina: siempre oscuro, sin eleccion. */
  readonly conTema = input(true);
  private readonly auth = inject(AuthStore);
  protected readonly tema = inject(TemaService);
  protected readonly idMenu = ID_MENU;
  protected readonly modos: readonly ModoTema[] = MODOS_TEMA;
  protected readonly nombreModo = NOMBRE_MODO_TEMA;

  protected readonly nombre = computed(() => this.auth.usuario()?.nombre ?? '');
  protected readonly rol = computed(() => {
    const rol = this.auth.rol();
    return rol ? NOMBRE_ROL[rol] : '';
  });
  protected readonly inicial = computed(
    () => this.nombre().trim().charAt(0).toLocaleUpperCase('es-PE') || '?',
  );
}
