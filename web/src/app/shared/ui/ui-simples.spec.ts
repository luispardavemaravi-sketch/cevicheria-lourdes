import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BadgeEstado, type TonoEstado } from './badge-estado/badge-estado';
import { Chip } from './chip/chip';
import { Skeleton } from './skeleton/skeleton';
import { Tarjeta } from './tarjeta/tarjeta';

@Component({
  imports: [Chip, Tarjeta, Skeleton, BadgeEstado],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button appChip type="button" [(seleccionado)]="sinCebolla">Sin cebolla</button>
    <button appTarjeta type="button" [interactiva]="true" [indice]="3">Mesa 4</button>
    <app-tarjeta id="estatica">Resumen</app-tarjeta>
    <app-skeleton id="texto" [lineas]="3" />
    <app-skeleton id="bloque" forma="bloque" />
    <app-badge-estado [tono]="tono()" [pulso]="pulso()">Pedido listo</app-badge-estado>
  `,
})
class Anfitrion {
  readonly sinCebolla = signal(false);
  readonly tono = signal<TonoEstado>('listo');
  readonly pulso = signal(true);
}

describe('componentes simples de shared/ui', () => {
  async function crear() {
    const fixture = TestBed.createComponent(Anfitrion);
    await fixture.whenStable();
    return { fixture, raiz: fixture.nativeElement as HTMLElement };
  }

  describe('Chip', () => {
    it('alterna al tocarlo y anuncia su estado con aria-pressed y un check', async () => {
      const { fixture, raiz } = await crear();
      const chip = raiz.querySelector<HTMLButtonElement>('button[appChip]')!;
      expect(chip.getAttribute('aria-pressed')).toBe('false');
      expect(chip.querySelector('svg')).toBeNull();

      chip.click();
      await fixture.whenStable();

      expect(fixture.componentInstance.sinCebolla()).toBe(true);
      expect(chip.getAttribute('aria-pressed')).toBe('true');
      expect(chip.querySelector('svg')).not.toBeNull();
      expect(chip.className).toContain('bg-primary-700');
    });
  });

  describe('Tarjeta', () => {
    it('tocable: conserva el boton nativo, efecto press y entra en cascada segun su indice', async () => {
      const { raiz } = await crear();
      const tarjeta = raiz.querySelector<HTMLButtonElement>('button[appTarjeta]')!;

      expect(tarjeta.className).toContain('press');
      expect(tarjeta.className).toContain('cascada');
      expect(tarjeta.style.getPropertyValue('--i')).toBe('3');
    });

    it('estatica: sin press ni cascada', async () => {
      const { raiz } = await crear();
      const tarjeta = raiz.querySelector('#estatica')!;

      expect(tarjeta.className).not.toContain('press');
      expect(tarjeta.className).not.toContain('cascada');
      expect(tarjeta.textContent).toContain('Resumen');
    });
  });

  describe('Skeleton', () => {
    it('es decorativo y dibuja las lineas pedidas, la ultima mas corta', async () => {
      const { raiz } = await crear();
      const texto = raiz.querySelector('#texto')!;
      const lineas = texto.querySelectorAll('.shimmer');

      expect(texto.getAttribute('aria-hidden')).toBe('true');
      expect(lineas).toHaveLength(3);
      expect(lineas[2]!.className).toContain('w-3/5');
      expect(raiz.querySelector('#bloque .h-24')).not.toBeNull();
    });
  });

  describe('BadgeEstado', () => {
    it('muestra texto, icono y tinte del tono, con pulso opcional en el icono', async () => {
      const { fixture, raiz } = await crear();
      const badge = raiz.querySelector('app-badge-estado')!;
      expect(badge.textContent).toContain('Pedido listo');
      expect(badge.className).toContain('bg-tinte-info');
      expect(badge.className).toContain('text-tinta-info');
      expect(badge.querySelector('svg')).not.toBeNull();
      expect(badge.querySelector('[data-pulso]')!.className).toContain('animate-pulso');

      fixture.componentInstance.tono.set('urgente');
      fixture.componentInstance.pulso.set(false);
      await fixture.whenStable();

      expect(badge.className).toContain('bg-tinte-coral');
      expect(badge.querySelector('.animate-pulso')).toBeNull();
    });
  });
});
