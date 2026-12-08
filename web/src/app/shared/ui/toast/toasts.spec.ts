import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ToastService } from './toast.service';
import { Toasts } from './toasts';

describe('Toasts', () => {
  let fixture: ComponentFixture<Toasts>;
  let servicio: ToastService;
  let raiz: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Toasts);
    servicio = TestBed.inject(ToastService);
    raiz = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('es una region con nombre para los lectores de pantalla', () => {
    expect(raiz.getAttribute('role')).toBe('region');
    expect(raiz.getAttribute('aria-label')).toBe('Notificaciones');
  });

  it('anuncia los errores con role="alert" y el resto con role="status"', async () => {
    servicio.error('No se pudo enviar el pedido');
    servicio.exito('Pedido enviado');
    await fixture.whenStable();

    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain(
      'No se pudo enviar el pedido',
    );
    expect(raiz.querySelector('[role="status"]')?.textContent).toContain('Pedido enviado');
  });

  it('el boton de la accion la ejecuta', async () => {
    const deshacer = vi.fn();
    servicio.info('Mesa 4 lista', { accion: { texto: 'Deshacer', ejecutar: deshacer } });
    await fixture.whenStable();

    const boton = [...raiz.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Deshacer'),
    );
    boton!.click();

    expect(deshacer).toHaveBeenCalledOnce();
  });

  it('el boton cerrar quita el toast', async () => {
    servicio.info('Mesa 4 lista');
    await fixture.whenStable();

    raiz.querySelector<HTMLButtonElement>('[aria-label="Cerrar notificación"]')!.click();

    expect(servicio.toasts()).toEqual([]);
  });
});
