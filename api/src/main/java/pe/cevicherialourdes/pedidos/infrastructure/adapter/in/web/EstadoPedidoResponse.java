package pe.cevicherialourdes.pedidos.infrastructure.adapter.in.web;

import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.model.Pedido;

/** {@code deshacerHasta}: hasta cuando el backend acepta DESHACER_LISTO (se omite si no esta LISTO). */
public record EstadoPedidoResponse(Long id, String estado, Instant listoEn, Instant deshacerHasta) {

    static EstadoPedidoResponse de(Pedido p) {
        return new EstadoPedidoResponse(p.getId(), p.getEstado().name(), p.getListoEn(), p.deshacerHasta());
    }
}
