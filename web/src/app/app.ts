import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SplashService } from './core/splash/splash.service';
import { Splash } from './shared/ui/splash/splash';
import { Toasts } from './shared/ui/toast/toasts';

/** Raiz: rutas, contenedor de toasts y el splash de la primera carga. Los layouts por rol llegan en F-04. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Toasts, Splash],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <router-outlet /><app-toasts />
    @if (splash.visible()) {
      <app-splash (terminado)="splash.terminar()" />
    }
  `,
})
export class App {
  protected readonly splash = inject(SplashService);
}
