package pe.cevicherialourdes.shared.infrastructure.adapter.in.web;

import org.springframework.http.HttpStatus;

/**
 * Un error del protocolo HTTP que no es de negocio y que detecta un filtro (no un controller), por ejemplo
 * Idempotency-Key ausente. El {@code GlobalExceptionHandler} lo responde como ProblemDetail.
 */
public class SolicitudInvalidaException extends RuntimeException {

    private final HttpStatus status;
    private final String codigo;

    public SolicitudInvalidaException(HttpStatus status, String codigo, String detalle) {
        super(detalle);
        this.status = status;
        this.codigo = codigo;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCodigo() {
        return codigo;
    }
}
