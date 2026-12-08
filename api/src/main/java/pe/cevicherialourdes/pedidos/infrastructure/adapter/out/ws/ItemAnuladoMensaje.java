package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import pe.cevicherialourdes.pedidos.domain.model.ItemDeComandaAnulado;

/** Mensaje en /topic/cocina para tachar una linea de una comanda que sigue en pantalla (HU-12). */
record ItemAnuladoMensaje(String tipo, Long pedidoId, Long itemId, Integer mesa) {

    static ItemAnuladoMensaje de(ItemDeComandaAnulado e) {
        return new ItemAnuladoMensaje("ITEM_ANULADO", e.pedidoId(), e.itemId(), e.mesa());
    }
}
