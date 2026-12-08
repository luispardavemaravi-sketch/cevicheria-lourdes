package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;
import pe.cevicherialourdes.pedidos.domain.port.out.NotificadorMesas;

/** Solo registra el evento; {@link MesaStompPublisher} lo envia si la transaccion se confirma. */
@Component
class NotificadorMesasAdapter implements NotificadorMesas {

    private final ApplicationEventPublisher eventos;

    NotificadorMesasAdapter(ApplicationEventPublisher eventos) {
        this.eventos = eventos;
    }

    @Override
    public void estadoCambiado(MesaEstadoCambiado evento) {
        eventos.publishEvent(evento);
    }
}
