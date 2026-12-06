package pe.cevicherialourdes.reportes.domain.model;

import java.time.LocalDate;
import java.util.Objects;

/** HU-24: ventas de un dia operativo de Lima (RN-14). */
public record VentasDelDia(LocalDate fecha, Ventas ventas) {

    public VentasDelDia {
        Objects.requireNonNull(fecha, "fecha");
        Objects.requireNonNull(ventas, "ventas");
    }
}
