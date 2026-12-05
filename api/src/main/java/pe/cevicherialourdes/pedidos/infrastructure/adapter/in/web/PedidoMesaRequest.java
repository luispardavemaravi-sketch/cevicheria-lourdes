package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PedidoMesaRequest(
        @Schema(example = "5", description = "Numero de mesa, 1 a 14 (RN-13)")
        @NotNull @Min(1) @Max(14) Integer mesa,

        @NotEmpty @Size(max = 30) List<@Valid @NotNull ItemPedidoRequest> items) {
}
