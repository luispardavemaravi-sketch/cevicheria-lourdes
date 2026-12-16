import { leerProblema, type Problema } from './problema';

type Mensaje = string | ((problema: Problema) => string);

/**
 * `code` del ProblemDetail -> mensaje para el usuario (CLAUDE.md, regla 4 del frontend). Corto, en espanol y
 * diciendo que hacer. Los codigos estan en el backend (excepciones de `shared.domain.exception` y
 * GlobalExceptionHandler). Un codigo que falte aqui cae al mensaje por status.
 */
export const MENSAJES_POR_CODIGO: Readonly<Record<string, Mensaje>> = {
  // Sesion y permisos
  CREDENCIALES_INVALIDAS: 'Usuario o PIN incorrecto',
  USUARIO_BLOQUEADO: (p) => conMinutos(p, 'Usuario bloqueado por intentos fallidos'),
  NO_AUTENTICADO: 'Tu sesión terminó. Vuelve a ingresar',
  ACCESO_DENEGADO: 'Tu rol no tiene permiso para esta operación',
  SERVICIO_NO_DISPONIBLE: 'El sistema no responde. Reintentando…',
  // Usuarios
  USUARIO_DUPLICADO: 'Ya existe un usuario con ese nombre',
  USUARIO_NO_ENCONTRADO: 'El usuario no existe',
  USERNAME_INVALIDO: 'El usuario lleva de 3 a 30 letras, números, punto o guion, sin espacios',
  PIN_INVALIDO: 'El PIN debe tener 4 dígitos',
  ULTIMO_ADMIN: 'No se puede desactivar al último administrador',
  // Carta
  PRODUCTO_DUPLICADO: 'Ya existe un producto con ese nombre',
  PRODUCTO_NO_ENCONTRADO: 'El producto no existe',
  PRODUCTO_INACTIVO: 'Ese producto ya no está en la carta',
  PRODUCTO_NO_DISPONIBLE: 'Ese plato está agotado',
  PRODUCTO_AGOTADO: 'Ese plato está agotado',
  PRECIO_INVALIDO: 'El precio debe ser mayor que cero',
  PRECIO_EN_PRESENTACION: 'El precio de una bebida va en cada presentación',
  CATEGORIA_NO_MODIFICABLE: 'La categoría de un producto no se puede cambiar',
  NOMBRE_INVALIDO: 'Revisa el nombre',
  PRESENTACION_REQUERIDA: 'Elige una presentación para la bebida',
  PRESENTACION_NO_VALIDA: 'Esa presentación no es de esta bebida',
  PRESENTACION_NO_APLICA: 'Ese producto no lleva presentación',
  PRESENTACION_INVALIDA: 'Revisa las presentaciones',
  PRESENTACION_DUPLICADA: 'Hay presentaciones repetidas',
  PRESENTACION_SOLO_EN_BEBIDA: 'Solo las bebidas llevan presentaciones',
  ACOMPANAMIENTO_DUPLICADO: 'Hay acompañamientos repetidos',
  ACOMPANAMIENTO_INVALIDO: 'Revisa los acompañamientos',
  ACOMPANAMIENTO_NO_PERTENECE: 'Ese acompañamiento no es de este plato',
  ACOMPANAMIENTO_SOLO_EN_PLATO: 'Solo los platos llevan acompañamientos',
  // Pedidos y cuentas
  MESA_INVALIDA: 'La mesa debe ser del 1 al 14',
  MESA_OCUPADA: 'Esa mesa ya tiene una cuenta abierta',
  MESA_DESTINO_IGUAL: 'La cuenta ya está en esa mesa',
  CLIENTE_INVALIDO: 'Escribe el nombre del cliente (máx. 30 letras)',
  CANTIDAD_INVALIDA: 'Revisa las cantidades',
  NOTA_INVALIDA: 'La nota admite hasta 80 letras',
  PEDIDO_VACIO: 'Agrega al menos un producto',
  PEDIDO_DEMASIADO_GRANDE: 'El pedido es demasiado grande; divídelo en dos',
  PEDIDO_NO_ENCONTRADO: 'El pedido no existe',
  PEDIDO_NO_PENDIENTE: 'Ese pedido ya no está pendiente',
  PEDIDO_NO_LISTO: 'Ese pedido todavía no está listo',
  PEDIDO_ANULADO: 'Ese pedido fue anulado',
  DESHACER_EXPIRADO: 'Ya pasaron los 10 segundos para deshacer',
  PARA_LLEVAR_SIN_PAGAR: 'Ese pedido para llevar aún no está pagado',
  CUENTA_NO_ENCONTRADA: 'La cuenta no existe',
  CUENTA_NO_ES_DE_MESA: 'Solo se agregan pedidos a cuentas de mesa',
  CUENTA_PAGADA: 'Esa cuenta ya está pagada',
  CUENTA_ANULADA: 'Esa cuenta fue anulada',
  CUENTA_SIN_CONSUMO: 'La cuenta no tiene consumo para cobrar',
  ITEM_NO_ENCONTRADO: 'Ese ítem no existe',
  ITEM_YA_ANULADO: 'Ese ítem ya estaba anulado',
  TAPER_SOLO_EN_MESA: 'El táper solo se agrega a cuentas de mesa',
  TAPER_NO_DISPONIBLE: 'El táper no está disponible en la carta',
  MOTIVO_REQUERIDO: 'Escribe el motivo',
  MOTIVO_INVALIDO: 'El motivo admite hasta 200 letras',
  // Caja
  CAJA_NO_ABIERTA: 'Primero abre la caja del día',
  CAJA_YA_ABIERTA: 'La caja de hoy ya está abierta',
  CAJA_YA_CERRADA: 'La caja de hoy ya se cerró',
  CAJA_NO_ENCONTRADA: 'No hay caja para ese día',
  CUENTAS_ABIERTAS: 'Hay cuentas abiertas: cóbralas o anúlalas antes de cerrar',
  MONTO_INICIAL_INVALIDO: 'Revisa el sencillo inicial',
  MONTO_INVALIDO: 'Revisa el monto',
  EFECTIVO_INSUFICIENTE: 'El efectivo recibido no alcanza para el total',
  EFECTIVO_CONTADO_INVALIDO: 'Revisa el efectivo contado',
  RECIBIDO_REQUERIDO: 'Escribe cuánto efectivo recibiste',
  RECIBIDO_SOLO_EFECTIVO: 'El monto recibido solo aplica al pago en efectivo',
  NRO_OPERACION_INVALIDO: 'Revisa el número de operación de Yape',
  NRO_OPERACION_SOLO_YAPE: 'El número de operación solo aplica a Yape',
  SUMA_PAGOS_NO_COINCIDE: 'La suma de efectivo y Yape debe coincidir exactamente con el total',
  MONTO_MIXTO_INVALIDO: 'Ingresa montos mayores que cero para efectivo y Yape',
  MONTO_SOLO_EN_MIXTO: 'Los montos separados solo aplican al pago mixto',
  OBSERVACION_REQUERIDA: 'Explica la diferencia de caja',
  OBSERVACION_INVALIDA: 'La observación es demasiado larga',
  // Gastos y reportes
  GASTO_NO_ENCONTRADO: 'El gasto no existe',
  GASTO_YA_ANULADO: 'Ese gasto ya fue anulado',
  GASTO_MES_CERRADO: 'Solo se pueden anular gastos del mes actual',
  CATEGORIA_NO_ES_DIARIA: 'Esa categoría es de gasto fijo',
  CATEGORIA_NO_ES_FIJA: 'Esa categoría es de gasto diario',
  FECHA_FUTURA: 'La fecha no puede ser futura',
  MES_FUTURO: 'El mes no puede ser futuro',
  RANGO_INVALIDO: 'La fecha inicial debe ser anterior a la final',
  RANGO_DEMASIADO_GRANDE: 'Elige un rango más corto',
  // Avisos e insumos
  AVISO_YA_PENDIENTE: 'Ese insumo ya fue pedido',
  AVISO_NO_ENCONTRADO: 'El aviso no existe',
  AVISO_TRANSICION_INVALIDA: 'Ese aviso ya cambió de estado',
  INSUMO_NO_ENCONTRADO: 'El insumo no existe',
  INSUMO_INACTIVO: 'Ese insumo está desactivado',
  INSUMO_DUPLICADO: 'Hay insumos con el mismo nombre',
  INSUMO_REPETIDO: 'Hay insumos repetidos',
  INSUMO_NOMBRE_INVALIDO: 'Revisa el nombre del insumo',
  INSUMOS_INCOMPLETOS: 'La lista debe incluir todos los insumos',
  DEMASIADOS_INSUMOS: 'Hay demasiados insumos',
  // Protocolo y sistema
  CONFLICTO_CONCURRENTE: 'Otra persona cambió esto. Vuelve a cargar e intenta de nuevo',
  VALIDACION_FALLIDA: 'Hay datos inválidos. Revisa el formulario',
  IDEMPOTENCY_KEY_REUTILIZADA: 'La operación cambió mientras se reintentaba. Vuelve a enviarla',
  IDEMPOTENCY_KEY_REQUERIDA: 'Error de la aplicación. Recarga la página',
  IDEMPOTENCY_KEY_INVALIDA: 'Error de la aplicación. Recarga la página',
  ERROR_INTERNO: 'Ocurrió un error inesperado. Intenta de nuevo',
};

