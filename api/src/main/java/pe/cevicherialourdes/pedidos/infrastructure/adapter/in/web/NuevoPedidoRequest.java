package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** HU-10: la mesa ya la define la cuenta; solo vienen los items. */
public record NuevoPedidoRequest(@NotEmpty @Size(max = 30) List<@Valid @NotNull ItemPedidoRequest> items) {
}
