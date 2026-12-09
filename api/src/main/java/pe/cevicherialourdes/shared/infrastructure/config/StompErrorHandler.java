package pe.cevicherialourdes.shared.infrastructure.config;

import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;

/**
 * Frame ERROR de STOMP con un codigo estable en el header {@code message}, como el {@code code} de ProblemDetail.
 * Sin esto Spring manda "Failed to send message to ExecutorSubscribableChannel[...]" para todo, y el cliente no
 * puede distinguir una sesion revocada (cerrar sesion) de la base caida (reintentar sin cerrarla).
 * <ul>
 *   <li>{@code SERVICIO_NO_DISPONIBLE}: no se pudo verificar las credenciales (base caida). El cliente reintenta.</li>
 *   <li>{@code CREDENCIALES_INVALIDAS}: sin token, invalido, expirado o revocado (claim "ver"). Igual que un 401.</li>
 *   <li>{@code ACCESO_DENEGADO}: SUBSCRIBE a un destino no permitido para el rol, o SEND.</li>
 * </ul>
 * Nunca incluye detalles del token ni del usuario.
 */
public class StompErrorHandler extends StompSubProtocolErrorHandler {

    static final String SERVICIO_NO_DISPONIBLE = "SERVICIO_NO_DISPONIBLE";
    static final String CREDENCIALES_INVALIDAS = "CREDENCIALES_INVALIDAS";
    static final String ACCESO_DENEGADO = "ACCESO_DENEGADO";
    static final String ERROR_STOMP = "ERROR_STOMP";

    @Override
    public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable ex) {
        StompHeaderAccessor error = StompHeaderAccessor.create(StompCommand.ERROR);
        error.setMessage(codigo(ex));
        error.setLeaveMutable(true);
        StompHeaderAccessor cliente = clientMessage == null ? null : StompHeaderAccessor.wrap(clientMessage);
        return handleInternal(error, new byte[0], ex, cliente);
    }

    /** El primer motivo conocido en la cadena de causas (Spring envuelve la excepcion del interceptor). */
    static String codigo(Throwable ex) {
        for (Throwable t = ex; t != null; t = t.getCause()) {
            if (t instanceof CredencialesNoVerificablesException) {
                return SERVICIO_NO_DISPONIBLE;
            }
            if (t instanceof AuthenticationException) {
                return CREDENCIALES_INVALIDAS;
            }
            if (t instanceof AccessDeniedException) {
                return ACCESO_DENEGADO;
            }
        }
        return ERROR_STOMP;
    }
}
