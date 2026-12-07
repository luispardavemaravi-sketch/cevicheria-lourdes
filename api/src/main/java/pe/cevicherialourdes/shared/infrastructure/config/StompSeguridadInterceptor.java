package pe.cevicherialourdes.shared.infrastructure.config;

import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.convert.converter.Converter;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

/**
 * Seguridad de STOMP (seccion WebSocket de CLAUDE.md). El handshake HTTP de /ws es abierto; aqui se exige:
 * <ul>
 *   <li>CONNECT con {@code Authorization: Bearer <jwt>} valido (mismo JwtDecoder de la API: firma, HS256,
 *       emisor y expiracion). Sin token, invalido o expirado: rechazo.</li>
 *   <li>SUBSCRIBE solo de una sesion autenticada y solo a los topicos permitidos para su rol.</li>
 *   <li>SEND nunca: solo publica el servidor.</li>
 * </ul>
 * Una excepcion aqui hace que Spring responda un frame ERROR al cliente. Los mensajes no revelan detalles.
 */
public class StompSeguridadInterceptor implements ChannelInterceptor {

    private static final Logger log = LoggerFactory.getLogger(StompSeguridadInterceptor.class);
    private static final String PREFIJO_BEARER = "Bearer ";

    /** Topico -> autoridades que pueden suscribirse (ya con la jerarquia ADMIN > MOZO aplicada). */
    static final Map<String, Set<String>> PERMISOS = Map.of(
            "/topic/cocina", Set.of("ROLE_COCINA", "ROLE_ADMIN"),
            "/topic/avisos", Set.of("ROLE_COCINA", "ROLE_ADMIN"),
            "/topic/mesas", Set.of("ROLE_MOZO"),
            "/topic/pedidos-listos", Set.of("ROLE_MOZO"));

    private final JwtDecoder jwtDecoder;
    private final Converter<Jwt, ? extends AbstractAuthenticationToken> convertidor;
    private final RoleHierarchy jerarquia;

    public StompSeguridadInterceptor(JwtDecoder jwtDecoder,
                                     Converter<Jwt, ? extends AbstractAuthenticationToken> convertidor,
                                     RoleHierarchy jerarquia) {
        this.jwtDecoder = jwtDecoder;
        this.convertidor = convertidor;
        this.jerarquia = jerarquia;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor stomp = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (stomp == null || stomp.getCommand() == null) {
            return message;
        }
        StompCommand comando = stomp.getCommand();
        switch (comando) {
            case CONNECT, STOMP -> stomp.setUser(autenticar(stomp.getFirstNativeHeader("Authorization")));
            case SUBSCRIBE -> autorizarSuscripcion(stomp.getUser(), stomp.getDestination());
            case SEND -> {
                log.info("STOMP SEND rechazado: los clientes no publican");
                throw new AccessDeniedException("Los clientes no pueden enviar mensajes");
            }
            default -> {
                // DISCONNECT, UNSUBSCRIBE, ACK, NACK: sin riesgo
            }
        }
        return message;
    }

    private Authentication autenticar(String encabezado) {
        if (encabezado == null || !encabezado.startsWith(PREFIJO_BEARER)) {
            log.info("STOMP CONNECT rechazado: sin token");
            throw new BadCredentialsException("Debes iniciar sesion");
        }
        try {
            Jwt jwt = jwtDecoder.decode(encabezado.substring(PREFIJO_BEARER.length()).strip());
            AbstractAuthenticationToken autenticacion = convertidor.convert(jwt);
            if (autenticacion == null) {
                throw new BadCredentialsException("Debes iniciar sesion");
            }
            return autenticacion;
        } catch (CredencialesNoVerificablesException ex) {
            // Falla cerrada: no conecta, pero el mensaje distingue "reintenta" de "inicia sesion" (ya se registro).
            log.warn("STOMP CONNECT rechazado: no se pudo verificar las credenciales");
            throw new org.springframework.messaging.MessageDeliveryException(ex.getMessage());
        } catch (JwtException ex) {
            // Incluye firma invalida, otro emisor y token expirado. Nunca se registra el token.
            log.info("STOMP CONNECT rechazado: token invalido o expirado");
            throw new BadCredentialsException("Debes iniciar sesion");
        }
    }

    private void autorizarSuscripcion(java.security.Principal usuario, String destino) {
        if (!(usuario instanceof Authentication autenticacion) || !autenticacion.isAuthenticated()) {
            log.info("STOMP SUBSCRIBE rechazado: sesion sin CONNECT autenticado");
            throw new AccessDeniedException("Debes iniciar sesion");
        }
        Set<String> permitidos = destino == null ? null : PERMISOS.get(destino);
        if (permitidos == null) {
            log.info("STOMP SUBSCRIBE rechazado: destino no permitido");
            throw new AccessDeniedException("Destino no permitido");
        }
        Set<String> autoridades = jerarquia.getReachableGrantedAuthorities(autenticacion.getAuthorities()).stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
        if (autoridades.stream().noneMatch(permitidos::contains)) {
            log.info("STOMP SUBSCRIBE rechazado: rol sin permiso para {}", destino);
            throw new AccessDeniedException("Tu rol no tiene permiso para este canal");
        }
    }
}
