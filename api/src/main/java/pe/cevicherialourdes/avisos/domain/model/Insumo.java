package pe.cevicherialourdes.avisos.domain.model;

import java.util.Objects;

import pe.cevicherialourdes.shared.domain.exception.ReglaNegocioException;

/**
 * Insumo avisable (cebolla, camote...): el mozo avisa a cocina que se esta acabando (HU-28). HU-30: ADMIN los
 * crea, renombra, reordena y desactiva; nunca se borran (los avisos los referencian).
 */
public final class Insumo {

    public static final int NOMBRE_MAX = 40;

    private final Long id;
    private final String nombre;
    private final int orden;
    private final boolean activo;

    private Insumo(Long id, String nombre, int orden, boolean activo) {
        this.id = id;
        this.nombre = Objects.requireNonNull(nombre, "nombre");
        this.orden = orden;
        this.activo = activo;
    }

    public static Insumo reconstituir(Long id, String nombre, int orden, boolean activo) {
        return new Insumo(Objects.requireNonNull(id, "id"), nombre, orden, activo);
    }

    /** HU-30: insumo nuevo (sin id). */
    static Insumo nuevo(String nombre, int orden, boolean activo) {
        return new Insumo(null, normalizarNombre(nombre), orden, activo);
    }

    /** HU-30: mismo insumo con nombre, orden y estado nuevos. */
    Insumo con(String nombre, int orden, boolean activo) {
        return new Insumo(id, normalizarNombre(nombre), orden, activo);
    }

    /** Recorta y colapsa espacios; vacio o mas de 40 -> 422 INSUMO_NOMBRE_INVALIDO. */
    static String normalizarNombre(String nombre) {
        String limpio = nombre == null ? "" : nombre.strip().replaceAll("\\s+", " ");
        if (limpio.isEmpty() || limpio.length() > NOMBRE_MAX) {
            throw new ReglaNegocioException("INSUMO_NOMBRE_INVALIDO",
                    "El nombre del insumo debe tener entre 1 y " + NOMBRE_MAX + " caracteres");
        }
        return limpio;
    }

    public Long getId() {
        return id;
    }

    public String getNombre() {
        return nombre;
    }

    public int getOrden() {
        return orden;
    }

    public boolean isActivo() {
        return activo;
    }
}
