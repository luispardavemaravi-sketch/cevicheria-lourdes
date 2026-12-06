package pe.cevicherialourdes.reportes.domain.model;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Objects;

/** RN-14: [00:00, 24:00) de un dia en la zona del negocio (America/Lima). */
public record DiaOperativo(LocalDate fecha, Instant desde, Instant hasta) {

    public static DiaOperativo de(LocalDate fecha, ZoneId zona) {
        Objects.requireNonNull(fecha, "fecha");
        return new DiaOperativo(fecha, fecha.atStartOfDay(zona).toInstant(),
                fecha.plusDays(1).atStartOfDay(zona).toInstant());
    }
}
