package pe.cevicherialourdes.identidad.domain.port.in;

/** Issue #10: si un token con esa version sigue valiendo. */
public interface ConsultarCredencialesUseCase {

    boolean vigentes(long usuarioId, long version);
}
