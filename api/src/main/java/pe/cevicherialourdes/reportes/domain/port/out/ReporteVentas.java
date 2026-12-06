package pe.cevicherialourdes.reportes.domain.port.out;

import java.time.Instant;

import pe.cevicherialourdes.reportes.domain.model.Ventas;

/**
 * Modelo de lectura sobre cuentas, pagos y pedidos. Agrega en SQL con un numero fijo de consultas (sin N+1). Solo
 * cuentas PAGADA cuyo {@code pagada_en} cae en [desde, hasta).
 */
public interface ReporteVentas {

    Ventas ventas(Instant desde, Instant hasta);
}
