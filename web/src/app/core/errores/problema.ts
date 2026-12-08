import { HttpErrorResponse } from '@angular/common/http';

/** ProblemDetail (RFC 7807) del GlobalExceptionHandler: `code` estable y propiedades extra segun el error. */
export interface Problema {
  readonly status: number;
  readonly code: string | null;
  readonly detail: string | null;
  /** Errores de validacion (400 VALIDACION_FALLIDA). */
  readonly fields: readonly CampoInvalido[];
  /** El cuerpo completo, p. ej. la lista `cuentas` de CUENTAS_ABIERTAS. */
  readonly cuerpo: Readonly<Record<string, unknown>>;
}

export interface CampoInvalido {
  readonly campo: string;
  readonly mensaje: string;
}

/** Lee el ProblemDetail de un error HTTP; status 0 (sin red) y cuerpos que no son JSON dan code null. */
export function leerProblema(error: unknown): Problema | null {
  if (!(error instanceof HttpErrorResponse)) {
    return null;
  }
  const cuerpo = esObjeto(error.error) ? error.error : {};
  const code = cuerpo['code'];
  const detail = cuerpo['detail'];
  const fields = Array.isArray(cuerpo['fields']) ? cuerpo['fields'].filter(esCampo) : [];
  return {
    status: error.status,
    code: typeof code === 'string' ? code : null,
    detail: typeof detail === 'string' ? detail : null,
    fields,
    cuerpo,
  };
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esCampo(valor: unknown): valor is CampoInvalido {
  return (
    esObjeto(valor) && typeof valor['campo'] === 'string' && typeof valor['mensaje'] === 'string'
  );
}
