package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;

/**
 * {@code deshacerHasta}: hasta cuando el backend acepta DESHACER_LISTO (se omite si no esta LISTO).
 * {@code entregadoEn}: solo en ENTREGADO (HU-16).
 */
public record EstadoPedidoResponse(Long id, String estado, Instant listoEn, Instant deshacerHasta,
                                   Instant entregadoEn) {

    static EstadoPedidoResponse de(Pedido p) {
        return new EstadoPedidoResponse(p.getId(), p.getEstado().name(), p.getListoEn(), p.deshacerHasta(),
                p.getEntregadoEn());
    }
}
