import { HttpErrorResponse } from '@angular/common/http';
import { API } from '../../../core/http/api';
import { leerProblema } from '../../../core/errores/problema';

/** B-03: detalle de la caja abierta del dia operativo actual (404 CAJA_NO_ABIERTA si no hay abierta). */
export const RUTA_CAJA_ACTUAL = `${API}/cajas/actual`;
/** HU-18: abrir la caja del dia operativo con el sencillo inicial (ADMIN). */
export const RUTA_APERTURA_CAJA = `${API}/cajas/apertura`;
/** B-02 / HU-19: cuentas abiertas pendientes de cobro. */
export const RUTA_CUENTAS_ABIERTAS = `${API}/cuentas?estado=ABIERTA&size=100`;
/** HU-19: registrar pago en EFECTIVO o YAPE (con Idempotency-Key automatico). */
export const rutaPagos = (cuentaId: number) => `${API}/cuentas/${cuentaId}/pagos`;
/** HU-21: cerrar la caja abierta del dia operativo con el efectivo contado (ADMIN). */
export const rutaCierreCaja = (cajaId: number) => `${API}/cajas/${cajaId}/cierre`;

const MAX_ENTEROS = 8;

export type MetodoPago = 'EFECTIVO' | 'YAPE' | 'MIXTO';

export interface PagoDetalle {
  readonly id: number;
  readonly metodo: 'EFECTIVO' | 'YAPE';
  readonly monto: number;
  readonly recibido: number | null;
  readonly vuelto: number | null;
  readonly nroOperacion: string | null;
}

export interface CuentaPorCobrar {
  readonly id: number;
  readonly tipo: 'MESA' | 'PARA_LLEVAR';
  readonly mesa: number | null;
  readonly cliente: string | null;
  /** Total calculado por el backend; aqui solo se formatea. */
  readonly total: number;
  readonly abiertaEn: string;
}

export interface CobroRealizado {
  readonly pagoId: number;
  readonly cuentaId: number;
  readonly mesa: number | null;
  readonly cliente: string | null;
  readonly metodo: MetodoPago;
  readonly total: number;
  readonly recibido: number | null;
  readonly vuelto: number | null;
  readonly nroOperacion: string | null;
  readonly pagos?: readonly PagoDetalle[];
}

export interface CierreCajaRealizado {
  readonly id: number;
  readonly fecha: string;
  readonly estado: string;
  readonly montoInicial: number;
  readonly efectivo: number;
  readonly yape: number;
  readonly totalVentas: number;
  readonly efectivoEsperado: number;
  readonly efectivoContado: number;
  readonly diferencia: number;
  readonly observacion: string | null;
  readonly abiertaPor: number;
  readonly cerradaPor: number;
  readonly cerradaEn: string;
}

export interface CuentaBloqueoCierre {
  readonly id: number;
  readonly tipo: 'MESA' | 'PARA_LLEVAR';
  readonly mesa: number | null;
  readonly cliente: string | null;
  readonly total: number;
  readonly creadaEn: string;
}

export interface ErrorCuentasAbiertas {
  readonly totalCuentas: number;
  readonly cuentas: readonly CuentaBloqueoCierre[];
}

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

const FECHA_HORA_LIMA = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatearFechaHoraCorta(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? '—' : FECHA_HORA_LIMA.format(new Date(ms));
}

function leerCuentaPorCobrar(v: unknown): CuentaPorCobrar | null {
  if (
    !esObjeto(v) ||
    !esNumero(v['id']) ||
    (v['tipo'] !== 'MESA' && v['tipo'] !== 'PARA_LLEVAR') ||
    !esNumero(v['total']) ||
    typeof v['abiertaEn'] !== 'string'
  ) {
    return null;
  }
  return {
    id: v['id'],
    tipo: v['tipo'],
    mesa: esNumero(v['mesa']) ? v['mesa'] : null,
    cliente: typeof v['cliente'] === 'string' && v['cliente'] ? v['cliente'] : null,
    total: v['total'],
    abiertaEn: v['abiertaEn'],
  };
}

/** `parse` de GET /cuentas?estado=ABIERTA&size=100. */
export function leerCuentasPorCobrar(json: unknown): CuentaPorCobrar[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /cuentas no devolvio una pagina');
  }
  return json['contenido']
    .map(leerCuentaPorCobrar)
    .filter((c): c is CuentaPorCobrar => c !== null);
}

