package pe.cevicherialourdes.gastos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import pe.cevicherialourdes.gastos.domain.model.Gasto;

/** {@code fecha}: dia operativo de Lima (solo DIARIO). {@code mes}: YYYY-MM. */
public record GastoResponse(Long id, String tipo, String categoria, BigDecimal monto, LocalDate fecha, String mes,
                            String nota, Long registradoPor, Instant registradoEn) {

    static GastoResponse de(Gasto g) {
        return new GastoResponse(g.getId(), g.getTipo().name(), g.getCategoria().name(), g.getMonto().monto(),
                g.getFecha(), g.getMes().toString(), g.getNota(), g.getRegistradoPor(), g.getRegistradoEn());
    }
}
