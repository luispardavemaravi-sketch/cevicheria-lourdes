package pe.cevicherialourdes.gastos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import pe.cevicherialourdes.gastos.domain.model.Gasto;

/** {@code fecha}: dia operativo de Lima (solo DIARIO). {@code mes}: YYYY-MM. */
public record GastoResponse(Long id, String tipo, String categoria, BigDecimal monto, LocalDate fecha, String mes,
                            String nota, Long registradoPor, Instant registradoEn, boolean anulado,
                            String motivoAnulacion, Long anuladoPor, Instant anuladoEn) {

    static GastoResponse de(Gasto g) {
        Gasto.Anulacion a = g.getAnulacion();
        return new GastoResponse(g.getId(), g.getTipo().name(), g.getCategoria().name(), g.getMonto().monto(),
                g.getFecha(), g.getMes().toString(), g.getNota(), g.getRegistradoPor(), g.getRegistradoEn(),
                g.isAnulado(), a == null ? null : a.motivo(), a == null ? null : a.por(),
                a == null ? null : a.en());
    }
}
