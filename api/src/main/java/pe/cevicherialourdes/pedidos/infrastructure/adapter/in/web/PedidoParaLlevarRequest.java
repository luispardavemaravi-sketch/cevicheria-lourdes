package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record PedidoParaLlevarRequest(
        @Schema(example = "Rosa", description = "Nombre del cliente para llamarlo al entregar (maximo 30)")
        @NotBlank @Size(max = 30) String cliente,

        @NotEmpty @Size(max = 30) List<@Valid @NotNull ItemPedidoRequest> items) {
}
