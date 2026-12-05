package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** El usuario que cierra sale del token; la fecha, las ventas y lo esperado los calcula el backend. */
public record CerrarCajaRequest(
        @Schema(description = "Efectivo contado en caja al cerrar", example = "245.50")
        @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal efectivoContado,
        @Schema(description = "Obligatoria si lo contado no coincide con lo esperado", example = "Faltan monedas")
        @Size(max = 200) String observacion) {
}
