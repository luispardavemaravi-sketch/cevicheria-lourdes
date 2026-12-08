import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { esSesion, type Sesion } from '../../../core/auth/sesion';
import { RUTA_LOGIN } from '../../../core/http/api';

export interface Credenciales {
  readonly username: string;
  readonly pin: string;
}

/** POST /auth/login. Nunca registra el PIN; el cuerpo solo viaja a la API. */
@Injectable({ providedIn: 'root' })
export class LoginService {
  private readonly http = inject(HttpClient);

  async iniciarSesion(credenciales: Credenciales): Promise<Sesion> {
    const respuesta = await firstValueFrom(
      this.http.post<unknown>(RUTA_LOGIN, {
        username: normalizarUsuario(credenciales.username),
        pin: credenciales.pin,
      }),
    );
    if (!esSesion(respuesta)) {
      throw new Error('Respuesta de login inesperada');
    }
    const { token, usuarioId, nombre, rol, expiraEn } = respuesta;
    return { token, usuarioId, nombre, rol, expiraEn };
  }
}

/** El backend compara en minusculas y sin espacios en los extremos (HU-01): igual aqui, para recordarlo igual. */
export function normalizarUsuario(username: string): string {
  return username.trim().toLowerCase();
}
