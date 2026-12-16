import { API } from '../../../../core/http/api';
import { formatearSoles } from '../../../../shared/util/formato-dinero';

/**
 * F-22: registro de gastos diarios (HU-22) y fijos mensuales (HU-23) para ADMIN (`POST /gastos`).
 * El tipo, la fecha operativa en Lima (RN-14) y el usuario salen del backend (categoria, Clock y JWT).
 */
export const RUTA_GASTOS = `${API}/gastos`;
export const rutaAnularGasto = (id: number): string => `${API}/gastos/${id}`;
export const MAX_NOTA_GASTO = 120;
export const MAX_MOTIVO_ANULACION_GASTO = 120;
const MAX_ENTEROS_GASTO = 8;

export function rutaListarGastos(
  mes: string,
  tipo: TipoGasto | 'TODOS',
  incluirAnulados: boolean,
  pagina = 0,
  tamano = 50,
): string {
  const params = new URLSearchParams();
  if (mes.trim()) {
    params.set('mes', mes.trim());
  }
  if (tipo !== 'TODOS') {
    params.set('tipo', tipo);
  }
  if (incluirAnulados) {
    params.set('incluirAnulados', 'true');
  }
  params.set('page', String(Math.max(0, pagina)));
  params.set('size', String(tamano));
  return `${RUTA_GASTOS}?${params.toString()}`;
}

export type TipoGasto = 'DIARIO' | 'FIJO';

export type CategoriaGastoDiario =
  | 'PESCADO_MARISCOS'
  | 'POTA'
  | 'VERDURAS'
  | 'ABARROTES'
  | 'BEBIDAS'
  | 'OTROS';

export type CategoriaGastoFijo = 'LOCAL' | 'LUZ' | 'AGUA' | 'GAS' | 'OTROS_FIJOS';

export type CategoriaGasto = CategoriaGastoDiario | CategoriaGastoFijo;

export interface OpcionCategoriaGasto<C extends CategoriaGasto = CategoriaGasto> {
  readonly valor: C;
  readonly etiqueta: string;
  readonly detalle: string;
}

export const CATEGORIAS_GASTO_DIARIO: readonly OpcionCategoriaGasto<CategoriaGastoDiario>[] = [
  { valor: 'PESCADO_MARISCOS', etiqueta: 'Pescado y mariscos', detalle: 'Compra del terminal' },
  { valor: 'POTA', etiqueta: 'Pota', detalle: 'Chicharrón y jalea' },
  { valor: 'VERDURAS', etiqueta: 'Verduras', detalle: 'Limón, cebolla, ají, camote' },
  { valor: 'ABARROTES', etiqueta: 'Abarrotes', detalle: 'Arroz, aceite, cancha, envases' },
  { valor: 'BEBIDAS', etiqueta: 'Bebidas', detalle: 'Gaseosas, maíz morado, frutas' },
  { valor: 'OTROS', etiqueta: 'Otros diarios', detalle: 'Hielo, movilidad u otros del día' },
];

export const CATEGORIAS_GASTO_FIJO: readonly OpcionCategoriaGasto<CategoriaGastoFijo>[] = [
  { valor: 'LOCAL', etiqueta: 'Local', detalle: 'Alquiler mensual' },
  { valor: 'LUZ', etiqueta: 'Luz', detalle: 'Recibo eléctrico' },
  { valor: 'AGUA', etiqueta: 'Agua', detalle: 'Servicio de agua' },
  { valor: 'GAS', etiqueta: 'Gas', detalle: 'Balones o suministro del mes' },
  { valor: 'OTROS_FIJOS', etiqueta: 'Otros fijos', detalle: 'Gastos fijos adicionales del mes' },
];

export interface RegistrarGastoPayload {
  readonly categoria: CategoriaGasto;
  readonly monto: number;
  readonly nota?: string;
}

export interface GastoRegistrado {
  readonly id: number;
  readonly tipo: TipoGasto;
  readonly categoria: CategoriaGasto;
  readonly monto: number;
  /** `YYYY-MM-DD` en gasto DIARIO; `null` en FIJO. */
  readonly fecha: string | null;
  /** `YYYY-MM`. */
  readonly mes: string;
  readonly nota: string | null;
  readonly registradoPor: number;
  readonly registradoEn: string;
  readonly anulado: boolean;
  readonly motivoAnulacion: string | null;
  readonly anuladoPor: number | null;
  readonly anuladoEn: string | null;
}

export interface PaginaGastos {
  readonly contenido: readonly GastoRegistrado[];
  readonly pagina: number;
  readonly tamano: number;
  readonly totalElementos: number;
  readonly totalPaginas: number;
}

