package pe.cevicherialourdes.pedidos.infrastructure.adapter.out.ws;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import pe.cevicherialourdes.pedidos.domain.model.ComandaRegistrada;
import pe.cevicherialourdes.pedidos.domain.model.ItemDeComandaAnulado;
import pe.cevicherialourdes.pedidos.domain.model.MesaDeCuentaCambiada;
import pe.cevicherialourdes.pedidos.domain.model.PedidoAnulado;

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

    /** HU-31. Si falla, la cola (HU-14) ya no lo muestra y marcarlo LISTO da 409 PEDIDO_NO_PENDIENTE. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(PedidoAnulado anulado) {
        try {
            stomp.convertAndSend(TOPICO_COCINA, PedidoAnuladoMensaje.de(anulado));
            log.debug("Pedido {} retirado de cocina", anulado.pedidoId());
        } catch (RuntimeException ex) {
            log.error("No se pudo avisar a cocina que se anulo el pedido {}", anulado.pedidoId(), ex);
        }
    }

    /** HU-12. Si falla, la cola (HU-14) ya no muestra la linea al recargarse. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(ItemDeComandaAnulado anulado) {
        try {
            stomp.convertAndSend(TOPICO_COCINA, ItemAnuladoMensaje.de(anulado));
            log.debug("Item {} del pedido {} tachado en cocina", anulado.itemId(), anulado.pedidoId());
        } catch (RuntimeException ex) {
            log.error("No se pudo avisar a cocina que se anulo el item {} del pedido {}", anulado.itemId(),
                    anulado.pedidoId(), ex);
        }
    }

    /** HU-34. Si falla, la cola (HU-14) ya muestra la nueva mesa al recargarse. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    void alConfirmarse(MesaDeCuentaCambiada cambio) {
        try {
            stomp.convertAndSend(TOPICO_COCINA, MesaCambiadaMensaje.de(cambio));
            log.debug("Cambio de mesa {} -> {} de cuenta {} enviado a cocina", cambio.mesaOrigen(),
                    cambio.mesaDestino(), cambio.cuentaId());
        } catch (RuntimeException ex) {
            log.error("No se pudo avisar a cocina el cambio de mesa de la cuenta {}", cambio.cuentaId(), ex);
        }
    }
}
