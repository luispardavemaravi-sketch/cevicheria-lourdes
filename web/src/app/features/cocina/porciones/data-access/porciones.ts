import { API } from '../../../../core/http/api';

/** HU-17: porciones vendidas y pendientes del dia operativo (Lima, RN-14). */
export const RUTA_PORCIONES = `${API}/cocina/porciones?size=100`;
/** HU-06: platos activos de la carta con su flag `disponible`. */
export const RUTA_PLATOS_CARTA = `${API}/productos?size=100`;
export const rutaDisponibilidad = (productoId: number) =>
  `${API}/productos/${productoId}/disponibilidad`;

export interface PlatoPorciones {
  readonly productoId: number;
  readonly plato: string;
  readonly vendidas: number;
  readonly preparadas: number;
  readonly pendientes: number;
}

export interface PorcionesDelDia {
  readonly fecha: string;
  readonly totalVendidas: number;
  readonly totalPreparadas: number;
  readonly totalPendientes: number;
  readonly platos: readonly PlatoPorciones[];
}

export interface PlatoCarta {
  readonly id: number;
  readonly nombre: string;
  readonly disponible: boolean;
}

export interface FilaPorciones {
  readonly productoId: number;
  readonly nombre: string;
  readonly vendidas: number;
  readonly preparadas: number;
  readonly pendientes: number;
  readonly disponible: boolean;
  /** False si el plato vendio hoy antes de ser dado de baja (no admite cambio de disponibilidad). */
  readonly activoEnCarta: boolean;
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;
const esNumeroNoNegativo = (v: unknown): v is number => typeof v === 'number' && v >= 0;

function leerPlatoPorciones(v: unknown): PlatoPorciones | null {
  if (
    !esObjeto(v) ||
    typeof v['productoId'] !== 'number' ||
    typeof v['plato'] !== 'string' ||
    !esNumeroNoNegativo(v['vendidas']) ||
    !esNumeroNoNegativo(v['preparadas']) ||
    !esNumeroNoNegativo(v['pendientes'])
  ) {
    return null;
  }
  return {
    productoId: v['productoId'],
    plato: v['plato'],
    vendidas: v['vendidas'],
    preparadas: v['preparadas'],
    pendientes: v['pendientes'],
  };
}

/** `parse` de GET /cocina/porciones. */
export function leerPorciones(json: unknown): PorcionesDelDia {
  if (
    !esObjeto(json) ||
    typeof json['fecha'] !== 'string' ||
    !esNumeroNoNegativo(json['totalVendidas']) ||
    !esNumeroNoNegativo(json['totalPreparadas']) ||
    !esNumeroNoNegativo(json['totalPendientes']) ||
    !esObjeto(json['platos']) ||
    !Array.isArray(json['platos']['contenido'])
  ) {
    throw new Error('GET /cocina/porciones no devolvio el resumen esperado');
  }
  return {
    fecha: json['fecha'],
    totalVendidas: json['totalVendidas'],
    totalPreparadas: json['totalPreparadas'],
    totalPendientes: json['totalPendientes'],
    platos: json['platos']['contenido']
      .map(leerPlatoPorciones)
      .filter((p): p is PlatoPorciones => p !== null),
  };
}

function leerPlatoCarta(v: unknown): PlatoCarta | null {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['nombre'] !== 'string' ||
    v['activo'] === false ||
    v['requiereCocina'] !== true
  ) {
    return null;
  }
  return {
    id: v['id'],
    nombre: v['nombre'],
    disponible: v['disponible'] !== false,
  };
}

/** `parse` de GET /productos filtrado a los platos activos de cocina (`requiereCocina: true`). */
export function leerPlatosCarta(json: unknown): PlatoCarta[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /productos no devolvio una pagina');
  }
  return json['contenido'].map(leerPlatoCarta).filter((p): p is PlatoCarta => p !== null);
}

/**
 * Une los contadores de hoy (HU-17) con la disponibilidad actual de todos los platos de cocina (HU-06):
 * primero van los platos con ventas del dia (en el orden pendientes DESC del backend) y luego el resto de
 * platos activos en 0, para poder agotarlos incluso antes del primer pedido.
 */
export function combinarPorcionesYPlatos(
  porciones: PorcionesDelDia,
  platosCarta: readonly PlatoCarta[],
): FilaPorciones[] {
  const cartaPorId = new Map(platosCarta.map((p) => [p.id, p]));
  const vistos = new Set<number>();

  const conMovimiento: FilaPorciones[] = porciones.platos.map((p) => {
    vistos.add(p.productoId);
    const enCarta = cartaPorId.get(p.productoId);
    return {
      productoId: p.productoId,
      nombre: enCarta?.nombre ?? p.plato,
      vendidas: p.vendidas,
      preparadas: p.preparadas,
      pendientes: p.pendientes,
      disponible: enCarta ? enCarta.disponible : true,
      activoEnCarta: Boolean(enCarta),
    };
  });

  const sinMovimiento: FilaPorciones[] = platosCarta
    .filter((p) => !vistos.has(p.id))
    .map((p) => ({
      productoId: p.id,
      nombre: p.nombre,
      vendidas: 0,
      preparadas: 0,
      pendientes: 0,
      disponible: p.disponible,
      activoEnCarta: true,
    }));

  return [...conMovimiento, ...sinMovimiento];
}
