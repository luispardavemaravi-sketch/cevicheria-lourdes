package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorPedidosListos;

/** Solo registra el evento; {@link PedidosListosStompPublisher} lo envia si la transaccion se confirma. */
@Component
class NotificadorPedidosListosAdapter implements NotificadorPedidosListos {

    private final ApplicationEventPublisher eventos;

    NotificadorPedidosListosAdapter(ApplicationEventPublisher eventos) {
        this.eventos = eventos;
    }

    @Override
    public void avisar(AvisoPedidoListo aviso) {
        eventos.publishEvent(aviso);
    }
}
