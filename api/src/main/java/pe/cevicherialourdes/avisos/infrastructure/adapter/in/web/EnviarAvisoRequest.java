package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import pe.cevicherialourdes.avisos.domain.model.Prioridad;

public record EnviarAvisoRequest(@Schema(example = "4") @NotNull Long insumoId,
                                 @Schema(example = "URGENTE") @NotNull Prioridad prioridad) {
}
