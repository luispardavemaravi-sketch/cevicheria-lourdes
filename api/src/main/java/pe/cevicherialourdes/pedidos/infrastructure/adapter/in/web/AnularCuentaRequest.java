package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Quien anula sale del token; la fecha, del reloj del backend. */
public record AnularCuentaRequest(
        @Schema(description = "Por que se anula (obligatorio)", example = "El cliente se fue sin recoger el pedido")
        @NotBlank @Size(max = 200) String motivo) {
}
