import { API } from '../../../../core/http/api';

export type CategoriaVenta = 'PLATO' | 'BEBIDA' | 'TAPER';
export type FiltroCategoriaVenta = 'TODOS' | CategoriaVenta;

export interface ProductoVendidoDia {
  readonly clave: string;
  readonly productoId: number;
  readonly presentacionId: number | null;
  readonly descripcion: string;
  readonly categoria: CategoriaVenta;
  readonly cantidad: number;
  readonly importe: number;
}

export interface VentasDia {
  readonly fecha: string;
  readonly total: number;
  readonly efectivo: number;
  readonly yape: number;
  readonly cuentasMesa: number;
  readonly cuentasParaLlevar: number;
  readonly pedidosMesa: number;
  readonly pedidosParaLlevar: number;
  readonly porProducto: readonly ProductoVendidoDia[];
}

export interface DiaSinGasto {
  readonly fecha: string;
  readonly ventas: number;
}

export interface GananciaMes {
  readonly mes: string;
  readonly ventas: number;
  readonly gastosDiarios: number;
  readonly gastosFijos: number;
  readonly ganancia: number;
  readonly diasConVentasSinGasto: readonly DiaSinGasto[];
}

export interface PlatoRanking {
  readonly posicion: number;
  readonly productoId: number;
  readonly nombre: string;
  readonly cantidad: number;
  readonly importe: number;
}

export interface RankingPlatos {
  readonly desde: string;
  readonly hasta: string;
  readonly platos: readonly PlatoRanking[];
  readonly pagina: number;
  readonly tamano: number;
  readonly totalElementos: number;
  readonly totalPaginas: number;
}

export const TAMANO_PAGINA_RANKING = 15;

export const FILTROS_CATEGORIA_VENTA: readonly {
  readonly valor: FiltroCategoriaVenta;
  readonly etiqueta: string;
}[] = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: 'PLATO', etiqueta: 'Platos' },
  { valor: 'BEBIDA', etiqueta: 'Bebidas' },
  { valor: 'TAPER', etiqueta: 'Táper' },
];

export function rutaVentasDia(fecha: string): string {
  const f = fecha.trim();
  return f ? `${API}/reportes/ventas-dia?fecha=${encodeURIComponent(f)}` : `${API}/reportes/ventas-dia`;
}

export function rutaGananciaMes(mes: string): string {
  const m = mes.trim();
  return m ? `${API}/reportes/ganancia-mes?mes=${encodeURIComponent(m)}` : `${API}/reportes/ganancia-mes`;
}

export function rutaRanking(
  desde: string,
  hasta: string,
  pagina: number,
  tamano = TAMANO_PAGINA_RANKING,
): string {
  const params = new URLSearchParams();
  if (desde.trim()) {
    params.set('desde', desde.trim());
  }
  if (hasta.trim()) {
    params.set('hasta', hasta.trim());
  }
  params.set('page', String(Math.max(0, pagina)));
  params.set('size', String(tamano));
  return `${API}/reportes/ranking?${params.toString()}`;
}

export function etiquetaCategoriaVenta(categoria: CategoriaVenta): string {
  switch (categoria) {
    case 'PLATO':
      return 'Plato';
    case 'BEBIDA':
      return 'Bebida';
    case 'TAPER':
      return 'Táper';
  }
}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null;
const numero = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

function leerCategoriaVenta(v: unknown): CategoriaVenta {
  if (v === 'BEBIDA' || v === 'TAPER') {
    return v;
  }
  return 'PLATO';
}

