package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import pe.cevicherialourdes.pedidos.domain.model.AvisoPedidoListo;

/**
 * Regla 10: solo despues del commit. Si MARCAR_LISTO pierde una carrera (409), el mozo nunca ve un aviso falso; si
 * cocina lo deshace, llega PEDIDO_LISTO_DESHECHO.
 */
@Component
class PedidosListosStompPublisher {

    static final String TOPICO_PEDIDOS_LISTOS = "/topic/pedidos-listos";

    private static final Logger log = LoggerFactory.getLogger(PedidosListosStompPublisher.class);

    private final SimpMessagingTemplate stomp;

    PedidosListosStompPublisher(SimpMessagingTemplate stomp) {
        this.stomp = stomp;
    }

    /** Si el envio falla, el estado ya esta guardado: GET /mesas lo muestra (PEDIDO_LISTO). */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(AvisoPedidoListo aviso) {
        try {
            stomp.convertAndSend(TOPICO_PEDIDOS_LISTOS, PedidoListoMensaje.de(aviso));
            log.debug("{} del pedido {} enviado a los mozos", aviso.tipo(), aviso.pedidoId());
        } catch (RuntimeException ex) {
            log.error("No se pudo enviar {} del pedido {} a los mozos", aviso.tipo(), aviso.pedidoId(), ex);
        }
    }
}
