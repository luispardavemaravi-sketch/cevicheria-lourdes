package pe.cevicherialourdes.shared.infrastructure.config;

import org.springframework.beans.factory.DisposableBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.security.access.hierarchicalroles.RoleHierarchy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * STOMP sobre WebSocket nativo en /ws, broker simple en memoria para /topic/** (un solo servidor).
 * El JWT viaja en el frame CONNECT, nunca en la URL; lo valida {@link StompSeguridadInterceptor}.
 * Heartbeats de 10 s en ambos sentidos (CLAUDE.md): el cliente detecta un socket muerto (wifi caido, API detenida)
 * sin esperar al TCP, y Nginx no corta la conexion por inactividad. Los rechazos llevan un codigo estable en el
 * frame ERROR ({@link StompErrorHandler}).
 */
@Configuration
@EnableWebSocketMessageBroker
@EnableConfigurationProperties(WebSocketProperties.class)
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer, DisposableBean {

    public static final String ENDPOINT = "/ws";
    static final long LATIDO_MS = 10_000;

    private final WebSocketProperties propiedades;
    private final StompSeguridadInterceptor seguridad;
    private final ThreadPoolTaskScheduler latidos = new ThreadPoolTaskScheduler();

    public WebSocketConfig(WebSocketProperties propiedades, JwtDecoder jwtDecoder,
                           JwtAuthenticationConverter jwtAuthenticationConverter, RoleHierarchy roleHierarchy) {
        this.propiedades = propiedades;
        this.seguridad = new StompSeguridadInterceptor(jwtDecoder, jwtAuthenticationConverter, roleHierarchy);
        latidos.setPoolSize(1);
        latidos.setThreadNamePrefix("stomp-latido-");
        latidos.initialize();
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint(ENDPOINT)
                .setAllowedOrigins(propiedades.origenesPermitidos().toArray(String[]::new));
        registry.setErrorHandler(new StompErrorHandler());
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic")
                .setHeartbeatValue(new long[] {LATIDO_MS, LATIDO_MS})
                .setTaskScheduler(latidos);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(seguridad);
    }

    @Override
    public void destroy() {
        latidos.shutdown();
    }
}
