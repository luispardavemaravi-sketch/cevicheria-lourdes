import type { Rol } from '../auth/sesion';

/**
 * Contrato del tiempo real (seccion WebSocket de CLAUDE.md), copiado de los records `*Mensaje` del backend
 * (`infrastructure/adapter/out/ws`). El WebSocket no esta en OpenAPI, asi que los tipos viven aqui. Jackson omite
 * los campos nulos: por eso `mesa`, `cliente`, `nota`, `preparandoEn` y `listoEn` son opcionales.
 *
 * Los eventos NO son la fuente de verdad: avisan que algo cambio. La verdad es REST; al (re)conectar cada pantalla
 * vuelve a cargar por REST (ver TiempoRealService.alResincronizar).
 */
export const TOPICOS = [
  '/topic/cocina',
  '/topic/avisos',
  '/topic/mesas',
  '/topic/pedidos-listos',
] as const;
export type Topico = (typeof TOPICOS)[number];

/**
 * Lo que el backend deja suscribir a cada rol (StompSeguridadInterceptor.PERMISOS + RoleHierarchy ADMIN > MOZO,
 * ADMIN > COCINA). Suscribirse a un topico no permitido hace que el servidor responda ERROR y cierre el socket,
 * y con B-04 el backend ya admite MOZO en /topic/avisos.
 */
export const TOPICOS_POR_ROL: Record<Rol, readonly Topico[]> = {
  COCINA: ['/topic/cocina', '/topic/avisos'],
  MOZO: ['/topic/mesas', '/topic/pedidos-listos', '/topic/avisos'],
  ADMIN: ['/topic/cocina', '/topic/avisos', '/topic/mesas', '/topic/pedidos-listos'],
};

/** ComandaMensaje: pedido que entra a la cola (de mesa al registrarse; para llevar al pagarse). Sin `tipo`. */
export interface Comanda {
  readonly pedidoId: number;
  readonly cuentaId: number;
  readonly mesa?: number;
  readonly cliente?: string;
  readonly creadoEn: string;
  readonly items: readonly {
    readonly detalleId: number;
    readonly descripcion: string;
    readonly cantidad: number;
    readonly nota?: string;
    readonly sin: readonly string[];
  }[];
}

export interface PedidoAnuladoEnCocina {
  readonly tipo: 'PEDIDO_ANULADO';
  readonly pedidoId: number;
  readonly cuentaId: number;
  readonly mesa?: number;
}

export interface ItemAnulado {
  readonly tipo: 'ITEM_ANULADO';
  readonly pedidoId: number;
  readonly itemId: number;
  readonly mesa?: number;
}

export interface DisponibilidadCambiada {
  readonly tipo: 'PRODUCTO_AGOTADO' | 'PRODUCTO_DISPONIBLE';
  readonly productoId: number;
  readonly nombre: string;
  readonly en: string;
}

export interface MesaCambiadaEnCocina {
  readonly tipo: 'MESA_CAMBIADA';
  readonly cuentaId: number;
  readonly mesaOrigen: number;
  readonly mesaDestino: number;
  readonly en: string;
}

export type MensajeCocina =
  | Comanda
  | PedidoAnuladoEnCocina
  | ItemAnulado
  | DisponibilidadCambiada
  | MesaCambiadaEnCocina;

/** AvisoMensaje: aviso nuevo, escalado (RN-19) o que cambia de estado. */
export interface AvisoInsumo {
  readonly id: number;
  readonly insumoId: number;
  readonly insumo: string;
  readonly prioridad: 'NORMAL' | 'URGENTE';
  readonly estado: 'PENDIENTE' | 'PREPARANDO' | 'LISTO';
  readonly creadoEn: string;
  readonly preparandoEn?: string;
  readonly listoEn?: string;
}

export type EstadoMesa = 'LIBRE' | 'OCUPADA' | 'PEDIDO_LISTO';

/** MesaMensaje: unico evento de /topic/mesas, solo si el estado cambia. */
export interface MesaEstadoCambiado {
  readonly tipo: 'MESA_ESTADO_CAMBIADO';
  readonly mesa: number;
  readonly estado: EstadoMesa;
}

/** PedidoListoMensaje. */
export interface AvisoPedidoListo {
  readonly tipo: 'PEDIDO_LISTO' | 'PEDIDO_LISTO_DESHECHO' | 'PEDIDO_ENTREGADO' | 'PEDIDO_ANULADO';
  readonly pedidoId: number;
  readonly cuentaId: number;
  readonly mesa?: number;
  readonly cliente?: string;
  readonly en: string;
}

