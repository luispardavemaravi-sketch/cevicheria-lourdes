import { API } from '../../../core/http/api';

/** GET /insumos: solo los activos, por `orden` (HU-30). Una pagina de hasta 100 alcanza de sobra. */
export const RUTA_INSUMOS = `${API}/insumos`;
/** GET /avisos (B-04): los mas recientes primero, con los LISTO (la cuadricula los muestra en verde un rato). */
export const RUTA_AVISOS = `${API}/avisos?activos=false&size=100`;
export const RUTA_ENVIAR_AVISO = `${API}/avisos`;
export const rutaEstadoAviso = (id: number) => `${API}/avisos/${id}/estado`;

export type ModoCuadricula = 'pedir' | 'atender';
export type Prioridad = 'NORMAL' | 'URGENTE';
export type EstadoAviso = 'PENDIENTE' | 'PREPARANDO' | 'LISTO';

export interface Insumo {
  readonly id: number;
  readonly nombre: string;
  readonly orden: number;
}

export interface Aviso {
  readonly id: number;
  readonly insumoId: number;
  readonly prioridad: Prioridad;
  readonly estado: EstadoAviso;
  readonly creadoEn: string;
  readonly listoEn: string | null;
}

/** Lo que pinta cada boton de la cuadricula. */
export type EstadoBoton = 'nada' | 'pendiente' | 'preparando' | 'listo';

export interface VistaInsumo {
  readonly estado: EstadoBoton;
  readonly urgente: boolean;
}

/** Que hace un toque en modo pedir (CLAUDE.md, Avisos de insumo). */
export type AccionAlPedir =
  | { readonly tipo: 'enviar'; readonly prioridad: Prioridad }
  | { readonly tipo: 'avisar'; readonly mensaje: string };

/** Que hace un toque en modo atender (CLAUDE.md, Avisos de insumo / HU-29). */
export type AccionAlAtender =
  | { readonly tipo: 'avanzar'; readonly id: number; readonly estado: 'PREPARANDO' | 'LISTO' }
  | { readonly tipo: 'nada' };

export type SonidoAviso = 'aviso-normal' | 'aviso-urgente';

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;
const ESTADOS: readonly string[] = ['PENDIENTE', 'PREPARANDO', 'LISTO'];

function leerInsumo(v: unknown): Insumo | null {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['nombre'] !== 'string' ||
    typeof v['orden'] !== 'number' ||
    v['activo'] === false
  ) {
    return null;
  }
  return { id: v['id'], nombre: v['nombre'], orden: v['orden'] };
}

function leerAviso(v: unknown): Aviso | null {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    typeof v['insumoId'] !== 'number' ||
    (v['prioridad'] !== 'NORMAL' && v['prioridad'] !== 'URGENTE') ||
    typeof v['estado'] !== 'string' ||
    !ESTADOS.includes(v['estado']) ||
    typeof v['creadoEn'] !== 'string'
  ) {
    return null;
  }
  return {
    id: v['id'],
    insumoId: v['insumoId'],
    prioridad: v['prioridad'],
    estado: v['estado'] as EstadoAviso,
    creadoEn: v['creadoEn'],
    listoEn: typeof v['listoEn'] === 'string' ? v['listoEn'] : null,
  };
}

function contenido(json: unknown, origen: string): unknown[] {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error(`${origen} no devolvio una pagina`);
  }
  return json['contenido'];
}

/** `parse` del httpResource de insumos: activos y en orden; una fila que no calza se descarta. */
export function leerInsumos(json: unknown): Insumo[] {
  return contenido(json, 'GET /insumos')
    .map(leerInsumo)
    .filter((i): i is Insumo => i !== null)
    .sort((a, b) => a.orden - b.orden || a.id - b.id);
}

/** `parse` del httpResource de avisos. */
export function leerAvisos(json: unknown): Aviso[] {
  return contenido(json, 'GET /avisos')
    .map(leerAviso)
    .filter((a): a is Aviso => a !== null);
}

