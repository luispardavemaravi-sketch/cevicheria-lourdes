import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Dialogo, type ModoDialogo } from './dialogo';

@Component({
  imports: [Dialogo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialogo
      titulo="Anular cuenta"
      descripcion="La mesa 4 quedará libre."
      [modo]="modo()"
      [cerrarAlTocarFondo]="cerrarAlTocarFondo()"
      [(abierto)]="abierto"
    >
      <p>Contenido</p>
      <button acciones type="button">Anular cuenta</button>
    </app-dialogo>
  `,
})
class Anfitrion {
  readonly abierto = signal(false);
  readonly modo = signal<ModoDialogo>('centro');
  readonly cerrarAlTocarFondo = signal(true);
}

describe('Dialogo', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let dialogo: HTMLDialogElement;

  // jsdom no implementa showModal/close: se simulan con el atributo open, que es lo que el componente observa.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  beforeEach(async () => {
    fixture = TestBed.createComponent(Anfitrion);
    await fixture.whenStable();
    dialogo = (fixture.nativeElement as HTMLElement).querySelector('dialog')!;
  });

  it('empieza cerrado y se abre como modal cuando abierto es true', async () => {
    expect(dialogo.open).toBe(false);

    fixture.componentInstance.abierto.set(true);
    await fixture.whenStable();

    expect(dialogo.open).toBe(true);
  });

  it('enlaza titulo y descripcion para los lectores de pantalla', () => {
    const titulo = dialogo.querySelector('h2')!;
    expect(dialogo.getAttribute('aria-labelledby')).toBe(titulo.id);
    expect(titulo.textContent).toContain('Anular cuenta');
    expect(
      document.getElementById(dialogo.getAttribute('aria-describedby')!)?.textContent,
    ).toContain('La mesa 4 quedará libre.');
  });

  it('proyecta el contenido y las acciones', () => {
    expect(dialogo.textContent).toContain('Contenido');
    expect(dialogo.querySelector('footer button')?.textContent).toContain('Anular cuenta');
  });

  it('el boton Cerrar lo cierra y avisa al padre', async () => {
    fixture.componentInstance.abierto.set(true);
    await fixture.whenStable();

    dialogo.querySelector<HTMLButtonElement>('[aria-label="Cerrar"]')!.click();
    await fixture.whenStable();

    expect(fixture.componentInstance.abierto()).toBe(false);
    expect(dialogo.open).toBe(false);
  });

  it('cerrar con Esc (evento close del navegador) actualiza el estado del padre', async () => {
    fixture.componentInstance.abierto.set(true);
    await fixture.whenStable();

    dialogo.close();
    await fixture.whenStable();

    expect(fixture.componentInstance.abierto()).toBe(false);
  });

  it('un toque en el fondo lo cierra, salvo que se desactive', async () => {
    fixture.componentInstance.abierto.set(true);
    await fixture.whenStable();
    dialogo.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.abierto()).toBe(false);

    fixture.componentInstance.cerrarAlTocarFondo.set(false);
    fixture.componentInstance.abierto.set(true);
    await fixture.whenStable();
    dialogo.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.abierto()).toBe(true);
  });

  it('un toque dentro del contenido no lo cierra', async () => {
    fixture.componentInstance.abierto.set(true);
    await fixture.whenStable();

    dialogo.querySelector('p')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();

    expect(fixture.componentInstance.abierto()).toBe(true);
  });

  it('en modo hoja sube desde abajo', async () => {
    fixture.componentInstance.modo.set('hoja');
    await fixture.whenStable();

    expect(dialogo.className).toContain('open:animate-subir');
    expect(dialogo.className).toContain('rounded-t-3xl');
  });
});
