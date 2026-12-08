package pe.cevicherialourdes.reportes.domain.model;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * HU-26: dias operativos de {@code desde} a {@code hasta}, ambos incluidos (RN-14: dias de Lima). Como maximo un ano:
 * {@code hasta} debe ser anterior a {@code desde + 1 ano} (2026-01-01..2026-12-31 vale; ..2027-01-01 no).
 */
public record RangoFechas(LocalDate desde, LocalDate hasta) {

    public RangoFechas {
        Objects.requireNonNull(desde, "desde");
        Objects.requireNonNull(hasta, "hasta");
        if (desde.isAfter(hasta)) {
            throw new ReglaNegocioException("RANGO_INVALIDO",
                    "La fecha inicial (" + desde + ") es posterior a la final (" + hasta + ")");
        }
        if (!hasta.isBefore(desde.plusYears(1))) {
            throw new ReglaNegocioException("RANGO_DEMASIADO_GRANDE",
                    "El rango admite como maximo un ano: de " + desde + " hasta antes de " + desde.plusYears(1));
        }
    }

    /**
     * @param hoy el dia operativo actual (del Clock); un rango que termina despues de hoy -> 422 FECHA_FUTURA
     * @param desde null = primer dia del mes de {@code hasta}
     * @param hasta null = hoy
     */
    public static RangoFechas de(LocalDate desde, LocalDate hasta, LocalDate hoy) {
        Objects.requireNonNull(hoy, "hoy");
        LocalDate fin = hasta == null ? hoy : hasta;
        if (fin.isAfter(hoy)) {
            throw new ReglaNegocioException("FECHA_FUTURA", "No hay ventas de un dia que aun no llega: " + fin);
        }
        return new RangoFechas(desde == null ? fin.withDayOfMonth(1) : desde, fin);
    }

    /** Inicio del primer dia, inclusive. */
    public Instant inicio(ZoneId zona) {
        return desde.atStartOfDay(zona).toInstant();
    }

    /** Inicio del dia siguiente al ultimo, exclusivo. */
    public Instant fin(ZoneId zona) {
        return hasta.plusDays(1).atStartOfDay(zona).toInstant();
    }
}
