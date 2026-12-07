package pe.cevicherialourdes.support;

import java.time.Instant;

import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;

import pe.cevicherialourdes.shared.infrastructure.config.JwtConfig;

/** Emite JWT como lo hace la API, pero con fechas a eleccion (para probar tokens expirados). */
public final class TokensDePrueba {

    private TokensDePrueba() {
    }

    /** Con version de credenciales 0 (la de un usuario recien creado). */
    public static String emitir(JwtEncoder encoder, long usuarioId, String rol, Instant emitido, Instant expira) {
        return emitir(encoder, usuarioId, rol, 0L, emitido, expira);
    }

    public static String emitir(JwtEncoder encoder, long usuarioId, String rol, long version, Instant emitido,
                                Instant expira) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer(JwtConfig.EMISOR)
                .subject(String.valueOf(usuarioId))
                .issuedAt(emitido)
                .expiresAt(expira)
                .claim(JwtConfig.CLAIM_ROL, rol)
                .claim(JwtConfig.CLAIM_VERSION, version)
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }
}
