import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Pantalla provisional de F-01: comprueba que tokens, fuente y movimiento funcionan.
 * F-05 la reemplaza por el login.
 */
@Component({
  selector: 'app-inicio-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="grid min-h-dvh place-items-center bg-fondo p-6">
      <section
        class="cascada w-full max-w-sm rounded-2xl bg-superficie p-8 text-center shadow-sm ring-1 ring-borde"
      >
        <div
          class="mx-auto mb-6 grid size-16 place-items-center rounded-2xl bg-accion text-sobre-accion"
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" class="size-10" fill="currentColor">
            <path d="M6 17c3-5 9-7 14-4l5-3v12l-5-3c-5 3-11 1-14-2z" />
          </svg>
        </div>
        <h1 class="text-2xl font-semibold tracking-tight text-texto">Cevichería Lourdes</h1>
        <p class="mt-2 text-texto-suave">Pedidos, cocina y caja</p>
        <p
          class="mt-6 inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-sm text-primary-800"
        >
          <span class="size-2 rounded-full bg-mesa-libre" aria-hidden="true"></span>
          Sistema en preparación
        </p>
      </section>
    </main>
  `,
})
export class InicioPage {}
