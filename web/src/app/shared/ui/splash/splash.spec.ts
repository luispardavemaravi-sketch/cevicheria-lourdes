import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DURACION_SPLASH_MS, Splash } from './splash';

@Component({
  imports: [Splash],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<app-splash (terminado)="veces = veces + 1" />',
})
class Anfitrion {
  veces = 0;
}

describe('Splash', () => {
  afterEach(() => vi.useRealTimers());

  it('un toque lo salta y avisa una sola vez', () => {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    const splash = (fixture.nativeElement as HTMLElement).querySelector('app-splash')!;

    splash.dispatchEvent(new Event('pointerdown'));
    splash.dispatchEvent(new Event('pointerdown'));

    expect(fixture.componentInstance.veces).toBe(1);
    expect(splash.getAttribute('aria-hidden')).toBe('true');
  });

  it('una tecla tambien lo salta', () => {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(fixture.componentInstance.veces).toBe(1);
  });

  it('se va solo a los 1,8 s aunque no termine la animacion', () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();

    vi.advanceTimersByTime(DURACION_SPLASH_MS - 1);
    expect(fixture.componentInstance.veces).toBe(0);
    vi.advanceTimersByTime(1);
    expect(fixture.componentInstance.veces).toBe(1);
  });
});
