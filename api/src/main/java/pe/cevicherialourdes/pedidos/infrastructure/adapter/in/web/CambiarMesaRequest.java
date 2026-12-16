package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record CambiarMesaRequest(
        @NotNull(message = "Indica la mesa de destino")
        @Min(value = 1, message = "La mesa debe estar entre 1 y 14")
        @Max(value = 14, message = "La mesa debe estar entre 1 y 14")
        Integer mesaDestino) {
}
