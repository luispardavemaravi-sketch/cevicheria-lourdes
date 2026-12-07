package pe.cevicherialourdes.shared.infrastructure.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

/** Issue #10: el orden importa (sin BD si ya fallo la firma/vigencia) y todo lo dudoso se rechaza. */
class CredencialesVigentesValidatorTest {

    private final List<String> consultas = new ArrayList<>();

    private CredencialesVigentesValidator validador(boolean previosOk) {
        return new CredencialesVigentesValidator(
                jwt -> previosOk ? OAuth2TokenValidatorResult.success()
                        : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token")),
                (id, version) -> {
                    consultas.add(id + ":" + version);
                    return id == 7L && version == 2L;
                });
    }

    private static Jwt jwt(String sub, Object ver) {
        Jwt.Builder b = Jwt.withTokenValue("t").header("alg", "HS256").subject(sub)
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(60)).claim("rol", "MOZO");
        if (ver != null) {
            b.claim(JwtConfig.CLAIM_VERSION, ver);
        }
        return b.build();
    }

    @Test
    void vigente_pasa_yConsultaUnaVez() {
        assertThat(validador(true).validate(jwt("7", 2L)).hasErrors()).isFalse();
        assertThat(consultas).containsExactly("7:2");
    }

    @Test
    void versionDistinta_falla() {
        assertThat(validador(true).validate(jwt("7", 1L)).hasErrors()).isTrue();
    }

    @Test
    void sinVer_verNoNumerico_oSubNoNumerico_fallanSinConsultar() {
        assertThat(validador(true).validate(jwt("7", null)).hasErrors()).isTrue();
        assertThat(validador(true).validate(jwt("7", "2")).hasErrors()).isTrue();
        assertThat(validador(true).validate(jwt("mama", 2L)).hasErrors()).isTrue();
        assertThat(consultas).isEmpty();
    }

    @Test
    void siFallanLasValidacionesPrevias_noConsultaLaBase() {
        assertThat(validador(false).validate(jwt("7", 2L)).hasErrors()).isTrue();
        assertThat(consultas).isEmpty();
    }

    /** Falla cerrada: un error de la base no es "token invalido" (401) sino 503 en el entry point. */
    @Test
    void baseCaida_lanzaCredencialesNoVerificables_noDevuelveFallo() {
        for (RuntimeException caida : new RuntimeException[] {
            new org.springframework.dao.DataAccessResourceFailureException("sin conexion"),
            new org.springframework.transaction.CannotCreateTransactionException("pool agotado")}) {
            CredencialesVigentesValidator validador = new CredencialesVigentesValidator(
                    jwt -> OAuth2TokenValidatorResult.success(), (id, version) -> {
                        throw caida;
                    });

            org.assertj.core.api.Assertions.assertThatThrownBy(() -> validador.validate(jwt("7", 2L)))
                    .isInstanceOf(CredencialesNoVerificablesException.class)
                    .hasCause(caida);
        }
    }
}
