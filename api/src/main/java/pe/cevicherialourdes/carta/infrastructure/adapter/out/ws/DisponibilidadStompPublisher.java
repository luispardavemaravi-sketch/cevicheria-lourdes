package pe.cevicherialourdes.carta.infrastructure.adapter.out.ws;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import pe.cevicherialourdes.carta.domain.model.DisponibilidadCambiada;

@Component
class DisponibilidadStompPublisher {

    static final String TOPICO_COCINA = "/topic/cocina";
    private static final Logger log = LoggerFactory.getLogger(DisponibilidadStompPublisher.class);

    private final SimpMessagingTemplate stomp;

    DisponibilidadStompPublisher(SimpMessagingTemplate stomp) {
        this.stomp = stomp;
    }

    /** Si el envio falla, el cambio ya esta guardado: el pedido igual se rechaza con 422 PRODUCTO_AGOTADO. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(DisponibilidadCambiada evento) {
        try {
            stomp.convertAndSend(TOPICO_COCINA, DisponibilidadMensaje.de(evento));
        } catch (RuntimeException ex) {
            log.error("No se pudo avisar a cocina el cambio de disponibilidad del producto {}", evento.productoId(),
                    ex);
        }
    }
}
