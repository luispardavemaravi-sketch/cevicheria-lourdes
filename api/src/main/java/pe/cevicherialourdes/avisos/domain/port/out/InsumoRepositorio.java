package pe.cevicherialourdes.avisos.domain.port.out;

import java.util.List;
import java.util.Optional;

import pe.cevicherialourdes.avisos.domain.model.Insumo;
import pe.cevicherialourdes.shared.domain.model.Pagina;
import pe.cevicherialourdes.shared.domain.model.Paginacion;

public interface InsumoRepositorio {

    Optional<Insumo> buscarPorId(Long id);

    /** Ordenados por orden e id. */
    Pagina<Insumo> listar(boolean incluirInactivos, Paginacion paginacion);

    /** Todos, activos e inactivos; acotado por {@code ListaDeInsumos.MAXIMO} (+1 para detectar el exceso). */
    List<Insumo> todos();

    /**
     * Crea los que no tienen id y actualiza los demas. Un nombre que choca con otro (carrera entre dos ADMIN)
     * -> 409 INSUMO_DUPLICADO.
     *
     * @return la lista guardada, en el mismo orden
     */
    List<Insumo> guardarTodos(List<Insumo> insumos);
}
