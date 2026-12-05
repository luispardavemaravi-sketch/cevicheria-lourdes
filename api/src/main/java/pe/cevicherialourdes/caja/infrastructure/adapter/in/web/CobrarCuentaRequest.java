package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import pe.cevicherialourdes.caja.domain.model.MetodoPago;

/** HU-19. El monto no se envia: es el total de la cuenta, calculado por el backend. */
public record CobrarCuentaRequest(
        @NotNull MetodoPago metodo,
        @Schema(description = "Solo EFECTIVO: lo que entrego el cliente (>= total)", example = "50.00")
        @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal recibido,
        @Schema(description = "Solo YAPE, opcional: numero de operacion (solo digitos)", example = "12345678")
        @Pattern(regexp = "\\d{1,20}", message = "debe tener solo digitos (maximo 20)") String nroOperacion) {
}
