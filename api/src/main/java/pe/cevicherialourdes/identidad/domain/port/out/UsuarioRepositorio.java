package pe.cevicherialourdes.identidad.domain.port.out;

import java.util.Optional;

import pe.cevicherialourdes.identidad.domain.model.Rol;
import pe.cevicherialourdes.identidad.domain.model.Usuario;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

/**
 * Los metodos "para..." bloquean la fila (SELECT ... FOR UPDATE) hasta el fin de la transaccion: asi un login que
 * cuenta un fallo y un ADMIN que desactiva al mismo usuario no se pisan (el segundo espera y lee lo del primero).
 */
public interface UsuarioRepositorio {

    /** HU-01. Bloquea la fila. */
    Optional<Usuario> buscarParaLogin(String username);

    /** Issue #10: una consulta por PK en cada request. Sin bloqueo. */
    Optional<Usuario> buscarPorId(Long id);

    /** HU-02. Bloquea la fila. */
    Optional<Usuario> buscarParaActualizar(Long id);

    /**
     * HU-02: bloquea las filas de los ADMIN activos (en orden de id, sin deadlocks entre dos ADMIN que se desactivan
     * a la vez) y devuelve cuantos son. La segunda transaccion espera y vuelve a contar.
     */
    long bloquearAdminsActivos();

    boolean existeUsername(String username);

    boolean existeConRol(Rol rol);

    /** Por nombre y luego id. */
    Pagina<Usuario> listar(Paginacion paginacion);

    Usuario guardar(Usuario usuario);
}
