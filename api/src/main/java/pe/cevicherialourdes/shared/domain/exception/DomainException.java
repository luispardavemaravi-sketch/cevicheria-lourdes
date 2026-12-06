package pe.cevicherialourdes.shared.domain.exception;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/**
 * Raiz de las excepciones de negocio. El dominio no conoce HTTP: solo declara un codigo estable
 * (ej. MESA_OCUPADA) que el frontend puede usar, y la subclase indica la categoria del error.
 */
public abstract sealed class DomainException extends RuntimeException
        permits RecursoNoEncontradoException, ConflictoNegocioException, ReglaNegocioException,
                NoAutenticadoException, AccesoBloqueadoException {

    private final String codigo;
    private final Map<String, Object> detalles;

    protected DomainException(String codigo, String mensaje) {
        this(codigo, mensaje, Map.of());
    }

    /**
     * @param detalles datos extra para que el cliente resuelva el error (ej. la lista de cuentas que bloquean el
     *                 cierre); el handler los agrega como propiedades del ProblemDetail. Nunca datos sensibles.
     */
    protected DomainException(String codigo, String mensaje, Map<String, Object> detalles) {
        super(Objects.requireNonNull(mensaje, "mensaje"));
        if (codigo == null || !codigo.matches("[A-Z][A-Z0-9_]*")) {
            throw new IllegalArgumentException("El codigo debe ser MAYUSCULAS_CON_GUION_BAJO: " + codigo);
        }
        this.codigo = codigo;
        this.detalles = java.util.Collections.unmodifiableMap(new LinkedHashMap<>(
                Objects.requireNonNull(detalles, "detalles")));
    }

    public String getCodigo() {
        return codigo;
    }

    /** Vacio casi siempre; en orden de insercion. */
    public Map<String, Object> getDetalles() {
        return detalles;
    }
}
