import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { sesionDe } from '../../../../testing/sesiones';
import { routes } from '../../../app.routes';
import { AuthStore } from '../../../core/auth/auth.store';
import { AdminShell } from './admin-shell';

describe('AdminShell', () => {
  it('renderiza la navegacion de secciones de administracion con Reportes y Usuarios', () => {
    TestBed.configureTestingModule({
      imports: [AdminShell],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(AdminShell);
    fixture.detectChanges();
    const vista = fixture.nativeElement as HTMLElement;

    const nav = vista.querySelector('nav[aria-label="Secciones de administración"]');
    expect(nav).not.toBeNull();
    const enlaces = [...vista.querySelectorAll('a')].map((a) => ({
      texto: a.textContent?.trim(),
      href: a.getAttribute('href'),
    }));
    expect(enlaces).toEqual([
      { texto: 'Reportes', href: '/admin/reportes' },
      { texto: 'Usuarios', href: '/admin/usuarios' },
      { texto: 'Carta', href: '/admin/carta' },
      { texto: 'Insumos', href: '/admin/insumos' },
      { texto: 'Gastos', href: '/admin/gastos' },
    ]);
  });

  it('redirige /admin por defecto hacia /admin/reportes', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes)],
    });
    TestBed.inject(AuthStore).iniciar(sesionDe('ADMIN'));
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/admin');

    expect(router.url).toBe('/admin/reportes');
  });
});
