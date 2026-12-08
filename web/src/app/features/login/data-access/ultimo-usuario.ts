import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { esRol, type Rol } from '../../../core/auth/sesion';

export const CLAVE_ULTIMO_USUARIO = 'cl.ultimo-usuario';

export interface UsuarioRecordado {
  readonly username: string;
  readonly nombre: string;
  readonly rol: Rol;
}

/**
 * Ultimo usuario que entro en este dispositivo: el login lo ofrece y solo pide el PIN. No hay un endpoint publico
 * con la lista de usuarios (y no se crea: revelaria quien trabaja en el local a cualquiera de la red). Sobrevive
 * al logout a proposito; nunca guarda el PIN ni el token.
 */
@Injectable({ providedIn: 'root' })
export class UltimoUsuarioService {
  private readonly ventana = inject(DOCUMENT).defaultView;
  private readonly actual = signal<UsuarioRecordado | null>(this.leer());

  readonly usuario = this.actual.asReadonly();

  recordar(usuario: UsuarioRecordado): void {
    this.actual.set(usuario);
    try {
      this.ventana?.localStorage.setItem(CLAVE_ULTIMO_USUARIO, JSON.stringify(usuario));
    } catch {
      // Sin almacenamiento solo se pierde el atajo: el login sigue funcionando.
    }
  }

  olvidar(): void {
    this.actual.set(null);
    try {
      this.ventana?.localStorage.removeItem(CLAVE_ULTIMO_USUARIO);
    } catch {
      // Nada que borrar.
    }
  }

  private leer(): UsuarioRecordado | null {
    try {
      const crudo = this.ventana?.localStorage.getItem(CLAVE_ULTIMO_USUARIO);
      const valor: unknown = crudo ? JSON.parse(crudo) : null;
      if (typeof valor !== 'object' || valor === null) {
        return null;
      }
      const v = valor as Record<string, unknown>;
      return typeof v['username'] === 'string' && typeof v['nombre'] === 'string' && esRol(v['rol'])
        ? { username: v['username'], nombre: v['nombre'], rol: v['rol'] }
        : null;
    } catch {
      return null;
    }
  }
}
