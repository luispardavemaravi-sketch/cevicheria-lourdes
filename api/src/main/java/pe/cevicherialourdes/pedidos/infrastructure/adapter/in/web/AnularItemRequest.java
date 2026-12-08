package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** HU-12. Quien anula sale del token; la fecha, del reloj del backend. Maximo 120: {@code motivo_anulacion} (V1). */
public record AnularItemRequest(
        @Schema(description = "Por que se anula el item (obligatorio)", example = "El cliente cambio de plato")
        @NotBlank @Size(max = 120) String motivo) {
}
