package pe.cevicherialourdes.reportes.domain.model;

import java.time.LocalDate;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.model.Dinero;

/** HU-25: dia con ventas pagadas y sin ningun gasto diario registrado (posible olvido). */
public record DiaSinGasto(LocalDate fecha, Dinero ventas) {

    public DiaSinGasto {
        Objects.requireNonNull(fecha, "fecha");
        Objects.requireNonNull(ventas, "ventas");
    }
}
