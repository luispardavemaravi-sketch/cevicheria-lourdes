package pe.cevicherialourdes.reportes.domain.port.out;

import java.time.Instant;

import pe.cevicherialourdes.reportes.domain.model.PlatoVendido;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * HU-26: modelo de lectura. Solo productos de categoria PLATO, en cuentas PAGADA cuyo {@code pagada_en} cae en
 * [desde, hasta), sin lineas anuladas ni pedidos ANULADO. Orden: cantidad desc, importe desc, nombre. Consultas
 * fijas por pagina (sin N+1).
 */
public interface ReporteRanking {

    Pagina<PlatoVendido> platos(Instant desde, Instant hasta, Paginacion paginacion);
}
