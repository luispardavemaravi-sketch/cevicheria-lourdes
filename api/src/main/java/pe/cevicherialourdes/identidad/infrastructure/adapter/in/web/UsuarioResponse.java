package pe.cevicherialourdes.identidad.infrastructure.adapter.in.web;

import pe.cevicherialourdes.identidad.domain.model.Rol;
import pe.cevicherialourdes.identidad.domain.model.Usuario;

/** Nunca el hash del PIN ni la version de credenciales. */
public record UsuarioResponse(Long id, String nombre, String username, Rol rol, boolean activo) {

    static UsuarioResponse de(Usuario u) {
        return new UsuarioResponse(u.getId(), u.getNombre(), u.getUsername(), u.getRol(), u.isActivo());
    }
}
