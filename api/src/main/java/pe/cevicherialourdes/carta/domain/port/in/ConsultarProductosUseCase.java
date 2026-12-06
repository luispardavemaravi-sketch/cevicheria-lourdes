package pe.cevicherialourdes.carta.domain.port.in;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import pe.cevicherialourdes.carta.domain.model.Producto;

/** Lectura de la carta para otros contextos (HU-07: el pedido congela el precio, RN-02). */
public interface ConsultarProductosUseCase {

    /** Los que no existen no vienen. Acotado por el tamano de {@code ids} (un pedido trae a lo sumo 30 lineas). */
    List<Producto> buscarPorIds(Collection<Long> ids);

    /** HU-13: el producto activo de categoria TAPER (el primero por nombre si hubiera varios); vacio si no hay. */
    Optional<Producto> buscarTaper();
}
