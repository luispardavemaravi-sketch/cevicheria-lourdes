package pe.cevicherialourdes.reportes.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import pe.cevicherialourdes.reportes.domain.model.GananciaMes;

/** HU-25. {@code mes}: YYYY-MM. {@code ganancia} = ventas - gastosDiarios - gastosFijos (RN-12); puede ser negativa. */
public record GananciaMesResponse(String mes, BigDecimal ventas, BigDecimal gastosDiarios, BigDecimal gastosFijos,
                                  BigDecimal ganancia, List<Dia> diasConVentasSinGasto) {

    public record Dia(LocalDate fecha, BigDecimal ventas) {
    }

    static GananciaMesResponse de(GananciaMes g) {
        return new GananciaMesResponse(g.mes().toString(), g.ventas().monto(), g.gastosDiarios().monto(),
                g.gastosFijos().monto(), g.ganancia().monto(),
                g.diasConVentasSinGasto().stream().map(d -> new Dia(d.fecha(), d.ventas().monto())).toList());
    }
}
