package pe.cevicherialourdes.pedidos.domain.model;

import java.util.Objects;

/**
 * Evento (HU-31): un pedido PENDIENTE que estaba en la cola se retiro porque se anulo su cuenta. La cocina lo quita
 * de la pantalla; si ya lo estaba preparando, eso no se revierte (RN-20).
 */
public record PedidoAnulado(Long pedidoId, Long cuentaId, Integer mesa) {

    public PedidoAnulado {
        Objects.requireNonNull(pedidoId, "pedidoId");
        Objects.requireNonNull(cuentaId, "cuentaId");
    }
}
