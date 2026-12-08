package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import pe.cevicherialourdes.pedidos.domain.model.MesaEstadoCambiado;

/** Regla 10: solo despues del commit; si la operacion se revierte, la mesa no cambio y no se anuncia nada. */
@Component
class MesaStompPublisher {

    static final String TOPICO_MESAS = "/topic/mesas";

    private static final Logger log = LoggerFactory.getLogger(MesaStompPublisher.class);

    private final SimpMessagingTemplate stomp;

    MesaStompPublisher(SimpMessagingTemplate stomp) {
        this.stomp = stomp;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(MesaEstadoCambiado evento) {
        try {
            stomp.convertAndSend(TOPICO_MESAS, MesaMensaje.de(evento));
            log.debug("Mesa {} ahora {}", evento.mesa(), evento.estado());
        } catch (RuntimeException ex) {
            log.error("No se pudo anunciar que la mesa {} esta {}", evento.mesa(), evento.estado(), ex);
        }
    }
}
