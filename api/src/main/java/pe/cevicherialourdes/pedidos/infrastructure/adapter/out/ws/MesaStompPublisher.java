package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import pe.cevicherialourdes.pedidos.domain.model.MesaLiberada;

/** Regla 10: solo despues del commit; si el cobro se revierte, no se anuncia la mesa libre. */
@Component
class MesaStompPublisher {

    static final String TOPICO_MESAS = "/topic/mesas";

    private static final Logger log = LoggerFactory.getLogger(MesaStompPublisher.class);

    private final SimpMessagingTemplate stomp;

    MesaStompPublisher(SimpMessagingTemplate stomp) {
        this.stomp = stomp;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(MesaLiberada evento) {
        try {
            stomp.convertAndSend(TOPICO_MESAS, MesaMensaje.de(evento));
            log.debug("Mesa {} liberada", evento.mesa());
        } catch (RuntimeException ex) {
            log.error("No se pudo anunciar la mesa {} libre", evento.mesa(), ex);
        }
    }
}
