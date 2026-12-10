import { HttpErrorResponse } from '@angular/common/http';
import { API } from '../../../core/http/api';
import { leerProblema } from '../../../core/errores/problema';

/** B-03: detalle de la caja abierta del dia operativo actual (404 CAJA_NO_ABIERTA si no hay abierta). */
export const RUTA_CAJA_ACTUAL = `${API}/cajas/actual`;
/** HU-18: abrir la caja del dia operativo con el sencillo inicial (ADMIN). */
export const RUTA_APERTURA_CAJA = `${API}/cajas/apertura`;

const MAX_ENTEROS = 8;

export interface CajaActual {
  readonly id: number;
  readonly fecha: string;
  readonly montoInicial: number;
  readonly estado: string;
  readonly efectivo: number;
  readonly yape: number;
  readonly totalVentas: number;
  readonly efectivoEsperado: number;
  readonly abiertaEn: string;
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;
const esNumero = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** `parse` de GET /cajas/actual (B-03). */
export function leerCajaActual(json: unknown): CajaActual {
  if (
    !esObjeto(json) ||
    !esNumero(json['id']) ||
    typeof json['fecha'] !== 'string' ||
    !esNumero(json['montoInicial']) ||
    typeof json['estado'] !== 'string' ||
    !esNumero(json['totalVentas']) ||
    !esNumero(json['efectivoEsperado']) ||
    typeof json['abiertaEn'] !== 'string'
  ) {
    throw new Error('GET /cajas/actual no devolvio la estructura esperada');
  }
  const porMetodo = esObjeto(json['ventasPorMetodo']) ? json['ventasPorMetodo'] : {};
  return {
    id: json['id'],
    fecha: json['fecha'],
    montoInicial: json['montoInicial'],
    estado: json['estado'],
    efectivo: esNumero(porMetodo['EFECTIVO']) ? porMetodo['EFECTIVO'] : 0,
    yape: esNumero(porMetodo['YAPE']) ? porMetodo['YAPE'] : 0,
    totalVentas: json['totalVentas'],
    efectivoEsperado: json['efectivoEsperado'],
    abiertaEn: json['abiertaEn'],
  };
}

/** `404` en GET /cajas/actual significa que aun no hay caja abierta para el dia operativo. */
export function esSinCajaAbierta(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}

/** RN-11: la caja de hoy ya se cerro y no se puede reabrir. */
export function esCajaCerradaHoy(error: unknown): boolean {
  return leerProblema(error)?.code === 'CAJA_YA_CERRADA';
}

/**
 * Edita una cadena de monto (`"50"`, `"50.5"`, `"0"`) tecla por tecla para `@Digits(integer=8, fraction=2)`.
 */
export function agregarTeclaMonto(actual: string, tecla: string): string {
  if (tecla === '.') {
    if (actual.includes('.')) {
      return actual;
    }
    return actual === '' ? '0.' : `${actual}.`;
  }
  if (!/^\d$/.test(tecla)) {
    return actual;
  }
  if (actual.includes('.')) {
    const [, dec = ''] = actual.split('.');
    return dec.length < 2 ? `${actual}${tecla}` : actual;
  }
  if (actual === '0') {
    return tecla;
  }
  return actual.length < MAX_ENTEROS ? `${actual}${tecla}` : actual;
}

export function borrarTeclaMonto(actual: string): string {
  return actual.slice(0, -1);
}

export function montoNumerico(texto: string): number | null {
  if (texto === '' || texto === '.') {
    return null;
  }
  const n = Number(texto);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

const HORA_LIMA = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatearHoraApertura(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? '—' : HORA_LIMA.format(new Date(ms));
}
