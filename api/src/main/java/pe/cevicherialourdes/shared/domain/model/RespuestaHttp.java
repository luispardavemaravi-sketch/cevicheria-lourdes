package pe.cevicherialourdes.shared.domain.model;

/** Lo que respondio la operacion protegida por Idempotency-Key (cualquier status). */
public record RespuestaHttp(int status, String contentType, String cuerpo) {

    public boolean esExito() {
        return status >= 200 && status <= 299;
    }
}
