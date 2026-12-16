package pe.cevicherialourdes.gastos.infrastructure.adapter.in.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import pe.cevicherialourdes.gastos.domain.model.Gasto;

public record AnularGastoRequest(
        @NotBlank(message = "El motivo es obligatorio")
        @Size(max = Gasto.MOTIVO_MAX, message = "El motivo admite como maximo 120 caracteres")
        String motivo) {
}
