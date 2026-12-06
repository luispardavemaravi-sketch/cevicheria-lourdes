package pe.cevicherialourdes.carta.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** HU-06. {@code false} = agotado. */
public record DisponibilidadRequest(@Schema(example = "false") @NotNull Boolean disponible) {
}
