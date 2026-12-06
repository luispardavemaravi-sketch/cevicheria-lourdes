package pe.cevicherialourdes.carta.domain.port.in;

import pe.cevicherialourdes.carta.domain.model.Producto;

/** HU-06: marcar un producto agotado o disponible (ADMIN, COCINA). */
public interface CambiarDisponibilidadUseCase {

    /**
     * @throws pe.cevicherialourdes.shared.domain.exception.RecursoNoEncontradoException 404 PRODUCTO_NO_ENCONTRADO
     * @throws pe.cevicherialourdes.shared.domain.exception.ConflictoNegocioException 409 PRODUCTO_INACTIVO
     */
    Producto cambiar(Long productoId, boolean disponible);
}
