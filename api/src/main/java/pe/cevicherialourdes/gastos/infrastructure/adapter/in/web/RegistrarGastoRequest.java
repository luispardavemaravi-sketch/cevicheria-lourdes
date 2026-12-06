package pe.cevicherialourdes.gastos.infrastructure.adapter.in.web;

import java.math.BigDecimal;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import pe.cevicherialourdes.gastos.domain.model.CategoriaGasto;

/** La fecha y quien lo registra los pone el backend (Clock y JWT), nunca el cuerpo. */
public record RegistrarGastoRequest(
        @Schema(example = "PESCADO_MARISCOS") @NotNull CategoriaGasto categoria,
        @Schema(description = "Soles, mayor que 0", example = "180.50")
        @NotNull @DecimalMin(value = "0.00", inclusive = false) @Digits(integer = 8, fraction = 2) BigDecimal monto,
        @Schema(description = "Opcional, maximo 120", example = "Lenguado del terminal") @Size(max = 120) String nota) {
}
