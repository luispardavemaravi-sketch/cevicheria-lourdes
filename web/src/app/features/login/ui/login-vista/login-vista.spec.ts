import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { Credenciales } from '../../data-access/login.service';
import type { UsuarioRecordado } from '../../data-access/ultimo-usuario';
import { LoginVista } from './login-vista';

@Component({
  imports: [LoginVista],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-login-vista
      [recordado]="recordado()"
      [cargando]="cargando()"
      [errores]="errores()"
      [mensaje]="mensaje()"
      (entrar)="envios.push($event)"
    />
  `,
})
class Anfitrion {
  readonly recordado = signal<UsuarioRecordado | null>({
    username: 'mama',
    nombre: 'Lourdes',
    rol: 'ADMIN',
  });
  readonly cargando = signal(false);
  readonly errores = signal(0);
  readonly mensaje = signal<string | null>(null);
  readonly envios: Credenciales[] = [];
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
  const boton = (texto: string): HTMLButtonElement =>
    [...raiz.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.trim().startsWith(texto),
    )!;
  const campoUsuario = (): HTMLInputElement | null =>
    raiz.querySelector<HTMLInputElement>('#login-usuario');
  const puntosLlenos = (): number => raiz.querySelectorAll('app-indicador-pin [data-lleno]').length;
  const escribir = async (pin: string): Promise<void> => {
    [...pin].forEach((d) => tecla(d).click());
    await fixture.whenStable();
  };
  const teclearUsuario = async (valor: string): Promise<void> => {
    const campo = campoUsuario()!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    fixture = TestBed.createComponent(Anfitrion);
    anfitrion = fixture.componentInstance;
    raiz = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('con usuario recordado muestra su nombre y rol y solo pide el PIN', () => {
    expect(raiz.textContent).toContain('Lourdes');
    expect(raiz.textContent).toContain('Administración');
    expect(raiz.textContent).toContain('Escribe tu PIN de 4 dígitos.');
    expect(campoUsuario()).toBeNull();
  });

  it('se envia solo al escribir el 4.o digito, una sola vez', async () => {
    await escribir('123');
    expect(anfitrion.envios).toHaveLength(0);

    await escribir('4');

    expect(anfitrion.envios).toEqual([{ username: 'mama', pin: '1234' }]);
  });

  it('nunca muestra los digitos del PIN', async () => {
    await escribir('1234');

    const visible = raiz.querySelector('app-indicador-pin')?.textContent ?? '';
    expect(visible).not.toContain('1234');
    expect(raiz.innerHTML).not.toContain('1234');
  });

  it('sin usuario recordado pide el usuario y el teclado espera a que se escriba', async () => {
    anfitrion.recordado.set(null);
    await fixture.whenStable();

    expect(campoUsuario()?.getAttribute('autocomplete')).toBe('username');
    expect(campoUsuario()?.getAttribute('autocapitalize')).toBe('none');
    expect(tecla('1').disabled).toBe(true);

    await teclearUsuario('Diego');
    await escribir('5678');

    expect(anfitrion.envios).toEqual([{ username: 'Diego', pin: '5678' }]);
  });

  it('"Cambiar" abre el campo de usuario vacio y borra el PIN a medias', async () => {
    await escribir('12');

    boton('Cambiar').click();
    await fixture.whenStable();

    expect(campoUsuario()?.value).toBe('');
    expect(puntosLlenos()).toBe(0);
    expect(tecla('1').disabled).toBe(true);
  });

  it('mientras espera la respuesta los puntos quedan llenos y no se escribe ni se reenvia', async () => {
    await escribir('1234');
    anfitrion.cargando.set(true);
    await fixture.whenStable();

    expect(puntosLlenos()).toBe(4);
    expect(tecla('5').disabled).toBe(true);
    expect(anfitrion.envios).toHaveLength(1);
  });

  it('Entrar queda de respaldo: reintenta con el mismo PIN (p. ej. tras un corte)', async () => {
    await escribir('1234');
    anfitrion.mensaje.set('El sistema no responde');
    await fixture.whenStable();

    boton('Entrar').click();

    expect(puntosLlenos()).toBe(4);
    expect(anfitrion.envios).toHaveLength(2);
  });

  it('un PIN rechazado borra el PIN y el mensaje se anuncia como alerta', async () => {
    await escribir('0000');
    anfitrion.errores.set(1);
    anfitrion.mensaje.set('Usuario o PIN incorrecto');
    await fixture.whenStable();

    expect(puntosLlenos()).toBe(0);
    expect(boton('Entrar').disabled).toBe(true);
    expect(raiz.querySelector('[role="alert"]')?.textContent).toContain('Usuario o PIN incorrecto');
  });

  it('Limpiar, junto al 0, borra todo lo escrito', async () => {
    await escribir('12');

    tecla('Limpiar').click();
    await fixture.whenStable();

    expect(puntosLlenos()).toBe(0);
    expect(anfitrion.envios).toHaveLength(0);
  });
});
