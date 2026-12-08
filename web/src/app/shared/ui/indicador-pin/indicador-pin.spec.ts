import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { VIBRACION } from '../../util/haptica';
import { TecladoNumerico } from '../teclado-numerico/teclado-numerico';
import { IndicadorPin } from './indicador-pin';

@Component({
  imports: [IndicadorPin, TecladoNumerico],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-indicador-pin [cantidad]="pin().length" [errores]="errores()" />
    <app-teclado-numerico
      etiquetaAccion="Entrar"
      (digito)="pin.set(pin() + $event)"
      (borrar)="pin.set(pin().slice(0, -1))"
    />
  `,
})
class Anfitrion {
  readonly pin = signal('');
  readonly errores = signal(0);
}

describe('IndicadorPin', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let raiz: HTMLElement;
  let vibrate: ReturnType<typeof vi.fn>;

  const indicador = (): HTMLElement => raiz.querySelector('app-indicador-pin')!;
  const llenos = (): number => indicador().querySelectorAll('[data-lleno]').length;
  const pulsar = (texto: string): void => {
    const boton = [...raiz.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === texto,
    )!;
    boton.click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    fixture = TestBed.createComponent(Anfitrion);
    raiz = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'vibrate');
  });

  it('muestra 4 puntos vacios y anuncia cuantos digitos van', () => {
    expect(indicador().querySelectorAll('[data-testid="puntos-pin"] > span')).toHaveLength(4);
    expect(llenos()).toBe(0);
    expect(indicador().getAttribute('aria-label')).toBe('PIN: 0 de 4 dígitos');
  });

  it('llena un punto por digito y nunca muestra los numeros', () => {
    for (const d of ['7', '3', '9']) {
      pulsar(d);
    }

    expect(llenos()).toBe(3);
    expect(indicador().textContent?.trim()).toBe('');
    expect(indicador().getAttribute('aria-label')).toBe('PIN: 3 de 4 dígitos');
  });

  it('el punto nuevo entra con la animacion de llenado', () => {
    pulsar('5');

    expect(indicador().querySelector('[data-lleno]')!.classList).toContain('animate-llenar');
  });

  it('al fallar sacude los puntos, los pinta de rojo y vibra con el patron de error', () => {
    for (const d of ['1', '1', '1', '1']) {
      pulsar(d);
    }
    vibrate.mockClear();

    fixture.componentInstance.pin.set('');
    fixture.componentInstance.errores.set(1);
    fixture.detectChanges();

    const puntos = indicador().querySelector('[data-testid="puntos-pin"]')!;
    expect(puntos.classList).toContain('animate-sacudir');
    expect(vibrate).toHaveBeenCalledWith(VIBRACION.error);
    expect(indicador().getAttribute('aria-label')).toBe('PIN incorrecto, vuelve a intentarlo');
    expect(indicador().querySelector('span')!.className).toContain('ring-trazo-peligro');

    puntos.dispatchEvent(new Event('animationend'));
    fixture.detectChanges();
    expect(puntos.classList).not.toContain('animate-sacudir');
  });

  it('el rojo del error se va al escribir el siguiente digito', () => {
    fixture.componentInstance.errores.set(1);
    fixture.detectChanges();

    pulsar('2');

    expect(indicador().getAttribute('aria-label')).toBe('PIN: 1 de 4 dígitos');
    expect(indicador().querySelector('span')!.className).toContain('ring-primary-700');
  });

  it('no sacude ni vibra al montar con errores previos', () => {
    const otro = TestBed.createComponent(Anfitrion);
    otro.componentInstance.errores.set(3);
    vibrate.mockClear();
    otro.detectChanges();

    expect(vibrate).not.toHaveBeenCalled();
    expect(
      (otro.nativeElement as HTMLElement).querySelector('[data-testid="puntos-pin"]')!.classList,
    ).not.toContain('animate-sacudir');
  });
});
