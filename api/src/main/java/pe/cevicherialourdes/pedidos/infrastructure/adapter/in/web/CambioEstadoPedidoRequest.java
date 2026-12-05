package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

public record CambioEstadoPedidoRequest(@Schema(example = "MARCAR_LISTO") @NotNull AccionPedido accion) {
}