const MENSAJE_POR_STATUS: Readonly<Record<number, string>> = {
  0: 'Sin conexión con el sistema. Revisa el wifi',
  400: 'Hay datos inválidos. Revisa el formulario',
  401: 'Tu sesión terminó. Vuelve a ingresar',
  403: 'Tu rol no tiene permiso para esta operación',
  404: 'No se encontró lo que buscabas',
  409: 'La operación no se puede hacer en el estado actual',
  422: 'La operación no cumple una regla del negocio',
  423: 'Usuario bloqueado por un momento',
  503: 'El sistema no responde. Intenta en unos segundos',
};

export const MENSAJE_GENERICO = 'Ocurrió un error inesperado. Intenta de nuevo';

/** Mensaje para mostrar de cualquier error (HTTP o no). Nunca muestra textos internos del servidor sin code. */
export function mensajeDeError(error: unknown): string {
  const problema = leerProblema(error);
  if (!problema) {
    return MENSAJE_GENERICO;
  }
  const mensaje = problema.code ? MENSAJES_POR_CODIGO[problema.code] : undefined;
  if (typeof mensaje === 'function') {
    return mensaje(problema);
  }
  return mensaje ?? MENSAJE_POR_STATUS[problema.status] ?? MENSAJE_GENERICO;
}

/** El backend dice "... en N minutos" en `detail`: se conservan los minutos que quedan. */
function conMinutos(problema: Problema, base: string): string {
  const minutos = /(\d+)\s*minuto/.exec(problema.detail ?? '')?.[1];
  if (!minutos) {
    return `${base}. Espera unos minutos`;
  }
  return `${base}. Intenta de nuevo en ${minutos} ${minutos === '1' ? 'minuto' : 'minutos'}`;
}
