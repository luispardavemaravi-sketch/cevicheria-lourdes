package pe.cevicherialourdes.pedidos.domain.port.out;

import java.util.List;
import java.util.Optional;

import pe.cevicherialourdes.pedidos.domain.model.ProductoVendible;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.LineaSolicitada;

/** La carta vista desde pedidos. */
public interface CatalogoProductos {

    /**
     * Uno por linea, en el mismo orden, con el precio ya resuelto (RN-02). Vacio si el producto no existe en la
     * carta: decidir que hacer con eso es del caso de uso. Lanza 422 de presentacion (PRESENTACION_REQUERIDA,
     * PRESENTACION_NO_VALIDA, PRESENTACION_NO_APLICA) segun las reglas de la carta (HU-04).
     */
    List<Optional<ProductoVendible>> cotizar(List<LineaSolicitada> lineas);

    /** HU-13: el taper de la carta con su precio (RN-05); vacio si la carta no tiene uno activo. */
    Optional<ProductoVendible> taper();
}
