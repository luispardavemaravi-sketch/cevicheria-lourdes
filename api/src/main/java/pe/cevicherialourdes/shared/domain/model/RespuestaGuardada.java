package pe.cevicherialourdes.shared.domain.model;

import java.util.Objects;

/** La respuesta 2xx de una solicitud idempotente, tal como se devolvio la primera vez. */
public record RespuestaGuardada(int status, String contentType, String cuerpo) {

    public RespuestaGuardada {
        if (status < 200 || status > 299) {
            throw new IllegalArgumentException("Solo se guardan respuestas 2xx: " + status);
        }
        Objects.requireNonNull(cuerpo, "cuerpo");
    }

    public static RespuestaGuardada de(RespuestaHttp respuesta) {
        return new RespuestaGuardada(respuesta.status(), respuesta.contentType(), respuesta.cuerpo());
    }

    public RespuestaHttp aHttp() {
        return new RespuestaHttp(status, contentType, cuerpo);
    }
}