export function leerVentasDia(json: unknown): VentasDia {
  if (!esObjeto(json) || typeof json['fecha'] !== 'string') {
    throw new Error('GET /reportes/ventas-dia no devolvio un formato valido');
  }
  const total = numero(json['total']);
  const porMetodo = esObjeto(json['porMetodo']) ? json['porMetodo'] : {};
  const cuentas = esObjeto(json['cuentas']) ? json['cuentas'] : {};
  const pedidos = esObjeto(json['pedidos']) ? json['pedidos'] : {};
  if (total === null) {
    throw new Error('GET /reportes/ventas-dia sin total numerico');
  }
  const lista = Array.isArray(json['porProducto']) ? json['porProducto'] : [];
  const porProducto: ProductoVendidoDia[] = [];
  for (const item of lista) {
    if (!esObjeto(item)) continue;
    const productoId = numero(item['productoId']);
    const cantidad = numero(item['cantidad']);
    const importe = numero(item['importe']);
    const descripcion = typeof item['descripcion'] === 'string' ? item['descripcion'] : null;
    if (productoId === null || cantidad === null || importe === null || descripcion === null) {
      continue;
    }
    const presentacionId = numero(item['presentacionId']);
    porProducto.push({
      clave: `${productoId}-${presentacionId ?? 'base'}`,
      productoId,
      presentacionId,
      descripcion,
      categoria: leerCategoriaVenta(item['categoria']),
      cantidad,
      importe,
    });
  }
  return {
    fecha: json['fecha'],
    total,
    efectivo: numero(porMetodo['EFECTIVO']) ?? 0,
    yape: numero(porMetodo['YAPE']) ?? 0,
    cuentasMesa: numero(cuentas['mesa']) ?? 0,
    cuentasParaLlevar: numero(cuentas['paraLlevar']) ?? 0,
    pedidosMesa: numero(pedidos['mesa']) ?? 0,
    pedidosParaLlevar: numero(pedidos['paraLlevar']) ?? 0,
    porProducto,
  };
}

export function leerGananciaMes(json: unknown): GananciaMes {
  if (!esObjeto(json) || typeof json['mes'] !== 'string') {
    throw new Error('GET /reportes/ganancia-mes no devolvio un formato valido');
  }
  const ventas = numero(json['ventas']);
  const gastosDiarios = numero(json['gastosDiarios']);
  const gastosFijos = numero(json['gastosFijos']);
  const ganancia = numero(json['ganancia']);
  if (ventas === null || gastosDiarios === null || gastosFijos === null || ganancia === null) {
    throw new Error('GET /reportes/ganancia-mes con montos invalidos');
  }
  const diasRaw = Array.isArray(json['diasConVentasSinGasto']) ? json['diasConVentasSinGasto'] : [];
  const diasConVentasSinGasto: DiaSinGasto[] = [];
  for (const d of diasRaw) {
    if (!esObjeto(d) || typeof d['fecha'] !== 'string') continue;
    const monto = numero(d['ventas']);
    if (monto === null) continue;
    diasConVentasSinGasto.push({ fecha: d['fecha'], ventas: monto });
  }
  return {
    mes: json['mes'],
    ventas,
    gastosDiarios,
    gastosFijos,
    ganancia,
    diasConVentasSinGasto,
  };
}

export function leerRanking(json: unknown): RankingPlatos {
  if (
    !esObjeto(json) ||
    typeof json['desde'] !== 'string' ||
    typeof json['hasta'] !== 'string' ||
    !esObjeto(json['platos'])
  ) {
    throw new Error('GET /reportes/ranking no devolvio un formato valido');
  }
  const pag = json['platos'];
  const contenido = Array.isArray(pag['contenido']) ? pag['contenido'] : [];
  const platos: PlatoRanking[] = [];
  for (const item of contenido) {
    if (!esObjeto(item)) continue;
    const posicion = numero(item['posicion']);
    const productoId = numero(item['productoId']);
    const cantidad = numero(item['cantidad']);
    const importe = numero(item['importe']);
    const nombre = typeof item['nombre'] === 'string' ? item['nombre'] : null;
    if (
      posicion === null ||
      productoId === null ||
      cantidad === null ||
      importe === null ||
      nombre === null
    ) {
      continue;
    }
    platos.push({ posicion, productoId, nombre, cantidad, importe });
  }
  return {
    desde: json['desde'],
    hasta: json['hasta'],
    platos,
    pagina: numero(pag['pagina']) ?? 0,
    tamano: numero(pag['tamano']) ?? TAMANO_PAGINA_RANKING,
    totalElementos: numero(pag['totalElementos']) ?? platos.length,
    totalPaginas: numero(pag['totalPaginas']) ?? (platos.length > 0 ? 1 : 0),
  };
}
