import { API } from '../../../../core/http/api';

/**
 * F-19: gestion de carta para ADMIN (`GET /productos?incluirInactivos=true`, `POST /productos`,
 * `PUT /productos/{id}`, `PATCH /productos/{id}/disponibilidad`, HU-03, HU-04, HU-05, HU-06).
 */
export const RUTA_PRODUCTOS_ADMIN = `${API}/productos?incluirInactivos=true&size=100`;
export const RUTA_PRODUCTOS = `${API}/productos`;
export const rutaProducto = (id: number): string => `${API}/productos/${id}`;
export const rutaDisponibilidadProducto = (id: number): string =>
  `${API}/productos/${id}/disponibilidad`;

export const MAX_NOMBRE_PRODUCTO = 60;
export const MAX_NOMBRE_PRESENTACION = 30;
export const MAX_NOMBRE_ACOMPANAMIENTO = 40;
export const MAX_PRECIO = 999_999.99;

export type CategoriaProducto = 'PLATO' | 'BEBIDA' | 'TAPER';

export interface PresentacionItem {
  readonly id: number;
  readonly nombre: string;
  readonly precio: number;
}

export interface AcompanamientoItem {
  readonly id: number;
  readonly nombre: string;
}

export interface ProductoCarta {
  readonly id: number;
  readonly nombre: string;
  readonly categoria: CategoriaProducto;
  /** `null` en BEBIDA: el precio va en cada presentacion (HU-04). */
  readonly precio: number | null;
  readonly requiereCocina: boolean;
  readonly disponible: boolean;
  readonly activo: boolean;
  readonly presentaciones: readonly PresentacionItem[];
  readonly acompanamientos: readonly AcompanamientoItem[];
}

export interface PresentacionPayload {
  readonly nombre: string;
  readonly precio: number;
}

export interface ProductoPayload {
  readonly nombre: string;
  readonly categoria: CategoriaProducto;
  readonly precio?: number;
  readonly requiereCocina: boolean;
  readonly activo?: boolean;
  readonly presentaciones?: readonly PresentacionPayload[];
  readonly acompanamientos?: readonly string[];
}

export const CATEGORIAS_PRODUCTO: readonly {
  readonly valor: CategoriaProducto;
  readonly etiqueta: string;
  readonly descripcion: string;
}[] = [
  {
    valor: 'PLATO',
    etiqueta: 'Plato',
    descripcion: 'Precio fijo propio, pasa a cocina por defecto y admite acompañamientos.',
  },
  {
    valor: 'BEBIDA',
    etiqueta: 'Bebida',
    descripcion: 'Precio por presentación (p. ej. vaso o jarra) y sin cola de cocina por defecto.',
  },
  {
    valor: 'TAPER',
    etiqueta: 'Táper',
    descripcion: 'Envase con precio propio, sin cola de cocina por defecto (RN-05, RN-06).',
  },
];

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;
const esCategoria = (v: unknown): v is CategoriaProducto =>
  v === 'PLATO' || v === 'BEBIDA' || v === 'TAPER';

export function etiquetaCategoria(categoria: CategoriaProducto): string {
  switch (categoria) {
    case 'PLATO':
      return 'Plato';
    case 'BEBIDA':
      return 'Bebida';
    case 'TAPER':
      return 'Táper';
  }
}

/** RN-06: platos van a cocina por defecto; bebidas y taperes no. */
export function requiereCocinaPorDefecto(categoria: CategoriaProducto): boolean {
  return categoria === 'PLATO';
}

/**
 * Valida una entrada decimal escrita por el usuario (hasta 2 decimales, > 0 y <= 999999.99).
 * No realiza aritmetica de negocio: solo verifica el formato antes de enviar al backend.
 */
export function leerPrecioEntrada(texto: string): number | null {
  const limpio = texto.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(limpio)) {
    return null;
  }
  const numero = Number(limpio);
  if (!Number.isFinite(numero) || numero < 0.01 || numero > MAX_PRECIO) {
    return null;
  }
  return numero;
}

