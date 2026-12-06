package pe.cevicherialourdes.reportes.domain.model;

import java.time.YearMonth;
import java.util.List;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/**
 * HU-25. RN-12: ganancia = ventas pagadas del mes - gastos diarios del mes - gastos fijos del mes. Puede ser
 * negativa (mes con perdida).
 */
public record GananciaMes(YearMonth mes, Dinero ventas, Dinero gastosDiarios, Dinero gastosFijos,
                          List<DiaSinGasto> diasConVentasSinGasto) {

    public GananciaMes {
        Objects.requireNonNull(mes, "mes");
        Objects.requireNonNull(ventas, "ventas");
        Objects.requireNonNull(gastosDiarios, "gastosDiarios");
        Objects.requireNonNull(gastosFijos, "gastosFijos");
        diasConVentasSinGasto = diasConVentasSinGasto == null ? List.of() : List.copyOf(diasConVentasSinGasto);
    }

    public Dinero gastos() {
        return gastosDiarios.sumar(gastosFijos);
    }

    /** RN-12. */
    public Dinero ganancia() {
        return ventas.restar(gastosDiarios).restar(gastosFijos);
    }
}
