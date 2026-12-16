import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminShell } from './admin-shell';

describe('AdminShell', () => {
  it('renderiza la navegacion de secciones de administracion con Usuarios y Carta', () => {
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
      { texto: 'Usuarios', href: '/admin' },
      { texto: 'Carta', href: '/admin/carta' },
      { texto: 'Insumos', href: '/admin/insumos' },
      { texto: 'Gastos', href: '/admin/gastos' },
    ]);
  });
});
