package pe.cevicherialourdes.carta.domain.model;

import java.time.Instant;
import java.util.Objects;

/** Evento (HU-06): un producto se agoto o volvio a estar disponible. */
public record DisponibilidadCambiada(Long productoId, String nombre, boolean disponible, Instant en) {

    public DisponibilidadCambiada {
        Objects.requireNonNull(productoId, "productoId");
        Objects.requireNonNull(nombre, "nombre");
        Objects.requireNonNull(en, "en");
    }
}
