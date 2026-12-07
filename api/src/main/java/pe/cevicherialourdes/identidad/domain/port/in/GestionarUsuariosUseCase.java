package pe.cevicherialourdes.identidad.domain.port.in;

import pe.cevicherialourdes.identidad.domain.model.Rol;
import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/** HU-02: gestionar usuarios (ADMIN). */
public interface GestionarUsuariosUseCase {

    /** El PIN viaja en claro solo hasta cifrarse; nunca se registra. */
    record NuevoUsuario(String nombre, String username, String pin, Rol rol) {

        @Override
        public String toString() {
            return "NuevoUsuario[username=" + username + ", rol=" + rol + ", pin=****]";
        }
    }

    /** null = no cambia. */
    record CambiosUsuario(Boolean activo, String pin, Rol rol) {

        @Override
        public String toString() {
            return "CambiosUsuario[activo=" + activo + ", rol=" + rol + ", pin=" + (pin == null ? "null" : "****")
                    + "]";
        }
    }

    Pagina<Usuario> listar(Paginacion paginacion);

    /** @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException 409 USUARIO_DUPLICADO */
    Usuario crear(NuevoUsuario nuevo);

    /**
     * @throws pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException 404 USUARIO_NO_ENCONTRADO
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException 409 ULTIMO_ADMIN
     */
    Usuario actualizar(Long id, CambiosUsuario cambios);
}
