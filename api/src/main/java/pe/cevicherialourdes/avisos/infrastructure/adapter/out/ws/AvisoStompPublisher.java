package pe.cevicherialourdes.avisos.infrastructure.adapter.out.ws;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import pe.cevicherialourdes.avisos.domain.model.AvisoPublicado;

@Component
class AvisoStompPublisher {

    static final String TOPICO_AVISOS = "/topic/avisos";
    private static final Logger log = LoggerFactory.getLogger(AvisoStompPublisher.class);

    private final SimpMessagingTemplate stomp;

    AvisoStompPublisher(SimpMessagingTemplate stomp) {
        this.stomp = stomp;
    }

    /** Regla 10: solo despues del commit. Si el envio falla, el aviso ya esta guardado y se registra el error. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(AvisoPublicado evento) {
        try {
            stomp.convertAndSend(TOPICO_AVISOS, AvisoMensaje.de(evento.aviso()));
        } catch (RuntimeException ex) {
            log.error("No se pudo publicar el aviso {}", evento.aviso().getId(), ex);
        }
    }
}
