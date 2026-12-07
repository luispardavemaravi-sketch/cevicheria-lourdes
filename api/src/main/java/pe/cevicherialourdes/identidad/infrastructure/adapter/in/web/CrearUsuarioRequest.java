package pe.cevicherialourdes.identidad.infrastructure.adapter.in.web;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import pe.cevicherialourdes.identidad.domain.model.Rol;

/** HU-02. */
public record CrearUsuarioRequest(
        @Schema(example = "Diego") @NotBlank @Size(max = 60) String nombre,
        @Schema(example = "diego") @NotBlank @Size(max = 30) String username,
        @Schema(example = "4826", description = "PIN de 4 digitos")
        @NotNull @Pattern(regexp = "[0-9]{4}", message = "debe tener exactamente 4 digitos") String pin,
        @NotNull Rol rol) {

    /** El PIN nunca debe aparecer en logs. */
    @Override
    public String toString() {
        return "CrearUsuarioRequest[username=" + username + ", rol=" + rol + ", pin=****]";
    }
}
