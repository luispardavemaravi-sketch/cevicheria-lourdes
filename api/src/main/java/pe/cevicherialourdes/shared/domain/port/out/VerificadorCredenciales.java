package pe.cevicherialourdes.shared.domain.port.out;

/**
 * Issue #10 / HU-02: si un JWT sigue valiendo. Lo implementa identidad; lo usa el JwtDecoder (REST y STOMP CONNECT).
 */
public interface VerificadorCredenciales {

    /** {@code true} solo si el usuario existe, esta activo y su version de credenciales es {@code version}. */
    boolean vigentes(long usuarioId, long version);
}
