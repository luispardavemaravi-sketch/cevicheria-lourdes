package pe.cevicherialourdes.pedidos.domain.port.out;

import java.util.List;

import pe.cevicherialourdes.pedidos.domain.model.ProductoVendible;
import pe.cevicherialourdes.pedidos.domain.port.in.RegistrarPedidoUseCase.LineaSolicitada;

/** La carta vista desde pedidos. */
public interface CatalogoProductos {

    /**
     * Uno por linea, en el mismo orden, con el precio ya resuelto (RN-02).
     * 404 PRODUCTO_NO_ENCONTRADO; 422 de presentacion (PRESENTACION_REQUERIDA, PRESENTACION_NO_VALIDA,
     * PRESENTACION_NO_APLICA) segun las reglas de la carta (HU-04).
     */
    List<ProductoVendible> cotizar(List<LineaSolicitada> lineas);
}
