package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * {@code totalCuenta} incluye todos los pedidos de la cuenta; {@code subtotal}, solo este.
 * {@code mesa} solo en MESA; {@code cliente} solo en PARA_LLEVAR. {@code estadoCuenta} ABIERTA = por cobrar.
 */
public record PedidoRegistradoResponse(Long cuentaId, String tipoCuenta, Integer mesa, String cliente,
                                       String estadoCuenta, BigDecimal totalCuenta, PedidoResponse pedido) {

    /** {@code estado}: PENDIENTE si va a cocina; ENTREGADO si solo trae bebidas o taper (RN-17). */
    public record PedidoResponse(Long id, String estado, Instant creadoEn, Instant entregadoEn, BigDecimal subtotal,
                                 List<ItemResponse> items) {
    }

    /** {@code precioUnitario} queda congelado (RN-02). */
    public record ItemResponse(Long id, Long productoId, Long presentacionId, String descripcion, int cantidad,
                               BigDecimal precioUnitario, BigDecimal importe) {
    }
}
