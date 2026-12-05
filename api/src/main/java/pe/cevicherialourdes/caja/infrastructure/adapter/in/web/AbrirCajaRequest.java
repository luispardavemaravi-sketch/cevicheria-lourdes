package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

/** HU-18. */
public record AbrirCajaRequest(
        @Schema(description = "Sencillo inicial en soles (puede ser 0)", example = "50.00")
        @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal montoInicial) {
}
