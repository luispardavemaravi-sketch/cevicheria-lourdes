import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeAll(async () => {
    await import('./features/login/pages/login-page');
  }, 30_000);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient()],
    });
  });

  it('sin sesion, la raiz lleva al login', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/');
    await fixture.whenStable();

    expect(router.url).toBe('/login');
    const titulo = (fixture.nativeElement as HTMLElement).querySelector('h1');
    expect(titulo?.textContent).toContain('Bienvenido');
  });

  it('una ruta desconocida termina en el login', async () => {
    TestBed.createComponent(App);
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/no-existe');

    expect(router.url).toBe('/login');
  });
});
