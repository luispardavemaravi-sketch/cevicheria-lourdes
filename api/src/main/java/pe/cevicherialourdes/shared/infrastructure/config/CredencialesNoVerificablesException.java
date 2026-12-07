package pe.cevicherialourdes.shared.infrastructure.config;

import org.springframework.security.core.AuthenticationException;

/**
 * Issue #10, falla cerrada: no se pudo consultar si el token sigue vigente (base caida, sin conexiones). No es un
 * token invalido: el {@link ProblemDetailSecurityHandler} la responde con 503 SERVICIO_NO_DISPONIBLE, nunca 401,
 * para que el cliente reintente sin cerrar la sesion.
 * <p>
 * Hereda de {@link AuthenticationException} (y no de AuthenticationServiceException, que el filtro bearer
 * relanza fuera de la cadena y Tomcat termina convirtiendo en 401 en /error) para llegar al entry point.
 */
public class CredencialesNoVerificablesException extends AuthenticationException {

    public CredencialesNoVerificablesException(Throwable causa) {
        super("Servicio no disponible, intenta de nuevo en unos segundos", causa);
    }
}
