package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record ItemPedidoRequest(
        @Schema(example = "1") @NotNull Long productoId,

        @Schema(description = "Obligatorio en bebidas (id de la presentacion, HU-04); omitir en el resto")
        Long presentacionId,

        @Schema(example = "2") @NotNull @Min(1) @Max(99) Integer cantidad) {
}
