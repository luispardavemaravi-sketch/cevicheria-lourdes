package pe.cevicherialourdes.avisos.domain.model;

import java.util.Objects;

/** Insumo avisable (cebolla, camote...): el mozo avisa a cocina que se esta acabando (HU-28). */
public final class Insumo {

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
