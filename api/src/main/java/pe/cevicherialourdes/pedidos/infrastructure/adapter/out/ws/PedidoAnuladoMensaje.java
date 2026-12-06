package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;

/** Mensaje en /topic/cocina para quitar una comanda de la pantalla (HU-31). */
record PedidoAnuladoMensaje(String tipo, Long pedidoId, Long cuentaId, Integer mesa) {

    static PedidoAnuladoMensaje de(PedidoAnulado e) {
        return new PedidoAnuladoMensaje("PEDIDO_ANULADO", e.pedidoId(), e.cuentaId(), e.mesa());
    }
}
