package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * B-02. Resumen de una cuenta en listados paginados. {@code mesa} solo en MESA; {@code cliente} solo en
 * PARA_LLEVAR; {@code pagadaEn} solo en PAGADA. {@code pedidosListos}: sus pedidos LISTO por llevar en orden
 * de {@code listoEn} (vacio si no hay ninguno o si la cuenta esta ANULADA).
 */
public record CuentaResumenResponse(Long id, String tipo, Integer mesa, String cliente, String estado,
                                    BigDecimal total, Instant abiertaEn, Instant pagadaEn,
                                    List<PedidoListoResponse> pedidosListos) {

    public record PedidoListoResponse(Long id, Instant listoEn) {
    }
}
