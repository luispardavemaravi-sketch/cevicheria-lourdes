import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { MENSAJE_GENERICO, MENSAJES_POR_CODIGO, mensajeDeError } from './mensajes';
import { leerProblema } from './problema';

function problema(status: number, cuerpo: unknown): HttpErrorResponse {
  return new HttpErrorResponse({
    status,
    error: cuerpo,
    headers: new HttpHeaders({ 'Content-Type': 'application/problem+json' }),
  });
}

/** Codigos de error que lanza el backend (excepciones de dominio, GlobalExceptionHandler y filtros). */
const CODIGOS_DEL_BACKEND = [
  'ACCESO_DENEGADO',
  'ACOMPANAMIENTO_DUPLICADO',
  'ACOMPANAMIENTO_INVALIDO',
  'ACOMPANAMIENTO_NO_PERTENECE',
  'ACOMPANAMIENTO_SOLO_EN_PLATO',
  'AVISO_NO_ENCONTRADO',
  'AVISO_TRANSICION_INVALIDA',
  'AVISO_YA_PENDIENTE',
  'CAJA_NO_ABIERTA',
  'CAJA_NO_ENCONTRADA',
  'CAJA_YA_ABIERTA',
  'CAJA_YA_CERRADA',
  'CANTIDAD_INVALIDA',
  'CATEGORIA_NO_ES_DIARIA',
  'CATEGORIA_NO_ES_FIJA',
  'CATEGORIA_NO_MODIFICABLE',
  'CLIENTE_INVALIDO',
  'CONFLICTO_CONCURRENTE',
  'CREDENCIALES_INVALIDAS',
  'CUENTAS_ABIERTAS',
  'CUENTA_ANULADA',
  'CUENTA_NO_ENCONTRADA',
  'CUENTA_NO_ES_DE_MESA',
  'CUENTA_PAGADA',
  'CUENTA_SIN_CONSUMO',
  'DEMASIADOS_INSUMOS',
  'DESHACER_EXPIRADO',
  'EFECTIVO_CONTADO_INVALIDO',
  'EFECTIVO_INSUFICIENTE',
  'ERROR_INTERNO',
  'FECHA_FUTURA',
  'IDEMPOTENCY_KEY_INVALIDA',
  'IDEMPOTENCY_KEY_REQUERIDA',
  'IDEMPOTENCY_KEY_REUTILIZADA',
  'INSUMOS_INCOMPLETOS',
  'INSUMO_DUPLICADO',
  'INSUMO_INACTIVO',
  'INSUMO_NOMBRE_INVALIDO',
  'INSUMO_NO_ENCONTRADO',
  'INSUMO_REPETIDO',
  'ITEM_NO_ENCONTRADO',
  'ITEM_YA_ANULADO',
  'MESA_INVALIDA',
  'MESA_OCUPADA',
  'MES_FUTURO',
  'MONTO_INICIAL_INVALIDO',
  'MONTO_INVALIDO',
  'MOTIVO_INVALIDO',
  'MOTIVO_REQUERIDO',
  'NOMBRE_INVALIDO',
  'NOTA_INVALIDA',
  'NO_AUTENTICADO',
  'NRO_OPERACION_INVALIDO',
  'NRO_OPERACION_SOLO_YAPE',
  'OBSERVACION_INVALIDA',
  'OBSERVACION_REQUERIDA',
  'PARA_LLEVAR_SIN_PAGAR',
  'PEDIDO_ANULADO',
  'PEDIDO_DEMASIADO_GRANDE',
  'PEDIDO_NO_ENCONTRADO',
  'PEDIDO_NO_LISTO',
  'PEDIDO_NO_PENDIENTE',
  'PEDIDO_VACIO',
  'PIN_INVALIDO',
  'PRECIO_EN_PRESENTACION',
  'PRECIO_INVALIDO',
  'PRESENTACION_DUPLICADA',
  'PRESENTACION_INVALIDA',
  'PRESENTACION_NO_APLICA',
  'PRESENTACION_NO_VALIDA',
  'PRESENTACION_REQUERIDA',
  'PRESENTACION_SOLO_EN_BEBIDA',
  'PRODUCTO_DUPLICADO',
  'PRODUCTO_INACTIVO',
  'PRODUCTO_NO_DISPONIBLE',
  'PRODUCTO_NO_ENCONTRADO',
  'RANGO_DEMASIADO_GRANDE',
  'RANGO_INVALIDO',
  'RECIBIDO_REQUERIDO',
  'RECIBIDO_SOLO_EFECTIVO',
  'SERVICIO_NO_DISPONIBLE',
  'TAPER_NO_DISPONIBLE',
  'TAPER_SOLO_EN_MESA',
  'ULTIMO_ADMIN',
  'USERNAME_INVALIDO',
  'USUARIO_BLOQUEADO',
  'USUARIO_DUPLICADO',
  'USUARIO_NO_ENCONTRADO',
  'VALIDACION_FALLIDA',
];

