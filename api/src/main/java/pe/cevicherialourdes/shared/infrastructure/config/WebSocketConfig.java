package pe.cevicherialourdes.shared.infrastructure.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * STOMP sobre WebSocket nativo en /ws, broker simple en memoria para /topic/** (un solo servidor).
 * El JWT viaja en el frame CONNECT, nunca en la URL; lo valida {@link StompSeguridadInterceptor}.
 */
@Configuration
@EnableWebSocketMessageBroker
@EnableConfigurationProperties(WebSocketProperties.class)
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    public static final String ENDPOINT = "/ws";

    private final WebSocketProperties propiedades;
    private final StompSeguridadInterceptor seguridad;

    public WebSocketConfig(WebSocketProperties propiedades, JwtDecoder jwtDecoder,
                           JwtAuthenticationConverter jwtAuthenticationConverter, RoleHierarchy roleHierarchy) {
        this.propiedades = propiedades;
        this.seguridad = new StompSeguridadInterceptor(jwtDecoder, jwtAuthenticationConverter, roleHierarchy);
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint(ENDPOINT)
                .setAllowedOrigins(propiedades.origenesPermitidos().toArray(String[]::new));
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic");
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(seguridad);
    }
}
