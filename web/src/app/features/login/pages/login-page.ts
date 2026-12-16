import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '../../../core/auth/auth.store';
import { destinoTrasLogin } from '../../../core/auth/guards';
import { mensajeDeError } from '../../../core/errores/mensajes';
import { leerProblema } from '../../../core/errores/problema';
import { VIBRACION, vibrar } from '../../../shared/util/haptica';
import { SonidoService } from '../../../shared/util/sonido';
import { type Credenciales, LoginService, normalizarUsuario } from '../data-access/login.service';
import { UltimoUsuarioService } from '../data-access/ultimo-usuario';
import { LoginVista } from '../ui/login-vista/login-vista';

export const MENSAJE_SIN_CONEXION = 'El sistema no responde. Revisa el wifi y toca "Entrar".';

/**
 * Login real (HU-01): POST /auth/login, guarda la sesion, recuerda al usuario en el dispositivo y va al panel del
 * rol (o a `volver`, si su rol puede abrirlo).
 *  - 401: el backend no distingue PIN incorrecto, usuario inexistente o desactivado (para no revelar usuarios):
 *    "Usuario o PIN incorrecto", sacude y borra el PIN.
 *  - 423 USUARIO_BLOQUEADO: minutos que faltan; sacude y borra el PIN.
 *  - Sin red o 503: el PIN queda escrito y "Entrar" reintenta (el login no lleva Idempotency-Key, asi que el
 *    interceptor no lo reintenta solo).
 */
@Component({
  selector: 'app-login-page',
  imports: [LoginVista],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-login-vista
      [recordado]="ultimo.usuario()"
      [cargando]="cargando()"
      [errores]="errores()"
      [mensaje]="mensaje()"
      (entrar)="entrar($event)"
    />
  `,
})
export class LoginPage {
  /** Query param `volver` (lo pone el guard al pedir un panel sin sesion). */
  readonly volver = input<string>();

  private readonly login = inject(LoginService);
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly sonido = inject(SonidoService);
  protected readonly ultimo = inject(UltimoUsuarioService);

  protected readonly cargando = signal(false);
  protected readonly errores = signal(0);
  protected readonly mensaje = signal<string | null>(null);

  protected async entrar(credenciales: Credenciales): Promise<void> {
    // El toque en Entrar es el gesto que el navegador exige para dejar sonar las alertas.
    this.sonido.activar();
    this.cargando.set(true);
    this.mensaje.set(null);
    try {
      const sesion = await this.login.iniciarSesion(credenciales);
      this.auth.iniciar(sesion);
      this.ultimo.recordar({
        username: normalizarUsuario(credenciales.username),
        nombre: sesion.nombre,
        rol: sesion.rol,
      });
      vibrar(VIBRACION.confirmacion);
      await this.router.navigateByUrl(destinoTrasLogin(sesion.rol, this.volver()));
    } catch (error) {
      const status = leerProblema(error)?.status;
      if (status === 401 || status === 423) {
        this.errores.update((n) => n + 1);
        this.mensaje.set(mensajeDeError(error));
      } else if (status === 0 || status === 503 || status === 502 || status === 504) {
        this.mensaje.set(MENSAJE_SIN_CONEXION);
      } else {
        this.mensaje.set(mensajeDeError(error));
      }
    } finally {
      this.cargando.set(false);
    }
  }
}