function leerPresentacion(v: unknown): PresentacionItem | null {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['nombre'] !== 'string' ||
    typeof v['precio'] !== 'number'
  ) {
    return null;
  }
  return { id: v['id'], nombre: v['nombre'], precio: v['precio'] };
}

function leerAcompanamiento(v: unknown): AcompanamientoItem | null {
  if (!esObjeto(v) || typeof v['id'] !== 'number' || typeof v['nombre'] !== 'string') {
    return null;
  }
  return { id: v['id'], nombre: v['nombre'] };
}

export function leerProductoCarta(v: unknown): ProductoCarta {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['nombre'] !== 'string' ||
    !esCategoria(v['categoria'])
  ) {
    throw new Error('Respuesta de producto invalida');
  }
  const categoria = v['categoria'];
  const crudoPrecio = v['precio'];
  const precio =
    categoria === 'BEBIDA'
      ? null
      : typeof crudoPrecio === 'number' && Number.isFinite(crudoPrecio)
        ? crudoPrecio
        : null;
  const presentaciones = Array.isArray(v['presentaciones'])
    ? v['presentaciones']
        .map(leerPresentacion)
        .filter((p): p is PresentacionItem => p !== null)
    : [];
  const acompanamientos = Array.isArray(v['acompanamientos'])
    ? v['acompanamientos']
        .map(leerAcompanamiento)
        .filter((a): a is AcompanamientoItem => a !== null)
    : [];

  return {
    id: v['id'],
    nombre: v['nombre'],
    categoria,
    precio,
    requiereCocina:
      typeof v['requiereCocina'] === 'boolean'
        ? v['requiereCocina']
        : requiereCocinaPorDefecto(categoria),
    disponible: v['disponible'] !== false,
    activo: v['activo'] !== false,
    presentaciones,
    acompanamientos,
  };
}

export function leerProductosCarta(json: unknown): ProductoCarta[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /productos no devolvio una pagina valida');
  }
  return json['contenido'].map(leerProductoCarta);
}

export function normalizarBusquedaCarta(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

/**
 * Filtra instantaneamente un producto por nombre, presentacion o acompanamiento (sin distinguir
 * mayusculas ni tildes).
 */
export function coincideBusquedaCarta(producto: ProductoCarta, consulta: string): boolean {
  const termino = normalizarBusquedaCarta(consulta);
  if (!termino) {
    return true;
  }
  if (normalizarBusquedaCarta(producto.nombre).includes(termino)) {
    return true;
  }
  if (producto.presentaciones.some((p) => normalizarBusquedaCarta(p.nombre).includes(termino))) {
    return true;
  }
  return producto.acompanamientos.some((a) => normalizarBusquedaCarta(a.nombre).includes(termino));
}

/**
 * Construye el cuerpo `PUT /productos/{id}` para dar de baja (`activo = false`) o reactivar (`activo = true`)
 * conservando intactos categoria, precio, requiereCocina, presentaciones y acompanamientos del producto.
 */
export function cuerpoCambiarActivo(producto: ProductoCarta, activo: boolean): ProductoPayload {
  if (producto.categoria === 'BEBIDA') {
    return {
      nombre: producto.nombre,
      categoria: 'BEBIDA',
      requiereCocina: producto.requiereCocina,
      activo,
      presentaciones: producto.presentaciones.map((p) => ({ nombre: p.nombre, precio: p.precio })),
    };
  }
  const base: ProductoPayload = {
    nombre: producto.nombre,
    categoria: producto.categoria,
    precio: producto.precio ?? 1,
    requiereCocina: producto.requiereCocina,
    activo,
  };
  if (producto.categoria === 'PLATO') {
    return {
      ...base,
      acompanamientos: producto.acompanamientos.map((a) => a.nombre),
    };
  }
  return base;
}
