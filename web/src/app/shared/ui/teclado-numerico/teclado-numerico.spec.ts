import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { TecladoNumerico } from './teclado-numerico';

@Component({
  imports: [TecladoNumerico],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-teclado-numerico
      [etiquetaAccion]="etiqueta()"
      [conPunto]="conPunto()"
      [accionDeshabilitada]="pin().length < 4"
      (digito)="pin.set(pin() + $event)"
      (borrar)="pin.set(pin().slice(0, -1))"
      (accion)="entradas = entradas + 1"
      (limpiar)="pin.set('')"
    />
  `,
})
class Anfitrion {
  readonly pin = signal('');
  readonly etiqueta = signal<string | undefined>('Entrar');
  readonly conPunto = signal(false);
  entradas = 0;
}

describe('TecladoNumerico', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let raiz: HTMLElement;

  const tecla = (texto: string): HTMLButtonElement =>
    [...raiz.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === texto || b.getAttribute('aria-label') === texto,
    )!;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Anfitrion);
    raiz = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('es un grupo con nombre y tiene las 10 cifras, Borrar y la accion', () => {
    expect(raiz.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'Teclado numérico',
    );
    for (const d of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'Borrar', 'Entrar']) {
      expect(tecla(d), d).toBeDefined();
    }
  });

  it('emite cada cifra y borrar quita la ultima', async () => {
    tecla('1').click();
    tecla('9').click();
    tecla('0').click();
    tecla('Borrar').click();

    expect(fixture.componentInstance.pin()).toBe('19');
  });

  it('la accion se habilita segun indique quien lo usa', async () => {
    expect(tecla('Entrar').disabled).toBe(true);

    ['1', '2', '3', '4'].forEach((d) => tecla(d).click());
    await fixture.whenStable();
    tecla('Entrar').click();

    expect(tecla('Entrar').disabled).toBe(false);
    expect(fixture.componentInstance.entradas).toBe(1);
  });

  it('sin etiqueta de accion, el hueco junto al 0 es Limpiar y borra todo', async () => {
    fixture.componentInstance.etiqueta.set(undefined);
    await fixture.whenStable();

    expect(raiz.querySelectorAll('button')).toHaveLength(12);
    expect(tecla('Entrar')).toBeUndefined();
    ['1', '2', '3'].forEach((d) => tecla(d).click());
    tecla('Limpiar').click();

    expect(fixture.componentInstance.pin()).toBe('');
  });

  it('con conPunto y sin etiqueta de accion muestra Punto decimal en el hueco izquierdo', async () => {
    fixture.componentInstance.etiqueta.set(undefined);
    fixture.componentInstance.conPunto.set(true);
    await fixture.whenStable();

    tecla('5').click();
    tecla('Punto decimal').click();
    tecla('5').click();

    expect(fixture.componentInstance.pin()).toBe('5.5');
    expect(tecla('Limpiar')).toBeUndefined();
  });
});