export interface MensajePorTopico {
  '/topic/cocina': MensajeCocina;
  '/topic/avisos': AvisoInsumo;
  '/topic/mesas': MesaEstadoCambiado;
  '/topic/pedidos-listos': AvisoPedidoListo;
}

// ---- Validacion: un mensaje que no calza con el contrato se descarta (con un warn), nunca rompe la app. ----

type Objeto = Record<string, unknown>;

const esObjeto = (v: unknown): v is Objeto =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const esEntero = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const esTexto = (v: unknown): v is string => typeof v === 'string';
const esInstante = (v: unknown): v is string => esTexto(v) && !Number.isNaN(Date.parse(v));
const opcional = (v: unknown, prueba: (x: unknown) => boolean): boolean =>
  v === undefined || v === null || prueba(v);
const unoDe =
  <T extends string>(...valores: readonly T[]) =>
  (v: unknown): v is T =>
    esTexto(v) && (valores as readonly string[]).includes(v);

function esComanda(m: Objeto): boolean {
  return (
    m['tipo'] === undefined &&
    esEntero(m['pedidoId']) &&
    esEntero(m['cuentaId']) &&
    opcional(m['mesa'], esEntero) &&
    opcional(m['cliente'], esTexto) &&
    esInstante(m['creadoEn']) &&
    Array.isArray(m['items']) &&
    m['items'].every(
      (i: unknown) =>
        esObjeto(i) &&
        esEntero(i['detalleId']) &&
        esTexto(i['descripcion']) &&
        esEntero(i['cantidad']) &&
        opcional(i['nota'], esTexto) &&
        Array.isArray(i['sin']) &&
        i['sin'].every(esTexto),
    )
  );
}

function esMensajeCocina(m: Objeto): boolean {
  switch (m['tipo']) {
    case undefined:
      return esComanda(m);
    case 'PEDIDO_ANULADO':
      return esEntero(m['pedidoId']) && esEntero(m['cuentaId']) && opcional(m['mesa'], esEntero);
    case 'ITEM_ANULADO':
      return esEntero(m['pedidoId']) && esEntero(m['itemId']) && opcional(m['mesa'], esEntero);
    case 'PRODUCTO_AGOTADO':
    case 'PRODUCTO_DISPONIBLE':
      return esEntero(m['productoId']) && esTexto(m['nombre']) && esInstante(m['en']);
    case 'MESA_CAMBIADA':
      return (
        esEntero(m['cuentaId']) &&
        esEntero(m['mesaOrigen']) &&
        esEntero(m['mesaDestino']) &&
        esInstante(m['en'])
      );
    default:
      return false;
  }
}

function esAviso(m: Objeto): boolean {
  return (
    esEntero(m['id']) &&
    esEntero(m['insumoId']) &&
    esTexto(m['insumo']) &&
    unoDe('NORMAL', 'URGENTE')(m['prioridad']) &&
    unoDe('PENDIENTE', 'PREPARANDO', 'LISTO')(m['estado']) &&
    esInstante(m['creadoEn']) &&
    opcional(m['preparandoEn'], esInstante) &&
    opcional(m['listoEn'], esInstante)
  );
}

function esMesa(m: Objeto): boolean {
  return (
    m['tipo'] === 'MESA_ESTADO_CAMBIADO' &&
    esEntero(m['mesa']) &&
    unoDe('LIBRE', 'OCUPADA', 'PEDIDO_LISTO')(m['estado'])
  );
}

function esPedidoListo(m: Objeto): boolean {
  return (
    unoDe(
      'PEDIDO_LISTO',
      'PEDIDO_LISTO_DESHECHO',
      'PEDIDO_ENTREGADO',
      'PEDIDO_ANULADO',
    )(m['tipo']) &&
    esEntero(m['pedidoId']) &&
    esEntero(m['cuentaId']) &&
    opcional(m['mesa'], esEntero) &&
    opcional(m['cliente'], esTexto) &&
    esInstante(m['en'])
  );
}

const VALIDADORES: Record<Topico, (m: Objeto) => boolean> = {
  '/topic/cocina': esMensajeCocina,
  '/topic/avisos': esAviso,
  '/topic/mesas': esMesa,
  '/topic/pedidos-listos': esPedidoListo,
};

/** Devuelve el mensaje tipado si el cuerpo (JSON) calza con el contrato del topico; si no, null. */
export function leerMensaje<T extends Topico>(
  topico: T,
  cuerpo: string,
): MensajePorTopico[T] | null {
  let valor: unknown;
  try {
    valor = JSON.parse(cuerpo);
  } catch {
    return null;
  }
  return esObjeto(valor) && VALIDADORES[topico](valor)
    ? (valor as unknown as MensajePorTopico[T])
    : null;
}
