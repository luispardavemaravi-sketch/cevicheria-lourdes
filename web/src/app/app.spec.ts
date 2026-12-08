import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes)],
    });
  });

  it('muestra la pantalla de inicio en la ruta raiz', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();

    const titulo = (fixture.nativeElement as HTMLElement).querySelector('h1');
    expect(titulo?.textContent).toContain('Cevichería Lourdes');
  });

  it('redirige una ruta desconocida a la raiz', async () => {
    TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/no-existe');

    expect(router.url).toBe('/');
  });
});