/** El aviso mas reciente de cada insumo (el que manda el estado del boton). */
export function ultimoAvisoPorInsumo(avisos: readonly Aviso[]): ReadonlyMap<number, Aviso> {
  const ultimos = new Map<number, Aviso>();
  for (const a of avisos) {
    const actual = ultimos.get(a.insumoId);
    if (
      !actual ||
      Date.parse(a.creadoEn) > Date.parse(actual.creadoEn) ||
      (a.creadoEn === actual.creadoEn && a.id > actual.id)
    ) {
      ultimos.set(a.insumoId, a);
    }
  }
  return ultimos;
}

/**
 * Estado visual de un insumo: LISTO se ve en verde `visibleSeg` segundos desde `listoEn` (hora del servidor) y luego
 * vuelve a gris. Solo visual: el aviso sigue LISTO en la base.
 */
export function vistaDeInsumo(
  aviso: Aviso | undefined,
  ahoraServidorMs: number,
  visibleSeg: number,
): VistaInsumo {
  if (!aviso) {
    return { estado: 'nada', urgente: false };
  }
  const urgente = aviso.prioridad === 'URGENTE';
  if (aviso.estado === 'PENDIENTE') {
    return { estado: 'pendiente', urgente };
  }
  if (aviso.estado === 'PREPARANDO') {
    return { estado: 'preparando', urgente };
  }
  const listoEn = aviso.listoEn ? Date.parse(aviso.listoEn) : Number.NaN;
  const sigueVisible = !Number.isNaN(listoEn) && ahoraServidorMs - listoEn < visibleSeg * 1000;
  return sigueVisible ? { estado: 'listo', urgente: false } : { estado: 'nada', urgente: false };
}

/** Modo pedir: gris o verde -> NORMAL; rojo NORMAL -> URGENTE (RN-19); rojo URGENTE y ambar, solo un aviso. */
export function accionAlPedir(vista: VistaInsumo): AccionAlPedir {
  switch (vista.estado) {
    case 'pendiente':
      return vista.urgente
        ? { tipo: 'avisar', mensaje: 'Ya está como urgente' }
        : { tipo: 'enviar', prioridad: 'URGENTE' };
    case 'preparando':
      return { tipo: 'avisar', mensaje: 'Cocina ya lo está preparando' };
    default:
      return { tipo: 'enviar', prioridad: 'NORMAL' };
  }
}

/** Modo atender (cocina, HU-29): rojo -> PREPARANDO; ambar -> LISTO; gris o verde -> nada. */
export function accionAlAtender(vista: VistaInsumo, aviso: Aviso | undefined): AccionAlAtender {
  if (!aviso) {
    return { tipo: 'nada' };
  }
  if (vista.estado === 'pendiente') {
    return { tipo: 'avanzar', id: aviso.id, estado: 'PREPARANDO' };
  }
  if (vista.estado === 'preparando') {
    return { tipo: 'avanzar', id: aviso.id, estado: 'LISTO' };
  }
  return { tipo: 'nada' };
}

/**
 * Sonido en cocina cuando llega un aviso nuevo o escalado (RN-19); URGENTE usa el tono mas fuerte. Los
 * cambios de estado normales hechos por cocina (PREPARANDO / LISTO sin cambio de prioridad) no vuelven a sonar.
 */
export function sonidoParaAvisoEntrante(
  entrante: { readonly id: number; readonly prioridad: Prioridad; readonly estado: EstadoAviso },
  previo: { readonly id: number; readonly prioridad: Prioridad } | undefined,
): SonidoAviso | null {
  const esNuevo = previo?.id !== entrante.id;
  const subioAUrgente =
    previo?.id === entrante.id && previo.prioridad !== 'URGENTE' && entrante.prioridad === 'URGENTE';
  if (entrante.estado === 'PENDIENTE' && (esNuevo || subioAUrgente)) {
    return entrante.prioridad === 'URGENTE' ? 'aviso-urgente' : 'aviso-normal';
  }
  if (entrante.estado === 'PREPARANDO' && subioAUrgente) {
    return 'aviso-urgente';
  }
  return null;
}