describe('mensajes de error por code', () => {
  it('todo codigo de negocio del backend tiene mensaje', () => {
    const faltan = CODIGOS_DEL_BACKEND.filter((c) => !(c in MENSAJES_POR_CODIGO));

    expect(faltan).toEqual([]);
  });

  it('traduce el code del ProblemDetail, no el detail del servidor', () => {
    const error = problema(409, { code: 'MESA_OCUPADA', detail: 'La mesa 4 tiene la cuenta 12' });

    expect(mensajeDeError(error)).toBe('Esa mesa ya tiene una cuenta abierta');
  });

  it('USUARIO_BLOQUEADO conserva los minutos que quedan', () => {
    const uno = problema(423, {
      code: 'USUARIO_BLOQUEADO',
      detail: 'Usuario bloqueado por intentos fallidos. Intenta de nuevo en 1 minuto',
    });
    const cinco = problema(423, { code: 'USUARIO_BLOQUEADO', detail: '... en 5 minutos' });
    const sinDetalle = problema(423, { code: 'USUARIO_BLOQUEADO' });

    expect(mensajeDeError(uno)).toBe(
      'Usuario bloqueado por intentos fallidos. Intenta de nuevo en 1 minuto',
    );
    expect(mensajeDeError(cinco)).toContain('en 5 minutos');
    expect(mensajeDeError(sinDetalle)).toBe(
      'Usuario bloqueado por intentos fallidos. Espera unos minutos',
    );
  });

  it('sin code (o con uno desconocido) usa el mensaje del status', () => {
    expect(mensajeDeError(problema(404, '<html>Not found</html>'))).toBe(
      'No se encontró lo que buscabas',
    );
    expect(mensajeDeError(problema(409, { code: 'NUEVO_CODIGO' }))).toBe(
      'La operación no se puede hacer en el estado actual',
    );
  });

  it('status 0 (sin red) pide revisar el wifi; un error que no es HTTP da el generico', () => {
    expect(mensajeDeError(new HttpErrorResponse({ status: 0 }))).toContain('Revisa el wifi');
    expect(mensajeDeError(new Error('x'))).toBe(MENSAJE_GENERICO);
    expect(mensajeDeError(problema(418, {}))).toBe(MENSAJE_GENERICO);
  });

  it('leerProblema expone code, fields y el cuerpo completo (p. ej. cuentas de CUENTAS_ABIERTAS)', () => {
    const error = problema(400, {
      code: 'VALIDACION_FALLIDA',
      detail: 'Hay campos con datos invalidos',
      fields: [{ campo: 'mesa', mensaje: 'debe ser <= 14' }, { basura: true }],
      cuentas: [{ id: 3 }],
    });

    const leido = leerProblema(error);

    expect(leido?.code).toBe('VALIDACION_FALLIDA');
    expect(leido?.fields).toEqual([{ campo: 'mesa', mensaje: 'debe ser <= 14' }]);
    expect(leido?.cuerpo['cuentas']).toEqual([{ id: 3 }]);
    expect(leerProblema('no http')).toBeNull();
  });
});
