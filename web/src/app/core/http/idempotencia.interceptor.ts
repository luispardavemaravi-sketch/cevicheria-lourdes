import { HttpContext, HttpContextToken, type HttpInterceptorFn } from '@angular/common/http';
import { uuidV4 } from '../../shared/util/uuid';
import { esRutaIdempotente } from './rutas-idempotentes';

export const ENCABEZADO_IDEMPOTENCIA = 'Idempotency-Key';

/**
 * Una accion del usuario ("Enviar pedido", "Cobrar"): da la misma clave mientras el cuerpo no cambie, y una
 * nueva si cambia (CLAUDE.md, regla 5). La pantalla crea una por accion y la conserva mientras el usuario puede
 * reintentar lo mismo (p. ej. el dialogo de cobro abierto); asi un reintento manual tras perder la respuesta no
 * cobra dos veces.
 *
 *   private readonly cobro = new AccionIdempotente();
 *   http.post(url, cuerpo, { context: conAccion(this.cobro) });
 */
export class AccionIdempotente {
  private clave: string | null = null;
  private huella: string | null = null;

  claveDe(cuerpo: unknown): string {
    const huella = JSON.stringify(cuerpo ?? null);
    if (this.clave === null || huella !== this.huella) {
      this.clave = uuidV4();
      this.huella = huella;
    }
    return this.clave;
  }
}

export const ACCION_IDEMPOTENTE = new HttpContextToken<AccionIdempotente | null>(() => null);

export function conAccion(accion: AccionIdempotente, contexto = new HttpContext()): HttpContext {
  return contexto.set(ACCION_IDEMPOTENTE, accion);
}

/**
 * Pone Idempotency-Key en los POST de RutasIdempotentes. Sin accion en el contexto, la peticion es su propia
 * accion (clave nueva). Va antes que reintentoInterceptor: los reintentos automaticos reenvian la misma peticion,
 * con la misma clave.
 */
export const idempotenciaInterceptor: HttpInterceptorFn = (req, next) => {
  if (!esRutaIdempotente(req.method, req.url) || req.headers.has(ENCABEZADO_IDEMPOTENCIA)) {
    return next(req);
  }
  const accion = req.context.get(ACCION_IDEMPOTENTE) ?? new AccionIdempotente();
  return next(req.clone({ setHeaders: { [ENCABEZADO_IDEMPOTENCIA]: accion.claveDe(req.body) } }));
};
