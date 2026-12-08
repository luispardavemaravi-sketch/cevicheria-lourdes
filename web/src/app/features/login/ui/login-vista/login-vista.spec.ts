import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { type CredencialesLogin, LoginVista, type UsuarioLogin } from './login-vista';

const USUARIOS: readonly UsuarioLogin[] = [
  { username: 'rosa', nombre: 'Rosa', rol: 'Caja' },
  { username: 'julio', nombre: 'Julio', rol: 'Cocina' },
];

@Component({
  imports: [LoginVista],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-login-vista
      [usuarios]="usuarios"
      [(seleccionado)]="seleccionado"
      [cargando]="cargando()"
      [errores]="errores()"
      (entrar)="envios.push($event)"
    />
  `,
})
class Anfitrion {
  readonly usuarios = USUARIOS;
  readonly seleccionado = signal<string | null>('rosa');
  readonly cargando = signal(false);
  readonly errores = signal(0);
  readonly envios: CredencialesLogin[] = [];
}

describe('LoginVista', () => {
  let fixture: ComponentFixture<Anfitrion>;
  let anfitrion: Anfitrion;
  let raiz: HTMLElement;

  const teclado = (): HTMLElement => raiz.querySelector('[aria-label="Teclado numérico"]')!;
  const tecla = (texto: string): HTMLButtonElement =>
    [...teclado().querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === texto || b.getAttribute('aria-label') === texto,
    )!;
  const entrar = (): HTMLButtonElement =>
    [...raiz.querySelectorAll<HTMLButtonElement>('main > div > button')].find(
      (b) => b.textContent?.trim() === 'Entrar',
    )!;
  const puntosLlenos = (): number => raiz.querySelectorAll('app-indicador-pin [data-lleno]').length;
  const escribir = async (pin: string): Promise<void> => {
    [...pin].forEach((d) => tecla(d).click());
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Anfitrion);
    anfitrion = fixture.componentInstance;
    raiz = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('se envia solo al escribir el 4.o digito, una sola vez', async () => {
    await escribir('123');
    expect(anfitrion.envios).toHaveLength(0);

    await escribir('4');

    expect(anfitrion.envios).toEqual([{ username: 'rosa', pin: '1234' }]);
  });

  it('mientras espera la respuesta los puntos quedan llenos y no se escribe ni se reenvia', async () => {
    await escribir('1234');
    anfitrion.cargando.set(true);
    await fixture.whenStable();

    expect(puntosLlenos()).toBe(4);
    expect(tecla('5').disabled).toBe(true);
    expect(anfitrion.envios).toHaveLength(1);
  });

  it('Entrar queda de respaldo: reintenta con el mismo PIN', async () => {
    await escribir('1234');
    expect(entrar().disabled).toBe(false);

    entrar().click();

    expect(anfitrion.envios).toEqual([
      { username: 'rosa', pin: '1234' },
      { username: 'rosa', pin: '1234' },
    ]);
  });

  it('un error borra el PIN para volver a escribirlo', async () => {
    await escribir('0000');
    anfitrion.errores.set(1);
    await fixture.whenStable();

    expect(puntosLlenos()).toBe(0);
    expect(entrar().disabled).toBe(true);
  });

  it('Limpiar, junto al 0, borra todo lo escrito', async () => {
    await escribir('12');
    expect(tecla('Limpiar')).toBeDefined();

    tecla('Limpiar').click();
    await fixture.whenStable();

    expect(puntosLlenos()).toBe(0);
    expect(anfitrion.envios).toHaveLength(0);
  });

  it('cambiar de usuario borra el PIN a medias', async () => {
    await escribir('12');

    [...raiz.querySelectorAll('button')].find((b) => b.textContent?.includes('Julio'))!.click();
    await fixture.whenStable();

    expect(puntosLlenos()).toBe(0);
    expect(anfitrion.seleccionado()).toBe('julio');
  });
});
