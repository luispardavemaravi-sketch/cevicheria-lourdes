package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ItemPedidoRequest(
        @Schema(example = "1") @NotNull Long productoId,

        @Schema(description = "Obligatorio en bebidas (id de la presentacion, HU-04); omitir en el resto")
        Long presentacionId,

        @Schema(example = "2") @NotNull @Min(1) @Max(99) Integer cantidad,

        @Schema(example = "bien picante", description = "Opcional, maximo 80 (HU-09)")
        @Size(max = 80) String nota,

        @Schema(example = "[2]", description = "Ids de acompanamientos del plato que se quitan (HU-09). "
                + "Estan en GET /productos. No cambia el precio (RN-01)")
        @Size(max = 20) List<@NotNull Long> sinAcompanamientos) {
}
