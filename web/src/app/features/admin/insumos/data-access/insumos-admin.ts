import { API } from '../../../../core/http/api';

/**
 * F-20: administracion de insumos avisables para ADMIN (`GET /insumos?incluirInactivos=true` y
 * `PUT /insumos` con la lista completa para crear, renombrar, reordenar y activar/desactivar sin
 * borrar filas que referencian avisos previos, HU-30).
 */
export const RUTA_INSUMOS_ADMIN = `${API}/insumos?incluirInactivos=true&size=100`;
export const RUTA_INSUMOS_GUARDAR = `${API}/insumos`;

export const MAX_NOMBRE_INSUMO = 40;
export const MAX_INSUMOS = 100;

export interface InsumoAdmin {
  readonly id: number;
  readonly nombre: string;
  readonly orden: number;
  readonly activo: boolean;
}

export interface FilaInsumoBorrador {
  readonly clave: string;
  /** `null` cuando es un insumo nuevo aun no guardado en el backend. */
  readonly id: number | null;
  readonly nombre: string;
  readonly activo: boolean;
}

export interface InsumoGuardarPayload {
  readonly id?: number;
  readonly nombre: string;
  readonly activo: boolean;
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;

export function normalizarNombreInsumo(nombre: string): string {
  return nombre.trim().replace(/\s+/g, ' ');
}

export function leerInsumoAdmin(v: unknown): InsumoAdmin {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['nombre'] !== 'string' ||
    typeof v['orden'] !== 'number'
  ) {
    throw new Error('Respuesta de insumo invalida');
  }
  return {
    id: v['id'],
    nombre: v['nombre'],
    orden: v['orden'],
    activo: v['activo'] !== false,
  };
}

/** `parse` de `GET /insumos?incluirInactivos=true&size=100` (paginado, ordenado por `orden`). */
export function leerPaginaInsumosAdmin(json: unknown): InsumoAdmin[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /insumos no devolvio una pagina valida');
  }
  return [...json['contenido'].map(leerInsumoAdmin)].sort((a, b) => a.orden - b.orden);
}

/** `parse` de `PUT /insumos` (devuelve directamente `InsumoResponse[]` en orden). */
export function leerListaInsumosGuardados(json: unknown): InsumoAdmin[] {
  if (!Array.isArray(json)) {
    throw new Error('PUT /insumos no devolvio una lista valida');
  }
  return [...json.map(leerInsumoAdmin)].sort((a, b) => a.orden - b.orden);
}

export function aFilasBorrador(insumos: readonly InsumoAdmin[]): FilaInsumoBorrador[] {
  return insumos.map((i) => ({
    clave: `id-${i.id}`,
    id: i.id,
    nombre: i.nombre,
    activo: i.activo,
  }));
}

/** Mueve una fila una posicion arriba (`direccion = -1`) o abajo (`direccion = 1`). */
export function moverFilaInsumo(
  filas: readonly FilaInsumoBorrador[],
  indice: number,
  direccion: -1 | 1,
): FilaInsumoBorrador[] {
  const destino = indice + direccion;
  if (indice < 0 || indice >= filas.length || destino < 0 || destino >= filas.length) {
    return [...filas];
  }
  const copia = [...filas];
  const actual = copia[indice]!;
  copia[indice] = copia[destino]!;
  copia[destino] = actual;
  return copia;
}

/** Devuelve el conjunto de claves cuyo nombre (sin mayusculas) aparece mas de una vez. */
export function clavesConNombreDuplicado(filas: readonly FilaInsumoBorrador[]): ReadonlySet<string> {
  const primeraPorNombre = new Map<string, string>();
  const duplicadas = new Set<string>();
  for (const fila of filas) {
    const limpio = normalizarNombreInsumo(fila.nombre).toLowerCase();
    if (!limpio) {
      continue;
    }
    const previa = primeraPorNombre.get(limpio);
    if (previa !== undefined) {
      duplicadas.add(previa);
      duplicadas.add(fila.clave);
    } else {
      primeraPorNombre.set(limpio, fila.clave);
    }
  }
  return duplicadas;
}

export function hayCambiosEnInsumos(
  originales: readonly InsumoAdmin[],
  borrador: readonly FilaInsumoBorrador[],
): boolean {
  if (originales.length !== borrador.length) {
    return true;
  }
  for (let i = 0; i < originales.length; i++) {
    const orig = originales[i]!;
    const fila = borrador[i]!;
    if (
      fila.id !== orig.id ||
      normalizarNombreInsumo(fila.nombre) !== orig.nombre ||
      fila.activo !== orig.activo
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Construye la lista completa para `PUT /insumos` en el orden exacto de la cuadricula.
 * Con `id` actualiza/reordena/desactiva; sin `id` crea un nuevo insumo.
 */
export function armarPayloadInsumos(
  filas: readonly FilaInsumoBorrador[],
): InsumoGuardarPayload[] | null {
  if (filas.length === 0 || filas.length > MAX_INSUMOS) {
    return null;
  }
  if (clavesConNombreDuplicado(filas).size > 0) {
    return null;
  }
  const resultado: InsumoGuardarPayload[] = [];
  for (const f of filas) {
    const nombre = normalizarNombreInsumo(f.nombre);
    if (!nombre || nombre.length > MAX_NOMBRE_INSUMO) {
      return null;
    }
    resultado.push(
      f.id !== null
        ? { id: f.id, nombre, activo: f.activo }
        : { nombre, activo: f.activo },
    );
  }
  return resultado;
}
