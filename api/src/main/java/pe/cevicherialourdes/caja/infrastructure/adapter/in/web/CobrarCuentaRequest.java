package pe.cevicherialourdes.caja.infrastructure.adapter.in.web;

import java.math.BigDecimal;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import pe.cevicherialourdes.caja.domain.model.ModalidadCobro;

/** HU-19 / HU-20. En EFECTIVO o YAPE el monto es el total de la cuenta; en MIXTO montoEfectivo + montoYape == total. */
public record CobrarCuentaRequest(
        @NotNull ModalidadCobro metodo,
        @Schema(description = "En EFECTIVO (>= total) o MIXTO (>= montoEfectivo)", example = "50.00")
        @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal recibido,
        @Schema(description = "En YAPE o MIXTO, opcional: numero de operacion (solo digitos)", example = "12345678")
        @Pattern(regexp = "\\d{1,20}", message = "debe tener solo digitos (maximo 20)") String nroOperacion,
        @Schema(description = "Solo MIXTO: parte pagada en efectivo (> 0)", example = "20.00")
        @Digits(integer = 8, fraction = 2) BigDecimal montoEfectivo,
        @Schema(description = "Solo MIXTO: parte pagada con Yape (> 0)", example = "25.00")
        @Digits(integer = 8, fraction = 2) BigDecimal montoYape) {
}
