package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import java.time.Instant;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;

/**
 * Mensaje en /topic/pedidos-listos (HU-16). {@code tipo}: PEDIDO_LISTO, PEDIDO_LISTO_DESHECHO, PEDIDO_ENTREGADO o
 * PEDIDO_ANULADO.
 * {@code mesa} o {@code cliente} (el otro se omite).
 */
record PedidoListoMensaje(String tipo, Long pedidoId, Long cuentaId, Integer mesa, String cliente, Instant en) {

    static PedidoListoMensaje de(AvisoPedidoListo a) {
        return new PedidoListoMensaje(a.tipo().name(), a.pedidoId(), a.cuentaId(), a.mesa(), a.cliente(), a.en());
    }
}
