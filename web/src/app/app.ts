import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Toasts } from './shared/ui/toast/toasts';

/** Raiz: aloja las rutas y el contenedor unico de toasts. Los layouts por rol llegan en F-04. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Toasts],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<router-outlet /><app-toasts />',
})
export class App {}
