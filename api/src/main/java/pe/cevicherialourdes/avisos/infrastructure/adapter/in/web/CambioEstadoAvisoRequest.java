package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import pe.cevicherialourdes.avisos.domain.model.EstadoAviso;

/** HU-29: estado destino; solo se avanza un paso (PENDIENTE -> PREPARANDO -> LISTO). */
public record CambioEstadoAvisoRequest(@Schema(example = "PREPARANDO") @NotNull EstadoAviso estado) {
}
