package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;

@Component
class ComandaStompPublisher {

    static final String TOPICO_COCINA = "/topic/cocina";
    private static final Logger log = LoggerFactory.getLogger(ComandaStompPublisher.class);

    private final SimpMessagingTemplate stomp;

    ComandaStompPublisher(SimpMessagingTemplate stomp) {
        this.stomp = stomp;
    }

    /** Si el envio falla el pedido ya esta guardado: se registra y la cocina lo vera en la cola (HU-14). */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(ComandaRegistrada comanda) {
        try {
            stomp.convertAndSend(TOPICO_COCINA, ComandaMensaje.de(comanda));
            log.debug("Comanda del pedido {} enviada a cocina", comanda.pedidoId());
        } catch (RuntimeException ex) {
            log.error("No se pudo enviar a cocina la comanda del pedido {}", comanda.pedidoId(), ex);
        }
    }
}
