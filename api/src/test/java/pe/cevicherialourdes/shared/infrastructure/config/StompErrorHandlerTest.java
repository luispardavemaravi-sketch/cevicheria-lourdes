package pe.cevicherialourdes.shared.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;

/** El frame ERROR lleva un codigo estable: el cliente decide si cierra sesion o reintenta (F-06). */
class StompErrorHandlerTest {

    private final StompErrorHandler handler = new StompErrorHandler();

    private static Message<byte[]> connect() {
        StompHeaderAccessor h = StompHeaderAccessor.create(StompCommand.CONNECT);
        return MessageBuilder.createMessage(new byte[0], h.getMessageHeaders());
    }

    /** Spring envuelve la excepcion del interceptor en una MessageDeliveryException generica. */
    private String codigoDe(Throwable causa) {
        Message<byte[]> error = handler.handleClientMessageProcessingError(connect(),
                new MessageDeliveryException(connect(), "Failed to send message to ExecutorSubscribableChannel", causa));
        StompHeaderAccessor h = StompHeaderAccessor.wrap(error);
        assertThat(h.getCommand()).isEqualTo(StompCommand.ERROR);
        return h.getMessage();
    }

    @Test
    void tokenInvalidoExpiradoORevocado_credencialesInvalidas() {
        assertThat(codigoDe(new BadCredentialsException("Debes iniciar sesion"))).isEqualTo("CREDENCIALES_INVALIDAS");
    }

    @Test
    void baseCaida_servicioNoDisponible_noCierraSesion() {
        assertThat(codigoDe(new CredencialesNoVerificablesException(new RuntimeException("db"))))
                .isEqualTo("SERVICIO_NO_DISPONIBLE");
    }

    @Test
    void destinoNoPermitidoOSend_accesoDenegado() {
        assertThat(codigoDe(new AccessDeniedException("Destino no permitido"))).isEqualTo("ACCESO_DENEGADO");
    }

    @Test
    void otroError_codigoGenerico_sinDetalles() {
        assertThat(codigoDe(new IllegalStateException("detalle interno"))).isEqualTo("ERROR_STOMP");
    }
}