/** `parse` de POST /cuentas/{id}/pagos (HU-19 / HU-20). `vuelto` lo calcula el backend. */
export function leerCobroRealizado(json: unknown): CobroRealizado {
  if (
    !esObjeto(json) ||
    !esNumero(json['pagoId']) ||
    !esNumero(json['cuentaId']) ||
    (json['metodo'] !== 'EFECTIVO' && json['metodo'] !== 'YAPE' && json['metodo'] !== 'MIXTO') ||
    !esNumero(json['total'])
  ) {
    throw new Error('POST /pagos no devolvio la confirmacion esperada');
  }
  const recibido = esNumero(json['recibido']) ? json['recibido'] : null;
  const vuelto = esNumero(json['vuelto']) ? json['vuelto'] : null;
  const nroOperacion = typeof json['nroOperacion'] === 'string' ? json['nroOperacion'] : null;
  const pagosCrudos = Array.isArray(json['pagos']) ? json['pagos'] : null;
  const pagos: PagoDetalle[] = pagosCrudos
    ? pagosCrudos
        .filter(
          (p): p is Objeto =>
            esObjeto(p) &&
            esNumero(p['id']) &&
            (p['metodo'] === 'EFECTIVO' || p['metodo'] === 'YAPE') &&
            esNumero(p['monto']),
        )
        .map((p) => ({
          id: p['id'] as number,
          metodo: p['metodo'] as 'EFECTIVO' | 'YAPE',
          monto: p['monto'] as number,
          recibido: esNumero(p['recibido']) ? (p['recibido'] as number) : null,
          vuelto: esNumero(p['vuelto']) ? (p['vuelto'] as number) : null,
          nroOperacion: typeof p['nroOperacion'] === 'string' ? (p['nroOperacion'] as string) : null,
        }))
    : json['metodo'] === 'MIXTO'
      ? []
      : [
          {
            id: json['pagoId'],
            metodo: json['metodo'],
            monto: json['total'],
            recibido,
            vuelto,
            nroOperacion,
          },
        ];
  return {
    pagoId: json['pagoId'],
    cuentaId: json['cuentaId'],
    mesa: esNumero(json['mesa']) ? json['mesa'] : null,
    cliente: typeof json['cliente'] === 'string' && json['cliente'] ? json['cliente'] : null,
    metodo: json['metodo'],
    total: json['total'],
    recibido,
    vuelto,
    nroOperacion,
    pagos,
  };
}

export function etiquetaCuenta(c: {
  readonly tipo?: 'MESA' | 'PARA_LLEVAR';
  readonly mesa: number | null;
  readonly cliente: string | null;
}): string {
  if (c.mesa !== null) {
    return `Mesa ${c.mesa}`;
  }
  return c.cliente ? `Para llevar · ${c.cliente}` : 'Para llevar';
}

/** `parse` de POST /cajas/{id}/cierre (HU-21). */
export function leerCierreCaja(json: unknown): CierreCajaRealizado {
  if (
    !esObjeto(json) ||
    !esNumero(json['id']) ||
    typeof json['fecha'] !== 'string' ||
    typeof json['estado'] !== 'string' ||
    !esNumero(json['montoInicial']) ||
    !esNumero(json['totalVentas']) ||
    !esNumero(json['efectivoEsperado']) ||
    !esNumero(json['efectivoContado']) ||
    !esNumero(json['diferencia']) ||
    !esNumero(json['abiertaPor']) ||
    !esNumero(json['cerradaPor']) ||
    typeof json['cerradaEn'] !== 'string'
  ) {
    throw new Error('POST /cajas/cierre no devolvio la estructura esperada');
  }
  const porMetodo = esObjeto(json['ventasPorMetodo']) ? json['ventasPorMetodo'] : {};
  return {
    id: json['id'],
    fecha: json['fecha'],
    estado: json['estado'],
    montoInicial: json['montoInicial'],
    efectivo: esNumero(porMetodo['EFECTIVO']) ? porMetodo['EFECTIVO'] : 0,
    yape: esNumero(porMetodo['YAPE']) ? porMetodo['YAPE'] : 0,
    totalVentas: json['totalVentas'],
    efectivoEsperado: json['efectivoEsperado'],
    efectivoContado: json['efectivoContado'],
    diferencia: json['diferencia'],
    observacion: typeof json['observacion'] === 'string' && json['observacion'] ? json['observacion'] : null,
    abiertaPor: json['abiertaPor'],
    cerradaPor: json['cerradaPor'],
    cerradaEn: json['cerradaEn'],
  };
}

function leerCuentaBloqueo(v: unknown): CuentaBloqueoCierre | null {
  if (
    !esObjeto(v) ||
    !esNumero(v['id']) ||
    (v['tipo'] !== 'MESA' && v['tipo'] !== 'PARA_LLEVAR') ||
    !esNumero(v['total']) ||
    typeof v['creadaEn'] !== 'string'
  ) {
    return null;
  }
  return {
    id: v['id'],
    tipo: v['tipo'],
    mesa: esNumero(v['mesa']) ? v['mesa'] : null,
    cliente: typeof v['cliente'] === 'string' && v['cliente'] ? v['cliente'] : null,
    total: v['total'],
    creadaEn: v['creadaEn'],
  };
}

/** Extrae el detalle de cuentas sin cobrar del 409 CUENTAS_ABIERTAS (RN-11, HU-21). */
export function leerCuentasAbiertasDeError(error: unknown): ErrorCuentasAbiertas | null {
  const problema = leerProblema(error);
  if (problema?.code !== 'CUENTAS_ABIERTAS') {
    return null;
  }
  const listaCruda = problema.cuerpo['cuentas'];
  const cuentas = Array.isArray(listaCruda)
    ? listaCruda.map(leerCuentaBloqueo).filter((c): c is CuentaBloqueoCierre => c !== null)
    : [];
  const totalCrudo = problema.cuerpo['totalCuentas'];
  const totalCuentas = esNumero(totalCrudo) ? totalCrudo : cuentas.length;
  return { totalCuentas, cuentas };
}
