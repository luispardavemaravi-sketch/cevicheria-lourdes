package pe.cevicherialourdes.shared.infrastructure.config;

import java.util.Objects;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;

import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.TransactionException;

import pe.cevicherialourdes.shared.domain.port.out.VerificadorCredenciales;

/**
 * Issue #10. Primero las validaciones sin base de datos (vigencia, emisor); si pasan, una consulta por PK: usuario
 * activo y claim "ver" igual a {@code usuario.version_credenciales}. Un token sin "ver" (emitido antes de HU-02) o
 * con un "sub" que no es numero tampoco vale. Como vive en el JwtDecoder, aplica a REST y al CONNECT de STOMP.
 * Si la consulta falla por la base, falla cerrada con {@link CredencialesNoVerificablesException} (503), no 401.
 */
final class CredencialesVigentesValidator implements OAuth2TokenValidator<Jwt> {

    private static final Logger log = LoggerFactory.getLogger(CredencialesVigentesValidator.class);

    private static final OAuth2Error REVOCADO = new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN,
            "Credenciales revocadas o usuario desactivado", null);

    private final OAuth2TokenValidator<Jwt> previos;
    private final VerificadorCredenciales verificador;

    CredencialesVigentesValidator(OAuth2TokenValidator<Jwt> previos, VerificadorCredenciales verificador) {
        this.previos = Objects.requireNonNull(previos, "previos");
        this.verificador = Objects.requireNonNull(verificador, "verificador");
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt jwt) {
        OAuth2TokenValidatorResult basico = previos.validate(jwt);
        if (basico.hasErrors()) {
            return basico;
        }
        Object version = jwt.getClaims().get(JwtConfig.CLAIM_VERSION);
        Long usuarioId = usuarioId(jwt.getSubject());
        if (!(version instanceof Number numero) || usuarioId == null
                || !vigentes(usuarioId, numero.longValue())) {
            return OAuth2TokenValidatorResult.failure(REVOCADO);
        }
        return OAuth2TokenValidatorResult.success();
    }

    private boolean vigentes(long usuarioId, long version) {
        try {
            return verificador.vigentes(usuarioId, version);
        } catch (DataAccessException | TransactionException ex) {
            // Sin token ni datos personales en el log (regla 12); la causa si, para diagnosticar la base.
            log.error("No se pudo verificar las credenciales del usuario {}: base no disponible", usuarioId, ex);
            throw new CredencialesNoVerificablesException(ex);
        }
    }

    private static Long usuarioId(String sub) {
        try {
            return sub == null ? null : Long.valueOf(sub);
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
