package pe.cevicherialourdes.avisos.infrastructure.adapter.out.ws;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import pe.cevicherialourdes.avisos.domain.model.AvisoPublicado;
import pe.cevicherialourdes.avisos.domain.port.out.NotificadorAvisos;

/** Solo registra el evento; {@link AvisoStompPublisher} lo envia despues del commit. */
@Component
class NotificadorAvisosAdapter implements NotificadorAvisos {

    private final ApplicationEventPublisher eventos;

    NotificadorAvisosAdapter(ApplicationEventPublisher eventos) {
        this.eventos = eventos;
    }

    @Override
    public void publicar(AvisoPublicado evento) {
        eventos.publishEvent(evento);
    }
}
