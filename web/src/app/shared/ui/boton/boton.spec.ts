import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Boton, type VarianteBoton } from './boton';

@Component({
  imports: [Boton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      appBoton
      type="button"
      [variante]="variante()"
      [cargando]="cargando()"
      [deshabilitado]="deshabilitado()"
      (click)="clics = clics + 1"
    >
      Enviar pedido
    </button>
  `,
})
class Anfitrion {
  readonly variante = signal<VarianteBoton>('primario');
  readonly cargando = signal(false);
  readonly deshabilitado = signal(false);
  clics = 0;
}

describe('Boton', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let boton: HTMLButtonElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Anfitrion);
    await fixture.whenStable();
    boton = (fixture.nativeElement as HTMLElement).querySelector('button')!;
  });

  it('muestra el texto y aplica la variante primaria con el efecto press', () => {
    expect(boton.textContent).toContain('Enviar pedido');
    expect(boton.className).toContain('bg-primary-700');
    expect(boton.className).toContain('press');
    expect(boton.className).toContain('min-h-toque');
  });

  it('cambia de color segun la variante', async () => {
    fixture.componentInstance.variante.set('peligro');
    await fixture.whenStable();

    expect(boton.className).toContain('bg-peligro-600');
    expect(boton.className).not.toContain('bg-primary-700');
  });

  it('mientras carga se deshabilita, anuncia aria-busy y no recibe clics', async () => {
    fixture.componentInstance.cargando.set(true);
    await fixture.whenStable();

    expect(boton.disabled).toBe(true);
    expect(boton.getAttribute('aria-busy')).toBe('true');
    expect(boton.querySelector('svg')).not.toBeNull();
    boton.click();
    expect(fixture.componentInstance.clics).toBe(0);
  });

  it('deshabilitado no recibe clics y no deja aria-busy', async () => {
    fixture.componentInstance.deshabilitado.set(true);
    await fixture.whenStable();

    expect(boton.disabled).toBe(true);
    expect(boton.hasAttribute('aria-busy')).toBe(false);
  });

  it('crea una onda en el punto tocado y la quita al terminar la animacion', async () => {
    boton.dispatchEvent(new PointerEvent('pointerdown', { clientX: 10, clientY: 5 }));
    await fixture.whenStable();

    const onda = boton.querySelector<HTMLElement>('.onda');
    expect(onda).not.toBeNull();
    expect(onda!.getAttribute('aria-hidden')).toBe('true');

    onda!.dispatchEvent(new Event('animationend'));
    await fixture.whenStable();
    expect(boton.querySelector('.onda')).toBeNull();
  });

  it('quita la onda aunque el navegador no emita animationend', async () => {
    vi.useFakeTimers();
    try {
      boton.dispatchEvent(new PointerEvent('pointerdown', { clientX: 1, clientY: 1 }));
      fixture.detectChanges();
      expect(boton.querySelector('.onda')).not.toBeNull();

      vi.advanceTimersByTime(600);
      fixture.detectChanges();
      expect(boton.querySelector('.onda')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('no crea ondas si esta deshabilitado', async () => {
    fixture.componentInstance.deshabilitado.set(true);
    await fixture.whenStable();

    boton.dispatchEvent(new PointerEvent('pointerdown'));
    await fixture.whenStable();

    expect(boton.querySelector('.onda')).toBeNull();
  });
});
