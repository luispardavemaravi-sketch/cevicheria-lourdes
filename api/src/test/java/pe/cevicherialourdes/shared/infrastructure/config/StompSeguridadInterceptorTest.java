package pe.cevicherialourdes.shared.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.security.Principal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.JwtEncoder;

import pe.cevicherialourdes.support.TokensDePrueba;

/** Seccion WebSocket de CLAUDE.md: cada rechazo exigido, sin levantar Spring. */
class StompSeguridadInterceptorTest {

    private static final Instant AHORA = Instant.parse("2026-12-06T15:30:00Z");
    private static final JwtProperties PROPIEDADES =
            new JwtProperties("secreto-de-pruebas-con-mas-de-32-bytes-0123456789", Duration.ofHours(8));

    /** Usuarios cuyos tokens ya no valen (issue #10). */
    private final java.util.Set<Long> revocados = new java.util.HashSet<>();
    private boolean baseCaida;
    private final JwtConfig jwtConfig = new JwtConfig();
    private final JwtEncoder encoder = jwtConfig.jwtEncoder(PROPIEDADES);
    private final StompSeguridadInterceptor interceptor = new StompSeguridadInterceptor(
            jwtConfig.jwtDecoder(PROPIEDADES, Clock.fixed(AHORA, ZoneId.of("America/Lima")),
                    (usuarioId, version) -> {
                        if (baseCaida) {
                            throw new org.springframework.dao.DataAccessResourceFailureException("sin conexion");
                        }
                        return !revocados.contains(usuarioId);
                    }),
            jwtConfig.jwtAuthenticationConverter(), SecurityConfig.roleHierarchy());

    private String token(String rol) {
        return TokensDePrueba.emitir(encoder, 3L, rol, AHORA.minusSeconds(60), AHORA.plus(Duration.ofHours(8)));
    }

    private static Message<byte[]> frame(StompCommand comando, String authorization, String destino, Principal user) {
        StompHeaderAccessor h = StompHeaderAccessor.create(comando);
        if (authorization != null) {
            h.setNativeHeader("Authorization", authorization);
        }
        if (destino != null) {
            h.setDestination(destino);
        }
        h.setUser(user);
        h.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], h.getMessageHeaders());
    }

    /** Lo que Spring hace tras un CONNECT aceptado: el usuario queda asociado a la sesion. */
    private Authentication conectar(String rol) {
        Message<byte[]> connect = frame(StompCommand.CONNECT, "Bearer " + token(rol), null, null);
        Message<?> aceptado = interceptor.preSend(connect, null);
        return (Authentication) StompHeaderAccessor.wrap(aceptado).getUser();
    }

    // ---- CONNECT --------------------------------------------------------------------------

    @Test
    void connectConTokenValido_asociaElUsuarioConSuRol() {
        Authentication usuario = conectar("COCINA");

        assertThat(usuario.getName()).isEqualTo("3");
        assertThat(usuario.getAuthorities()).extracting(Object::toString).containsExactly("ROLE_COCINA");
    }

    @Test
    void rechazo1_connectSinToken() {
        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.CONNECT, null, null, null), null))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void connectConEsquemaDistintoDeBearer_rechazado() {
        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.CONNECT, "Basic bWFtYToxMjM0", null, null), null))
                .isInstanceOf(BadCredentialsException.class);
    }

    /** Issue #10 / HU-02: un token bien firmado de un usuario desactivado o con PIN cambiado no conecta. */
    @Test
    void connectConCredencialesRevocadas_rechazado_issue10() {
        String token = token("COCINA");
        revocados.add(3L);

        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.CONNECT, "Bearer " + token, null, null), null))
                .isInstanceOf(BadCredentialsException.class);
    }

    /** Falla cerrada en STOMP: no conecta; StompErrorHandler lo traduce a SERVICIO_NO_DISPONIBLE (reintentar). */
    @Test
    void connectConBaseCaida_rechazado_conMensajeDeReintento() {
        String token = token("COCINA");
        baseCaida = true;

        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.CONNECT, "Bearer " + token, null, null), null))
                .isInstanceOf(CredencialesNoVerificablesException.class)
                .hasMessageContaining("intenta de nuevo");
    }

    @Test
    void rechazo2_connectConTokenInvalido() {
        JwtEncoder otroSistema = jwtConfig.jwtEncoder(
                new JwtProperties("otro-secreto-que-no-es-el-de-la-cevicheria-123", Duration.ofHours(8)));
        String falsificado = TokensDePrueba.emitir(otroSistema, 1L, "ADMIN", AHORA, AHORA.plus(Duration.ofHours(8)));

        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.CONNECT, "Bearer basura", null, null), null))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.CONNECT, "Bearer " + falsificado, null, null),
                null)).isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void rechazo3_connectConTokenExpirado() {
        String expirado = TokensDePrueba.emitir(encoder, 3L, "COCINA", AHORA.minus(Duration.ofHours(9)),
                AHORA.minus(Duration.ofHours(1)));

        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.CONNECT, "Bearer " + expirado, null, null),
                null)).isInstanceOf(BadCredentialsException.class);
    }

    // ---- SUBSCRIBE / SEND sin CONNECT autenticado -----------------------------------------

    @Test
    void rechazo4_subscribeSinConnectAutenticado() {
        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.SUBSCRIBE, null, "/topic/cocina", null), null))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void rechazo4_sendSinConnectAutenticado() {
        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.SEND, null, "/topic/cocina", null), null))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void sendConSesionAutenticada_tambienSeRechaza_soloPublicaElServidor() {
        Authentication admin = conectar("ADMIN");

        assertThatThrownBy(() -> interceptor.preSend(frame(StompCommand.SEND, null, "/topic/cocina", admin), null))
                .isInstanceOf(AccessDeniedException.class);
    }

    // ---- Autorizacion por destino ---------------------------------------------------------

    @ParameterizedTest(name = "{0} -> {1}: {2}")
    @CsvSource({
        "COCINA, /topic/cocina,         true",
        "ADMIN,  /topic/cocina,         true",
        "MOZO,   /topic/cocina,         false",
        "COCINA, /topic/avisos,         true",
        "MOZO,   /topic/avisos,         true",
        "ADMIN,  /topic/avisos,         true",
        "MOZO,   /topic/mesas,          true",
        "ADMIN,  /topic/mesas,          true",
        "COCINA, /topic/mesas,          false",
        "MOZO,   /topic/pedidos-listos, true",
        "ADMIN,  /topic/pedidos-listos, true",
        "COCINA, /topic/pedidos-listos, false",
        "ADMIN,  /topic/otro,           false",
        "ADMIN,  /topic/cocina/extra,   false",
        "ADMIN,  /queue/cocina,         false"
    })
    void subscribe_segunRolYDestino(String rol, String destino, boolean permitido) {
        Authentication usuario = conectar(rol);
        Message<byte[]> subscribe = frame(StompCommand.SUBSCRIBE, null, destino, usuario);

        if (permitido) {
            assertThat(interceptor.preSend(subscribe, null)).isSameAs(subscribe);
        } else {
            assertThatThrownBy(() -> interceptor.preSend(subscribe, null)).isInstanceOf(AccessDeniedException.class);
        }
    }
}
