import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { type EstadoMesa, TarjetaMesa } from './tarjeta-mesa';

@Component({
  imports: [TarjetaMesa],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-tarjeta-mesa
    [numero]="7"
    [estado]="estado()"
    [total]="total()"
    [minutos]="minutos()"
    (seleccionar)="toques = toques + 1"
  />`,
})
class Anfitrion {
  readonly estado = signal<EstadoMesa>('LIBRE');
  readonly total = signal<string | null>(null);
  readonly minutos = signal<number | null>(null);
  toques = 0;
}

describe('TarjetaMesa', () => {
  let fixture: ComponentFixture<Anfitrion>;
  const boton = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector('button')!;

  beforeEach(() => {
    fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
  });

  it('una mesa libre muestra numero y estado, sin total ni minutos', () => {
    expect(boton().textContent).toContain('7');
    expect(boton().textContent).toContain('Libre');
    expect(boton().textContent).not.toContain('S/');
    expect(boton().textContent?.replace(/\s+/g, ' ').trim()).toMatch(/^Mesa 7 Libre/);
  });

  it('avisa al tocarla', () => {
    boton().click();

    expect(fixture.componentInstance.toques).toBe(1);
  });

  it('una mesa ocupada muestra el total en soles y los minutos', () => {
    fixture.componentInstance.estado.set('OCUPADA');
    fixture.componentInstance.total.set('42.5');
    fixture.componentInstance.minutos.set(18);
    fixture.detectChanges();

    expect(boton().textContent).toMatch(/S\/\s?42\.50/);
    expect(boton().textContent).toContain('18 min');
    expect(boton().className).toContain('bg-tinte-atencion');
    expect(boton().hasAttribute('aria-label')).toBe(false);
  });

  it('pedido listo usa el tono indigo (distinto del primario) y su icono pulsa', () => {
    fixture.componentInstance.estado.set('PEDIDO_LISTO');
    fixture.componentInstance.total.set('80');
    fixture.detectChanges();

    expect(boton().textContent).toContain('Pedido listo');
    expect(boton().className).toContain('bg-tinte-info');
    expect(boton().querySelector('.animate-pulso svg')).not.toBeNull();
  });
});
