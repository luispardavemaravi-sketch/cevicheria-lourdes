package pe.cevicherialourdes.reportes.domain.port.out;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;

import pe.cevicherialourdes.reportes.domain.model.DiaSinGasto;
import pe.cevicherialourdes.shared.domain.model.Dinero;

/** Modelo de lectura agregado en SQL (consultas fijas, sin N+1). */
public interface ReporteGanancia {

    /** RN-09: suma de cuentas PAGADA con {@code pagada_en} en [desde, hasta). */
    Dinero ventas(Instant desde, Instant hasta);

    /** Gastos del mes por tipo. */
    GastosDelMes gastos(YearMonth mes);

    /** Dias (de {@code zona}) con ventas pagadas en [desde, hasta) y sin gasto DIARIO con esa fecha, en orden. */
    List<DiaSinGasto> diasConVentasSinGasto(Instant desde, Instant hasta, ZoneId zona);

    record GastosDelMes(Dinero diarios, Dinero fijos) {
    }
}
