package pe.cevicherialourdes.pedidos.domain.model;

import java.util.Objects;

/**
 * Evento (HU-12): se anulo un plato de un pedido que sigue en la cola. La cocina lo tacha de la comanda; si el pedido
 * se queda sin nada que cocinar, en vez de este evento se publica {@link PedidoAnulado}.
 *
 * @param mesa null si es para llevar
 */
public record ItemDeComandaAnulado(Long pedidoId, Long itemId, Integer mesa) {

    public ItemDeComandaAnulado {
        Objects.requireNonNull(pedidoId, "pedidoId");
        Objects.requireNonNull(itemId, "itemId");
    }
}
