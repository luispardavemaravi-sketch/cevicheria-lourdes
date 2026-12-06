package pe.cevicherialourdes.carta.infrastructure.adapter.out.ws;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.carta.domain.model.DisponibilidadCambiada;
import pe.cevicherialourdes.carta.domain.port.out.NotificadorCarta;

/** Deja el evento en la transaccion; {@link DisponibilidadStompPublisher} lo envia si hay commit. */
@Component
class NotificadorCartaAdapter implements NotificadorCarta {

    private final ApplicationEventPublisher eventos;

    NotificadorCartaAdapter(ApplicationEventPublisher eventos) {
        this.eventos = eventos;
    }

    @Override
    public void disponibilidadCambiada(DisponibilidadCambiada evento) {
        eventos.publishEvent(evento);
    }
}
