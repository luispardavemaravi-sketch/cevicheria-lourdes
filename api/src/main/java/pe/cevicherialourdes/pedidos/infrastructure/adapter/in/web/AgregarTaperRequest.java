package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** El precio sale de la carta (RN-05, RN-02), nunca del cliente. */
public record AgregarTaperRequest(
        @Schema(description = "Cuantos tapers", example = "2") @NotNull @Min(1) @Max(99) Integer cantidad) {
}
