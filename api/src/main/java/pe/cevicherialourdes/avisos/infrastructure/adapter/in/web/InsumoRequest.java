package pe.cevicherialourdes.avisos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** HU-30: {@code id} null = insumo nuevo. El orden es la posicion en la lista. */
public record InsumoRequest(@Schema(example = "4", description = "Omitir para crear uno nuevo") Long id,
                            @Schema(example = "Cebolla") @NotBlank @Size(max = 40) String nombre,
                            @Schema(example = "true") @NotNull Boolean activo) {
}
