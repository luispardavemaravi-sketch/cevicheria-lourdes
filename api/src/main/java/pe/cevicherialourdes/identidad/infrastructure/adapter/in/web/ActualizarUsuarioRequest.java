package pe.cevicherialourdes.identidad.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Pattern;

import pe.cevicherialourdes.identidad.domain.model.Rol;

/**
 * HU-02: cada campo es opcional (null = no cambia), pero al menos uno es obligatorio. Desactivar, cambiar el PIN o
 * cambiar el rol revocan los tokens anteriores del usuario.
 */
public record ActualizarUsuarioRequest(
        @Schema(description = "false = desactivar") Boolean activo,
        @Schema(example = "9173", description = "PIN nuevo de 4 digitos")
        @Pattern(regexp = "[0-9]{4}", message = "debe tener exactamente 4 digitos") String pin,
        Rol rol) {

    @Schema(hidden = true)
    @AssertTrue(message = "indica al menos activo, pin o rol")
    public boolean isAlgunCambio() {
        return activo != null || pin != null || rol != null;
    }

    @Override
    public String toString() {
        return "ActualizarUsuarioRequest[activo=" + activo + ", rol=" + rol + ", pin="
                + (pin == null ? "null" : "****") + "]";
    }
}
