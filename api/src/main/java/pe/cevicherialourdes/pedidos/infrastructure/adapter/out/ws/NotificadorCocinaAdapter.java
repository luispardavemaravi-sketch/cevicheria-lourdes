package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.ItemDeComandaAnulado;
import pe.cevicherialourdes.pedidos.domain.model.MesaDeCuentaCambiada;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorCocina;

/**
 * No envia nada todavia: deja el evento en la transaccion. {@link ComandaStompPublisher} lo entrega
 * solo si la transaccion hace commit (regla 10); si hay rollback, la cocina nunca ve la comanda.
 */
@Component
class NotificadorCocinaAdapter implements NotificadorCocina {

    private final ApplicationEventPublisher eventos;

    NotificadorCocinaAdapter(ApplicationEventPublisher eventos) {
        this.eventos = eventos;
    }

    @Override
    public void comandaRegistrada(ComandaRegistrada comanda) {
        eventos.publishEvent(comanda);
    }

    @Override
    public void pedidoAnulado(PedidoAnulado pedido) {
        eventos.publishEvent(pedido);
    }

    @Override
    public void itemAnulado(ItemDeComandaAnulado item) {
        eventos.publishEvent(item);
    }

    @Override
    public void mesaCambiada(MesaDeCuentaCambiada cambio) {
        eventos.publishEvent(cambio);
    }
}