const TODAS_LAS_CATEGORIAS: ReadonlyMap<CategoriaGasto, string> = new Map(
  [...CATEGORIAS_GASTO_DIARIO, ...CATEGORIAS_GASTO_FIJO].map((c) => [c.valor, c.etiqueta]),
);

export function etiquetaCategoriaGasto(categoria: CategoriaGasto): string {
  return TODAS_LAS_CATEGORIAS.get(categoria) ?? categoria;
}

/**
 * Edita una cadena decimal tecla por tecla (`@Digits(integer = 8, fraction = 2)`).
 */
export function agregarTeclaGasto(actual: string, tecla: string): string {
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
    return tecla === '0' ? actual : tecla;
  }
  return actual.length < MAX_ENTEROS_GASTO ? `${actual}${tecla}` : actual;
}

export function borrarTeclaGasto(actual: string): string {
  return actual.slice(0, -1);
}

/** Devuelve el monto numerico solo si es estrictamente mayor que 0 (`>= 0.01`). */
export function montoPositivoGasto(texto: string): number | null {
  if (texto === '' || texto === '.') {
    return null;
  }
  const n = Number(texto);
  return Number.isFinite(n) && n >= 0.01 ? n : null;
}

export function formatearDisplayEntradaGasto(texto: string): string {
  if (texto === '') {
    return 'S/ —';
  }
  if (texto.endsWith('.') || /\.\d$/.test(texto)) {
    return `S/ ${texto}`;
  }
  const n = Number(texto);
  return Number.isFinite(n) ? formatearSoles(n) : 'S/ —';
}

const FECHA_LARGA_LIMA = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const MES_LARGO_LIMA = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  month: 'long',
  year: 'numeric',
});

const PARTES_ISO_LIMA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Lima',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Fecha operativa `YYYY-MM-DD` en America/Lima a partir de `HoraServidor` (RN-14). */
export function fechaOperativaLima(ahoraServidorMs: number): string {
  return PARTES_ISO_LIMA.format(new Date(ahoraServidorMs));
}

/** Mes operativo `YYYY-MM` en America/Lima a partir de `HoraServidor`. */
export function mesOperativoLima(ahoraServidorMs: number): string {
  return fechaOperativaLima(ahoraServidorMs).slice(0, 7);
}

export function textoFechaOperativaLima(ahoraServidorMs: number): string {
  return FECHA_LARGA_LIMA.format(new Date(ahoraServidorMs));
}

export function textoMesOperativoLima(ahoraServidorMs: number): string {
  return MES_LARGO_LIMA.format(new Date(ahoraServidorMs));
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;

export function leerGastoRegistrado(v: unknown): GastoRegistrado {
  if (
    !esObjeto(v) ||
    typeof v['id'] !== 'number' ||
    (v['tipo'] !== 'DIARIO' && v['tipo'] !== 'FIJO') ||
    typeof v['categoria'] !== 'string' ||
    !TODAS_LAS_CATEGORIAS.has(v['categoria'] as CategoriaGasto) ||
    typeof v['monto'] !== 'number' ||
    typeof v['mes'] !== 'string' ||
    typeof v['registradoPor'] !== 'number' ||
    typeof v['registradoEn'] !== 'string'
  ) {
    throw new Error('POST /gastos no devolvio un gasto valido');
  }
  return {
    id: v['id'],
    tipo: v['tipo'],
    categoria: v['categoria'] as CategoriaGasto,
    monto: v['monto'],
    fecha: typeof v['fecha'] === 'string' ? v['fecha'] : null,
    mes: v['mes'],
    nota: typeof v['nota'] === 'string' && v['nota'].length > 0 ? v['nota'] : null,
    registradoPor: v['registradoPor'],
    registradoEn: v['registradoEn'],
    anulado: v['anulado'] === true,
    motivoAnulacion:
      typeof v['motivoAnulacion'] === 'string' && v['motivoAnulacion'].length > 0
        ? v['motivoAnulacion']
        : null,
    anuladoPor: typeof v['anuladoPor'] === 'number' ? v['anuladoPor'] : null,
    anuladoEn: typeof v['anuladoEn'] === 'string' ? v['anuladoEn'] : null,
  };
}

export function leerPaginaGastos(json: unknown): PaginaGastos {
  if (!esObjeto(json) || !Array.isArray(json['contenido'])) {
    throw new Error('GET /gastos no devolvio una pagina valida');
  }
  const contenido = json['contenido'].map(leerGastoRegistrado);
  return {
    contenido,
    pagina: typeof json['pagina'] === 'number' ? json['pagina'] : 0,
    tamano: typeof json['tamano'] === 'number' ? json['tamano'] : 50,
    totalElementos:
      typeof json['totalElementos'] === 'number' ? json['totalElementos'] : contenido.length,
    totalPaginas: typeof json['totalPaginas'] === 'number' ? json['totalPaginas'] : 1,
  };
}
